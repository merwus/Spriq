import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown,ArrowUp,BookOpen,ChevronDown,MoreHorizontal,CheckCircle2,Copy,Eye,FileText,GripVertical,Plus,Trash2,Undo2 } from 'lucide-react';
import { COURSE_CATEGORIES,STEP_TYPE_META,countCourseSteps,type CustomCourse,type CustomCourseModule,type CustomCourseStep,type CustomStepType } from '../../data/customCoursesCatalog';
import { COURSE_LIMITS,createCourseModule,createCourseStep,duplicateCourseModule,duplicateCourseStep,moveCourseSteps,moveItem,validateCourse } from '../../services/courseBuilder';
import { uploadCourseAsset, listCourseAssets, type CourseAsset } from '../../services/courseAssetsApi';
import { Field,IconButton,Lines,NumberField,SelectField } from './CourseFields';
import { CourseStepEditor } from './CourseStepEditor';
import { useStudioTreeMotion } from './useStudioTreeMotion';
import './courseStudio.css';
import '../course-studio-shell/studioWorkspacePolish.css';

export interface CourseStudioEditorProps {
  course:CustomCourse;
  focusStep?:{id:string;seq:number}|null;
  onChange:(next:CustomCourse)=>void;
  onPreview:()=>void;
  readOnly?:boolean;
  canUploadAssets?:boolean;
  embedded?:boolean;
}
type Selection={moduleId?:string;stepId?:string};
const accents=[['#0d9488','Бирюзовый'],['#0891b2','Голубой'],['#7c3aed','Фиолетовый'],['#ea580c','Оранжевый'],['#16a34a','Зелёный'],['#2563eb','Синий'],['#e11d48','Розовый']];
const stepTypes=Object.keys(STEP_TYPE_META) as CustomStepType[];
type DragPayload={kind:'module';id:string}|{kind:'step';moduleId:string;id:string};

export function CourseStudioEditor({course,focusStep,onChange,onPreview,readOnly=false,canUploadAssets=false,embedded=false}:CourseStudioEditorProps){
  const [picked,setPicked]=useState<Selection>({});
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [target,setTarget]=useState('');
  const [bulkTitles,setBulkTitles]=useState('');
  const [bulkType,setBulkType]=useState<CustomStepType>('theory');
  const [assets,setAssets]=useState<CourseAsset[]|null>(null);
  const [assetError,setAssetError]=useState('');
  const [notice,setNotice]=useState('');
  const [history,setHistory]=useState<CustomCourse[]>([]);
  const [filter,setFilter]=useState('');
  const [detailsOpen,setDetailsOpen]=useState(false);
  const latest=useRef(course),live=useRef(false),blocked=useRef(readOnly),change=useRef(onChange);
  useLayoutEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  useLayoutEffect(()=>{latest.current=course;blocked.current=readOnly;change.current=onChange;},[course,readOnly,onChange]);
  const drag=useRef<DragPayload|null>(null);
  const [dragging,setDragging]=useState<string|null>(null);
  const [dropTarget,setDropTarget]=useState<string|null>(null);
  const {rootRef,snapshotRows}=useStudioTreeMotion(course.modules);
  const workpane=useRef<HTMLElement>(null);
  const mounted=useRef(false);
  useEffect(()=>{
    if(!mounted.current){mounted.current=true;return;}
    const selector=picked.stepId?'[data-testid="step-title"]':picked.moduleId?'[data-testid="module-title"]':'[data-testid="course-title"]';
    const control=workpane.current?.querySelector<HTMLInputElement>(selector);
    control?.focus({preventScroll:true});control?.scrollIntoView({block:'nearest'});
  },[picked.moduleId,picked.stepId]);
  useEffect(()=>{if(!focusStep)return;const m=latest.current.modules.find(m=>m.steps.some(s=>s.id===focusStep.id));
    if(m){setFilter('');setPicked({moduleId:m.id,stepId:focusStep.id});}},[focusStep]);
  const issues=useMemo(()=>validateCourse(course),[course]);
  const errors=issues.filter(x=>x.severity==='error');
  const warnings=issues.length-errors.length;
  const mod=course.modules.find(m=>m.id===picked.moduleId);
  const step=mod?.steps.find(s=>s.id===picked.stepId);
  const stepsCount=countCourseSteps(course);
  function commit(next:CustomCourse,message?:string,structural=false){
    if(readOnly||next===course)return;
    if(structural){snapshotRows();setHistory(prev=>[...prev.slice(-9),course]);}
    else if(history.length)setHistory([]); // never undo structure over subsequent text edits
    onChange(next);if(message)setNotice(message);
  }
  function patch(changes:Partial<CustomCourse>){commit({...course,...changes});}
  function patchModule(id:string,changes:Partial<CustomCourseModule>,message?:string,structural=false){
    commit({...course,modules:course.modules.map(m=>m.id===id?{...m,...changes}:m)},message,structural);
  }
  function select(selection:Selection){setPicked(selection);setSelectedIds([]);setTarget('');setFilter('');}
  function appendModule(preset=false){
    const types:CustomStepType[]=preset?['theory','quiz','assignment','assessment']:[];
    if(readOnly||course.modules.length>=COURSE_LIMITS.modules||stepsCount+types.length>COURSE_LIMITS.steps)return;
    const m=createCourseModule('Модуль '+(course.modules.length+1),types);
    commit({...course,modules:[...course.modules,m]},'Добавлен '+(preset?'модуль с готовой структурой.':'модуль.'),true);select({moduleId:m.id});
  }
  function appendStep(type:CustomStepType){
    if(!mod||stepsCount>=COURSE_LIMITS.steps)return;
    const s=createCourseStep(type);patchModule(mod.id,{steps:[...mod.steps,s]},'Шаг добавлен.',true);select({moduleId:mod.id,stepId:s.id});
  }
  function duplicateModule(id:string){
    const m=course.modules.find(x=>x.id===id);
    if(!m||course.modules.length>=COURSE_LIMITS.modules||stepsCount+m.steps.length>COURSE_LIMITS.steps)return;
    const copy=duplicateCourseModule(m), idx=course.modules.indexOf(m);const next=[...course.modules];next.splice(idx+1,0,copy);
    commit({...course,modules:next},'Копия модуля создана. У копии собственные идентификаторы.',true);select({moduleId:copy.id});
  }
  function duplicateStep(m:CustomCourseModule,s:CustomCourseStep){
    if(stepsCount>=COURSE_LIMITS.steps)return;
    const copy=duplicateCourseStep(s),next=[...m.steps];next.splice(m.steps.indexOf(s)+1,0,copy);
    patchModule(m.id,{steps:next},'Копия шага создана.',true);select({moduleId:m.id,stepId:copy.id});
  }
  function moveModule(from:number,to:number){
    const modules=moveItem(course.modules,from,to);if(modules===course.modules)return;
    commit({...course,modules},'Порядок модулей обновлён.',true);
  }
  function reorderSteps(m:CustomCourseModule,from:number,to:number){
    const steps=moveItem(m.steps,from,to);if(steps===m.steps)return;patchModule(m.id,{steps},'Порядок шагов обновлён.',true);
  }
  function deleteModule(m:CustomCourseModule){
    commit({...course,modules:course.modules.filter(x=>x.id!==m.id)},'Модуль удалён. Можно отменить действие до следующего редактирования.',true);
    if(picked.moduleId===m.id)select({});
  }
  function deleteStep(m:CustomCourseModule,s:CustomCourseStep){
    patchModule(m.id,{steps:m.steps.filter(x=>x.id!==s.id)},'Шаг удалён. Можно отменить действие.',true);
    if(picked.stepId===s.id)select({moduleId:m.id});else setSelectedIds(ids=>ids.filter(id=>id!==s.id));
  }
  const activeSelection=mod?mod.steps.filter(s=>selectedIds.includes(s.id)):[];
  function bulkDelete(){
    if(!mod||!activeSelection.length)return;
    patchModule(mod.id,{steps:mod.steps.filter(s=>!selectedIds.includes(s.id))},'Выбранные шаги удалены. Можно отменить действие.',true);select({moduleId:mod.id});
  }
  function bulkCopy(){
    if(!mod||!activeSelection.length||stepsCount+activeSelection.length>COURSE_LIMITS.steps)return;
    patchModule(mod.id,{steps:[...mod.steps,...activeSelection.map(duplicateCourseStep)]},'Выбранные шаги продублированы.',true);setSelectedIds([]);
  }
  function bulkMove(){
    if(!mod||!target||!activeSelection.length)return;
    const next=moveCourseSteps(course,mod.id,target,activeSelection.map(s=>s.id));if(next===course)return;
    commit(next,'Шаги перенесены с сохранением идентификаторов.',true);select({moduleId:target});
  }
  function bulkAdd(){
    if(!mod)return;
    const titles=bulkTitles.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!titles.length){setNotice('Введите хотя бы одно название шага.');return;}
    if(stepsCount+titles.length>COURSE_LIMITS.steps){setNotice('Превышено ограничение в 300 шагов на программу.');return;}
    if(titles.some(x=>x.length>140)){setNotice('В списке есть название длиннее 140 символов. Сократите его.');return;}
    patchModule(mod.id,{steps:[...mod.steps,...titles.map(title=>({...createCourseStep(bulkType),title}))]},'Создано шагов: '+titles.length,true);setBulkTitles('');
  }
  async function refreshAssets(){
    const cid=course.id;setAssetError('');
    try{const files=await listCourseAssets(cid);if(live.current&&latest.current.id===cid)setAssets(files);}catch(e){if(live.current&&latest.current.id===cid)setAssetError(e instanceof Error?e.message:'Не удалось получить файлы.');}
  }
  async function attach(file:File,field:'mediaUrl'|'resourceUrl'){
    if(!step||!mod||!canUploadAssets||readOnly)throw Error('Сначала сохраните черновик на сервере.');
    const cid=course.id,sid=step.id;
    const asset=await uploadCourseAsset(cid,file);const current=latest.current;
    if(!live.current||blocked.current||current.id!==cid||!current.modules.some(m=>m.steps.some(s=>s.id===sid)))throw Error('Редактор изменился. Файл не прикреплён к шагу; его можно выбрать из файлов курса.');
    const mediaKind=asset.mimeType.startsWith('image/')?'image':asset.mimeType.startsWith('audio/')?'audio':asset.mimeType.startsWith('video/')?'video':'link';
    change.current({...current,modules:current.modules.map(m=>!m.steps.some(s=>s.id===sid)?m:{...m,steps:m.steps.map(s=>s.id!==sid?s:{...s,[field]:asset.url,...(field==='mediaUrl'?{mediaKind}:s.type==='resource'?{resourceLabel:asset.name}:{})})})});
    setHistory([]);setAssets(null);
  }
  function selectAsset(asset:CourseAsset,field:'mediaUrl'|'resourceUrl'){
    if(!step||!mod||asset.courseId!==course.id)return;
    const mediaKind=asset.mimeType.startsWith('image/')?'image':asset.mimeType.startsWith('audio/')?'audio':asset.mimeType.startsWith('video/')?'video':'link';
    patchModule(mod.id,{steps:mod.steps.map(s=>s.id!==step.id?s:{...s,[field]:asset.url,...(field==='mediaUrl'?{mediaKind}:s.type==='resource'?{resourceLabel:asset.name}:{})})});
    setAssets(null);setNotice('Файл прикреплён из материалов курса.');
  }
  function startDrag(e:React.DragEvent,payload:DragPayload){
    if(readOnly)return;
    drag.current=payload;setDragging(payload.kind+':'+payload.id);setDropTarget(null);e.dataTransfer.setData('text/plain',payload.id);e.dataTransfer.effectAllowed='move';
  }
  function finishDrag(){drag.current=null;setDragging(null);setDropTarget(null);}
  function highlightDrop(e:React.DragEvent,targetId:string,valid:boolean){
    if(!valid||!drag.current||readOnly)return;
    e.preventDefault();e.dataTransfer.dropEffect='move';
    setDropTarget(prev=>prev===targetId?prev:targetId);
  }
  function leaveDrop(e:React.DragEvent,targetId:string){
    if(e.relatedTarget instanceof Node&&e.currentTarget.contains(e.relatedTarget))return;
    setDropTarget(prev=>prev===targetId?null:prev);
  }
  function dropModule(e:React.DragEvent,id:string){
    e.preventDefault();e.stopPropagation();const d=drag.current;finishDrag();if(!d||readOnly)return;
    if(d.kind==='module')moveModule(course.modules.findIndex(x=>x.id===d.id),course.modules.findIndex(x=>x.id===id));
    else if(d.moduleId!==id){const next=moveCourseSteps(course,d.moduleId,id,[d.id]);commit(next,'Шаг перенесён.',true);select({moduleId:id,stepId:d.id});}
  }
  function dropStep(e:React.DragEvent,m:CustomCourseModule,sid:string){
    e.preventDefault();e.stopPropagation();const d=drag.current;finishDrag();if(!d||d.kind!=='step'||readOnly)return;
    if(d.moduleId===m.id)reorderSteps(m,m.steps.findIndex(s=>s.id===d.id),m.steps.findIndex(s=>s.id===sid));
    else{const moved=moveCourseSteps(course,d.moduleId,m.id,[d.id]);const dest=moved.modules.find(x=>x.id===m.id);
      if(!dest||moved===course)return;
      const steps=moveItem(dest.steps,dest.steps.length-1,dest.steps.findIndex(x=>x.id===sid));
      commit({...moved,modules:moved.modules.map(x=>x.id===m.id?{...x,steps}:x)},'Шаг перенесён.',true);select({moduleId:m.id,stepId:d.id});
    }
  }
  function closeExtrasOnEscape(e:React.KeyboardEvent<HTMLDetailsElement>){
    if(e.key==='Escape'&&e.currentTarget.open){
      e.preventDefault();e.currentTarget.open=false;
      e.currentTarget.querySelector('summary')?.focus();
    }
  }
  return <section ref={rootRef} className="course-studio">
    {!embedded&&<header className="card studio-heading">
      <div><small className="studio-eyebrow">Редактор программы</small><h2>Содержание программы</h2><p>Модулей: {course.modules.length} · шагов: {stepsCount} {course.estimatedMinutes?'· '+course.estimatedMinutes+' мин':''}</p></div>
      <div className="studio-actions"><span key={errors.length?'pending':'ready'} className={'badge studio-ready-state '+(errors.length?'badge-warning':'badge-success')}>{errors.length?'Требуется заполнить: '+errors.length:'Готово к публикации'}</span>
        <button type="button" className="btn btn-secondary" data-testid="builder-preview" disabled={stepsCount===0} onClick={onPreview}><Eye size={16}/> Вид ученика</button>
      </div>
    </header>}
    <div role="status" className="studio-notice"><span key={notice} className="studio-notice-message">{notice||'Добавляйте модули и шаги. Для изменения порядка используйте перетаскивание или меню действий.'}</span></div>
    <fieldset disabled={readOnly} className="studio-fieldset">
      <div className="studio-layout">
        <aside className="card studio-outline">
          <details className="studio-outline-panel" open>
          <summary className="studio-outline-head"><strong>Содержание</strong><span className="studio-outline-count">{course.modules.length}/40</span><ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="studio-outline-contents">
          <button type="button" className={'studio-outline-select '+(!mod?'is-selected':'')} onClick={()=>select({})}><FileText size={16}/> О программе</button>
          <div className="studio-outline-list">
          {course.modules.map((m,i)=>{
            const issueCount=errors.filter(x=>x.moduleId===m.id).length;return <div key={m.id} className="studio-module-row" data-motion-row-id={'module:'+m.id} data-dragging={dragging==='module:'+m.id||undefined} data-drop-target={dropTarget==='module:'+m.id||undefined} onDragOver={e=>highlightDrop(e,'module:'+m.id,!!drag.current&&(drag.current.kind==='module'?drag.current.id!==m.id:drag.current.moduleId!==m.id))} onDragLeave={e=>leaveDrop(e,'module:'+m.id)} onDrop={e=>dropModule(e,m.id)}>
              <div className="studio-outline-row">
                <button className="studio-handle" type="button" draggable={!readOnly} onDragStart={e=>startDrag(e,{kind:'module',id:m.id})} onDragEnd={finishDrag} title="Перетащить модуль" aria-label="Ручка переноса модуля"><GripVertical size={18}/></button>
                <button type="button" data-testid="module-row" aria-pressed={mod?.id===m.id} className={'studio-outline-select '+(mod?.id===m.id&&!step?'is-selected':'')} onClick={()=>select({moduleId:m.id})}><span>{i+1}. {m.title||'Без названия'}</span><small>Шагов: {m.steps.length} {issueCount?'· ⚠ '+issueCount:'· ✓'}</small></button>
              </div>
              <details className="studio-row-extras" onKeyDown={closeExtrasOnEscape}><summary aria-label={'Действия с модулем '+(i+1)}><MoreHorizontal size={17}/> <span>Действия</span></summary><div className="studio-mini-actions">
                <IconButton testId="move-module-up" label="Модуль выше" disabled={i===0} onClick={()=>moveModule(i,i-1)}><ArrowUp size={14}/></IconButton>
                <IconButton testId="move-module-down" label="Модуль ниже" disabled={i===course.modules.length-1} onClick={()=>moveModule(i,i+1)}><ArrowDown size={14}/></IconButton>
                <IconButton testId="duplicate-module" label="Копировать модуль" disabled={course.modules.length>=COURSE_LIMITS.modules||stepsCount+m.steps.length>COURSE_LIMITS.steps} onClick={()=>duplicateModule(m.id)}><Copy size={14}/></IconButton>
                <IconButton testId="delete-module" label="Удалить модуль" onClick={()=>deleteModule(m)}><Trash2 size={14}/></IconButton>
              </div></details>
            </div>;
          })}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" data-testid="add-module" disabled={course.modules.length>=COURSE_LIMITS.modules} onClick={()=>appendModule()}><Plus size={16}/> Модуль</button>
          <button type="button" className="btn btn-ghost btn-sm" data-testid="add-template-module" disabled={course.modules.length>=COURSE_LIMITS.modules||stepsCount+4>COURSE_LIMITS.steps} onClick={()=>appendModule(true)}><Plus size={15}/> Модуль: теория + тест + проект</button>
          {history.length>0&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>{
            const last=history.at(-1);if(!last)return;
            snapshotRows();onChange({...course,modules:last.modules});setHistory(prev=>prev.slice(0,-1));setNotice('Предыдущее изменение структуры отменено.');select({});
          }}><Undo2 size={15}/> Отменить структуру</button>}
          </div></details>
        </aside>
        <section ref={workpane} className="card studio-workpane" aria-label="Редактирование программы">
        {!mod?<div className="studio-fields">
          <h3>О программе</h3>
          <Field label="Название курса" testId="course-title" value={course.title} maxLength={140} onChange={title=>patch({title})}/>
          <Field label="Описание программы" testId="course-description" value={course.description} maxLength={1500} onChange={description=>patch({description})} area rows={5} placeholder="Проблема, которую курс помогает решить, и итог для ученика."/>
          <div className="studio-two">
            <SelectField label="Категория" testId="course-category" value={course.category} onChange={category=>patch({category})} options={[...new Set([...COURSE_CATEGORIES,course.category])].map(value=>({value,label:value}))}/>
            <SelectField label="Уровень" testId="course-level" value={course.level} onChange={level=>patch({level:level as CustomCourse['level']})} options={['Базовый','Средний','Продвинутый'].map(value=>({value,label:value}))}/>
          </div>
          <Field label="Аудитория" testId="course-audience" value={course.audience??''} onChange={audience=>patch({audience})} placeholder="Для кого этот курс?" area/>
          <Lines label="Результаты обучения" values={course.objectives??[]} onChange={objectives=>patch({objectives})} testId="course-objectives" placeholder="Например: самостоятельно построить план проекта."/>
          <Lines label="Необходимые знания" values={course.prerequisites??[]} onChange={prerequisites=>patch({prerequisites})} testId="course-prerequisites" placeholder="Предварительные знания и условия."/>
          <Lines label="Ключевые слова" values={course.keywords??[]} onChange={keywords=>patch({keywords})} testId="course-keywords"/>
          <NumberField label="Примерная длительность курса, мин" testId="course-minutes" value={course.estimatedMinutes} min={1} max={100000} onChange={estimatedMinutes=>patch({estimatedMinutes})}/>
          <div className="studio-field"><strong>Акцент оформления</strong><div className="studio-swatches">{accents.map(([value,label])=><button type="button" key={value} aria-label={label} aria-pressed={course.accent===value} title={label} onClick={()=>patch({accent:value})} style={{background:value}}>{course.accent===value&&<CheckCircle2 size={19} color="white"/>}</button>)}</div></div>
          <button type="button" className="btn btn-primary" onClick={()=>course.modules.length?select({moduleId:course.modules[0].id}):appendModule()}><BookOpen size={16}/> Перейти к содержанию</button>
        </div>:<>
          <div className="studio-toolbar"><span className="badge">Модуль {course.modules.indexOf(mod)+1} / {course.modules.length}</span><button type="button" className="btn btn-ghost btn-sm" onClick={()=>select({})}>О программе</button></div>
          <div key={mod.id} className="studio-fields studio-module-fields">
            <Field label="Название модуля" testId="module-title" value={mod.title} maxLength={140} onChange={title=>patchModule(mod.id,{title})}/>
            <Field label="Учебная цель модуля" testId="module-goal" area value={mod.goal??''} onChange={goal=>patchModule(mod.id,{goal})}/>
          </div>
          <div className="studio-toolbar"><strong>Шаги · {mod.steps.length}</strong><label className="studio-check"><input type="checkbox" checked={mod.steps.length>0&&activeSelection.length===mod.steps.length} onChange={e=>setSelectedIds(e.currentTarget.checked?mod.steps.map(s=>s.id):[])}/> Выбрать всё</label></div>
          <Field label="Фильтр по шагам" value={filter} onChange={setFilter} placeholder="Поиск в модуле" testId="step-filter"/>
          <div className="studio-step-list">
            {!mod.steps.length&&<p className="studio-muted">Пока пусто. Добавьте первый шаг из каталога ниже.</p>}
            {mod.steps.map((s,i)=>({s,i})).filter(({s})=>!filter||s.title.toLowerCase().includes(filter.toLowerCase())||STEP_TYPE_META[s.type]?.label.toLowerCase().includes(filter.toLowerCase())).map(({s,i})=><div key={s.id} className={'studio-step-row '+(step?.id===s.id?'is-selected':'')} data-motion-row-id={'step:'+s.id} data-dragging={dragging==='step:'+s.id||undefined} data-drop-target={dropTarget==='step:'+s.id||undefined} onDragOver={e=>highlightDrop(e,'step:'+s.id,drag.current?.kind==='step'&&drag.current.id!==s.id)} onDragLeave={e=>leaveDrop(e,'step:'+s.id)} onDrop={e=>dropStep(e,mod,s.id)}>
              <div className="studio-outline-row">
                <button type="button" className="studio-handle" draggable={!readOnly} onDragStart={e=>startDrag(e,{kind:'step',moduleId:mod.id,id:s.id})} onDragEnd={finishDrag} aria-label="Ручка переноса шага"><GripVertical size={18}/></button>
                <label className="studio-check"><input type="checkbox" aria-label={'Выбрать шаг '+(i+1)} checked={selectedIds.includes(s.id)} onChange={e=>{const checked=e.currentTarget.checked;setSelectedIds(prev=>checked?[...prev,s.id]:prev.filter(x=>x!==s.id));}}/></label>
                <button type="button" className="studio-outline-select" data-testid="step-row" aria-pressed={step?.id===s.id} onClick={()=>setPicked({moduleId:mod.id,stepId:s.id})}><span>{i+1}. {s.title||'Без названия'}</span><small>{STEP_TYPE_META[s.type]?.label??s.type} {errors.some(x=>x.stepId===s.id)?'· ⚠':''}</small></button>
              </div>
              <details className="studio-row-extras" onKeyDown={closeExtrasOnEscape}><summary aria-label={'Действия с шагом '+(i+1)}><MoreHorizontal size={17}/> <span>Действия</span></summary><div className="studio-mini-actions">
                <IconButton testId="move-step-up" label="Шаг выше" disabled={i===0} onClick={()=>reorderSteps(mod,i,i-1)}><ArrowUp size={14}/></IconButton>
                <IconButton testId="move-step-down" label="Шаг ниже" disabled={i===mod.steps.length-1} onClick={()=>reorderSteps(mod,i,i+1)}><ArrowDown size={14}/></IconButton>
                <IconButton testId="duplicate-step" label="Копировать шаг" disabled={stepsCount>=COURSE_LIMITS.steps} onClick={()=>duplicateStep(mod,s)}><Copy size={14}/></IconButton>
                <IconButton testId="delete-step" label="Удалить шаг" onClick={()=>deleteStep(mod,s)}><Trash2 size={14}/></IconButton>
              </div></details>
            </div>)}
          </div>
          {activeSelection.length>0&&<div className="card-subtle studio-fields" data-testid="bulk-step-actions">
            <strong>Выбрано: {activeSelection.length}</strong>
            <div className="studio-actions"><button type="button" className="btn btn-secondary btn-sm" disabled={stepsCount+activeSelection.length>COURSE_LIMITS.steps} onClick={bulkCopy}><Copy size={14}/> Копировать выбранные</button><button type="button" className="btn btn-secondary btn-sm" onClick={bulkDelete}><Trash2 size={14}/> Удалить выбранные</button></div>
            <SelectField label="Перенести в модуль" testId="move-step-target" value={target} onChange={setTarget} options={[{value:'',label:'Выберите модуль'},...course.modules.filter(m=>m.id!==mod.id).map(m=>({value:m.id,label:m.title}))]}/>
            <button type="button" className="btn btn-secondary btn-sm" disabled={!target} onClick={bulkMove}>Перенести выбранные</button>
          </div>}
          {step&&<section className="studio-selected-step" key={step.id}>
            <div className="studio-toolbar"><h3>Редактирование шага</h3><span className="badge">{STEP_TYPE_META[step.type]?.label??step.type}</span></div>
            {errors.filter(x=>x.stepId===step.id).length>0&&<div className="studio-step-issues"><strong>Что ещё заполнить:</strong><ul>{errors.filter(x=>x.stepId===step.id).map((x,i)=><li key={i}>{x.message}</li>)}</ul></div>}
            <CourseStepEditor step={step} onPatch={changes=>patchModule(mod.id,{steps:mod.steps.map(s=>s.id===step.id?{...s,...changes}:s)})} canUploadAssets={canUploadAssets} onUpload={attach}/>
            {canUploadAssets&&['media','resource','theory'].includes(step.type)&&<div className="studio-fields">
              <button type="button" className="btn btn-secondary btn-sm" onClick={()=>void refreshAssets()}>Выбрать из файлов курса</button>
              {assetError&&<span role="alert">{assetError}</span>}
              {assets&&<div className="card-subtle studio-fields"><strong>Файлы программы</strong>{assets.length===0&&<small>Пока нет загруженных файлов.</small>}{assets.filter(a=>a.courseId===course.id).map(a=><button type="button" className="btn btn-secondary" key={a.id} onClick={()=>selectAsset(a,step.type==='media'?'mediaUrl':'resourceUrl')}>{a.name} · {Math.ceil(a.size/1024)} КБ</button>)}<button type="button" className="btn btn-ghost btn-sm" onClick={()=>setAssets(null)}>Закрыть список</button></div>}
            </div>}
          </section>}
          <details className="studio-step-catalog" onKeyDown={closeExtrasOnEscape}>
            <summary><Plus size={17}/><strong>Добавить учебный шаг</strong><small>{stepTypes.length} типов</small><ChevronDown size={16}/></summary><p className="studio-muted">Сочетайте объяснения, практику и проверку знаний.</p>
            <div className="studio-types">
              {stepTypes.map(type=><button type="button" key={type} className="card-subtle studio-type" data-testid={'add-step-'+type} disabled={stepsCount>=COURSE_LIMITS.steps} onClick={()=>appendStep(type)}><Plus size={16}/><span><strong>{STEP_TYPE_META[type].label}</strong><small>{STEP_TYPE_META[type].desc}</small></span></button>)}
            </div>
          </details>
          <details className="card-subtle studio-fields"><summary>Добавить несколько шагов сразу</summary><SelectField label="Тип новых шагов" value={bulkType} onChange={v=>setBulkType(v as CustomStepType)} options={stepTypes.map(t=>({value:t,label:STEP_TYPE_META[t].label}))}/><Field label="Названия новых шагов (по одному на строку)" testId="bulk-step-titles" area value={bulkTitles} onChange={setBulkTitles}/><button type="button" className="btn btn-secondary btn-sm" disabled={!bulkTitles.trim()} onClick={bulkAdd}>Добавить по списку</button></details>
        </>}
        </section>
      </div>
    </fieldset>
    <section className="card studio-validation" data-testid="validation-issues">
      <button type="button" className="btn btn-ghost studio-validation-toggle" aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(v=>!v)}><strong>Готовность к публикации</strong><span>{errors.length} ошибок · {warnings} рекомендаций</span></button>
      {detailsOpen&&<>{!issues.length?<p><CheckCircle2 size={16}/> Все обязательные поля проверены. Перед публикацией пройдите курс в режиме ученика.</p>:<ul>{issues.map((issue,i)=><li key={i}><button type="button" className="studio-issue" onClick={()=>select({moduleId:issue.moduleId,stepId:issue.stepId})}><span className={'badge '+(issue.severity==='error'?'badge-danger':'badge-warning')}>{issue.severity==='error'?'Ошибка':'Совет'}</span><span>{issue.stepId?course.modules.find(m=>m.id===issue.moduleId)?.steps.find(s=>s.id===issue.stepId)?.title+': ':issue.moduleId?course.modules.find(m=>m.id===issue.moduleId)?.title+': ':''}{issue.message}</span></button></li>)}</ul>}</>}
    </section>
  </section>;
}
