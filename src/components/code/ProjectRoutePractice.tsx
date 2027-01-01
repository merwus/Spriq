import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Code2, Download, FileCode2, GitBranch, Lightbulb, Loader2, Play, RotateCcw, Target, XCircle } from 'lucide-react';
import type { ProjectRoutePlan } from '../../data/projectRoutes/types';
import type { ProjectScope } from '../../services/projectFilesStore';
import { assembleRouteWorkspace, getProjectRouteVersion, getRouteMilestoneStarter, getRouteState, saveRouteMilestone, type ProjectRouteState } from '../../services/projectRouteStore';
import { createCodeDraft, isCodeDraftInMemoryOnly, readCodeDraft, saveCodeDraft, type CodeDraft, type DraftIdentity } from '../../services/codeDraftStore';
import { triggerDownloadZip } from '../../services/projectZipExport';
import { checkProjectRouteMilestone, type ProjectRouteCheckResult } from '../../services/projectRouteChecker';
import { CodeEditor } from '../CodeEditor';
import { LearningProgress } from '../LearningProgress';
import { CodeMentorPanel } from './StudyCoachPanel';
import './projectRoutePractice.css';

interface ProjectRoutePracticeProps {
  plan: ProjectRoutePlan;
  scope: ProjectScope;
  milestoneIndex: number;
  topicTitle: string;
  onGoToMilestone: (id:string)=>void;
  onStateChange: ()=>void;
  onVerified: ()=>void;
  onStandalone: ()=>void;
  onProduct: ()=>void;
}
type Outcome=ProjectRouteCheckResult|{status:'manual';feedback:string;engine:string;checkedPaths:string[]};

function readState(plan:ProjectRoutePlan,scope:ProjectScope):{state:ProjectRouteState|null;error:string} {
  try{const state=getRouteState(plan,scope);return{state,error:state.storageError??''};}catch(error){return{state:null,error:error instanceof Error?error.message:'Не удалось прочитать маршрут.'};}
}
function loadDraft(plan:ProjectRoutePlan,scope:ProjectScope,index:number,identity:DraftIdentity):{draft:CodeDraft;storage:'new'|'saved'|'session';error:string} {
  try{
    const existing=readCodeDraft(identity,'build');
    if(existing)return {draft:existing,storage:isCodeDraftInMemoryOnly(identity,'build')?'session':'saved',error:''};
    return{draft:createCodeDraft(getRouteMilestoneStarter(plan,scope,index)),storage:'new',error:''};
  }catch(error){return{draft:createCodeDraft(plan.milestones[index]?.starter??''),storage:'session',error:error instanceof Error?error.message:'Черновик недоступен.'};}
}
export function ProjectRoutePractice(props:ProjectRoutePracticeProps) {
  const version=getProjectRouteVersion(props.plan);
  const milestone=props.plan.milestones[props.milestoneIndex];
  if(!milestone)return null;
  const key=[props.scope.learnerScope,props.scope.projectId,version,milestone.id].join('|');
  return <ProjectRoutePracticeInner key={key} {...props} version={version}/>;
}
function ProjectRoutePracticeInner({plan,scope,milestoneIndex,topicTitle,onGoToMilestone,onStateChange,onVerified,onStandalone,onProduct,version}:ProjectRoutePracticeProps&{version:string}) {
  const milestone=plan.milestones[milestoneIndex];
  const identity:DraftIdentity={...scope,langId:plan.langId,topicId:'route:'+version+':'+milestone.id};
  const [initialState]=useState(()=>readState(plan,scope));
  const [state,setState]=useState(initialState.state);
  const [initialDraft]=useState(()=>loadDraft(plan,scope,milestoneIndex,identity));
  const [draft,setDraft]=useState(initialDraft.draft);
  const draftRef=useRef(draft);
  const [storage,setStorage]=useState(initialDraft.storage);
  const [storageError,setStorageError]=useState(initialState.error||initialDraft.error);
  const [outcome,setOutcome]=useState<Outcome|null>(null);
  const [running,setRunning]=useState(false);
  const [referenceOpen,setReferenceOpen]=useState(initialDraft.draft.revealedSolution);
  const activeRun=useRef<AbortController|null>(null);
  const stateRef=useRef(state);
  const live=useRef(true);
  useEffect(()=>{
    live.current=true;
    const refresh=()=>{
      const next=readState(plan,scope);
      const old=stateRef.current;
      if(old?.revision!==next.state?.revision||old?.storageError!==next.state?.storageError||old?.routeVersion!==next.state?.routeVersion||!next.state){
        activeRun.current?.abort();activeRun.current=null;setRunning(false);setOutcome(null);
        stateRef.current=next.state;setState(next.state);
      }
      if(next.error)setStorageError(next.error);
      else if(old?.storageError)setStorageError(prev=>prev===old.storageError?'':prev);
    };
    window.addEventListener('storage',refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('spriq:project-route-changed',refresh);
    return()=>{
      live.current=false;
      activeRun.current?.abort();activeRun.current=null;
      window.removeEventListener('storage',refresh);window.removeEventListener('focus',refresh);
      window.removeEventListener('spriq:project-route-changed',refresh);
    };
  },[plan,scope.learnerScope,scope.projectId]);
  const active=state?.activeSnapshots.find(s=>s.milestoneIndex===milestoneIndex);
  const locked=!state||Boolean(state.storageError)||milestoneIndex>state.nextIndex;
  const historical=state?.history.filter(record=>record.milestoneId===milestone.id).at(-1);
  const recoverable=historical&&historical.revision!==active?.revision?historical:undefined;
  const next=plan.milestones[milestoneIndex+1];
  const stale=state?.staleMilestoneIds.includes(milestone.id)??false;
  const matching=Boolean(active&&active.code===draft.code);
  function cancel() {
    activeRun.current?.abort();activeRun.current=null;setRunning(false);
  }
  function update(patch:Partial<CodeDraft>,clearResult=true) {
    if(clearResult){cancel();setOutcome(null);}
    const value={...draftRef.current,...patch};
    draftRef.current=value;setDraft(value);
    try {saveCodeDraft(identity,'build',value);setStorage('saved');setStorageError('');}
    catch(error){setStorage('session');setStorageError('Черновик остался в памяти этой вкладки. Скопируйте код перед закрытием. '+(error instanceof Error?error.message:''));}
  }
  function commit(snapshot:CodeDraft,base:ProjectRouteState,verification:'executed'|'manual',message:string) {
    // A recheck cannot award a new topic every time the same stage is opened.
    const firstVerified=verification==='executed'&&!base.history.some(record=>record.milestoneId===milestone.id&&record.routeVersion===version&&record.verification!=='manual');
    try{
      const changed=saveRouteMilestone(plan,scope,milestoneIndex,snapshot.code,verification,{assisted:snapshot.revealedSolution,expectedRevision:base.revision});
      stateRef.current=changed;setState(changed);onStateChange();
      if(firstVerified)onVerified();
      return true;
    }catch(error){
      const fresh=readState(plan,scope);stateRef.current=fresh.state;setState(fresh.state);
      setOutcome({status:'fail',engine:verification==='manual'?'Локальная самопроверка':'Проверка этапа',feedback:message+' Но результат не сохранён: '+(error instanceof Error?error.message:'хранилище недоступно.'),checkedPaths:[]});
      return false;
    }
  }
  function candidateWorkspace(source:string) {
    const prior=assembleRouteWorkspace(plan,scope,milestoneIndex-1);
    const files=new Map(prior.map(f=>[f.path,{path:f.path,code:f.code}]));
    files.set(milestone.path,{path:milestone.path,code:source});
    return [...files.values()];
  }
  function exportDraft() {
    const base=readState(plan,scope);
    if(!base.state||base.state.storageError||milestoneIndex>base.state.nextIndex){setStorageError(base.error||'Сначала сохраните предыдущие этапы.');return;}
    try{
      const files=candidateWorkspace(draftRef.current.code);
      const names=new Set(files.map(f=>f.path.toLowerCase()));
      let doc='SPRIQ_STAGE_REVIEW.md';
      for(let n=1;names.has(doc.toLowerCase());n++)doc='SPRIQ_STAGE_REVIEW_'+n+'.md';
      const cases=(milestone.inputCases??[]).map(c=>[
        '## '+c.name,'Ввод:','~~~text',c.input,'~~~','Ожидаемый вывод:','~~~text',c.expectedOutput,'~~~',
      ].join('\n')).join('\n\n');
      const readme=[
        '# '+plan.title+' — черновик этапа '+(milestoneIndex+1),'',
        '**НЕ ПРОВЕРЕН.** Текущий файл — ваш черновик, не сохранённый результат автоматического теста.',
        'Архив содержит только ваши фактические ранее сохранённые файлы, текущий черновик и явно указанные инфраструктурные файлы. Отсутствующие этапы и эталон не добавляются.',
        'Файл этапа: '+milestone.path,'Точка проверки: '+(milestone.checkEntryPath??milestone.path),'',
        '## Условие',milestone.prompt,'','## Критерии',...milestone.acceptance.map(t=>'- '+t),'',
        '## Команды запуска итогового проекта','До завершения остальных этапов запускайте только имеющиеся модули. Используйте изолированную локальную учебную среду.',...plan.runCommands.map(c=>'    '+c),
        ...(milestone.expectedOutput!==undefined?['','## Ожидаемый вывод','~~~text',milestone.expectedOutput,'~~~']:[]),
        ...(cases?['',cases]:[]),
        ...(milestone.testCode?['','## Авторские тесты этапа (запускайте в контексте указанной точки проверки)','~~~',milestone.testCode,'~~~']:[]),
        ...(milestone.sqlCheck?['','## Проверочный запрос SQL','Сначала выполните ваши скрипты этапов по порядку в новой базе, затем проверочный запрос:','~~~sql',milestone.sqlCheck,'~~~']:[]),
        '','Скачивание черновика не изменяет прогресс и не подтверждает работоспособность. После локальной проверки можно явно отметить самопроверку в Spriq.',
      ].join('\n');
      triggerDownloadZip(plan.projectId.replace(/[^\w.-]/g,'-')+'-stage-'+(milestoneIndex+1)+'-draft.zip',[...files.map(f=>({path:f.path,content:f.code})),{path:doc,content:readme}]);
    }catch(error){setStorageError(error instanceof Error?error.message:'Не удалось скачать черновик.');}
  }
  async function check() {
    if(activeRun.current)return;
    const base=readState(plan,scope);stateRef.current=base.state;setState(base.state);
    if(!base.state||base.state.storageError||milestoneIndex>base.state.nextIndex){setStorageError(base.error||'Сначала сохраните предыдущие этапы.');return;}
    const snapshot=draftRef.current;
    if(!snapshot.code.trim()){setOutcome({status:'fail',engine:'Проверка проекта',feedback:'Напишите код этапа.',checkedPaths:[]});return;}
    const controller=new AbortController();activeRun.current=controller;setRunning(true);setOutcome(null);
    const current=()=>live.current&&activeRun.current===controller&&!controller.signal.aborted&&draftRef.current===snapshot;
    try{
      // Do not include an old checked revision of this path or any future module.
      const files=candidateWorkspace(snapshot.code);
      const result=await checkProjectRouteMilestone(plan,milestoneIndex,files,controller.signal);
      if(!current())return;
      if(result.status==='pass'){
        if(commit(snapshot,base.state,'executed',result.feedback))setOutcome(result);
      }else setOutcome(result);
    }catch(error){
      if(current())setOutcome({status:'unavailable',engine:'Проверка проекта',feedback:'Не удалось выполнить проверку: '+(error instanceof Error?error.message:'среда недоступна.'),checkedPaths:[]});
    }finally{
      if(activeRun.current===controller){activeRun.current=null;setRunning(false);}
    }
  }
  function manual() {
    if(!outcome||(outcome.status!=='unavailable'&&outcome.status!=='review')||running||!draftRef.current.code.trim())return;
    if(!window.confirm('Вы запустили именно свой накопленный проект и сверили этот этап с условиями в отдельной учебной среде? Снимок будет сохранён как самостоятельная проверка, без автоматического зачёта.'))return;
    const base=readState(plan,scope);
    if(!base.state||base.state.storageError||milestoneIndex>base.state.nextIndex){setStorageError(base.error||'Сначала сохраните предыдущие этапы.');return;}
    const message='Сохранён ваш фактический код по самостоятельной проверке. Автоматический тест не подтверждён.';
    if(commit(draftRef.current,base.state,'manual',message))setOutcome({status:'manual',engine:'Самостоятельная проверка',feedback:message,checkedPaths:[milestone.path]});
  }
  function reset() {
    let source:string;
    try{source=getRouteMilestoneStarter(plan,scope,milestoneIndex);}catch(error){setStorageError(error instanceof Error?error.message:'Не удалось восстановить основу.');return;}
    if(source===draftRef.current.code)return;
    if(!window.confirm('Заменить черновик этого этапа последней сохранённой рабочей основой? Эталон задания не подставляется. Проверенная версия проекта и другие этапы сохранятся.'))return;
    update({code:source});
  }
  function revealReference() {
    if(referenceOpen){setReferenceOpen(false);return;}
    setReferenceOpen(true);update({revealedSolution:true},false);
  }
  const revealedHints=milestone.hints.slice(0,draft.hintStep);
  const reviewed=state?.reviewedCount??0,verified=state?.completedCount??0;
  const total=plan.milestones.length;
  return <section className="card route-practice" data-testid="route-practice" data-milestone-id={milestone.id}>
    <header className="route-practice-header">
      <div>
        <div className="learning-kicker"><Target size={15}/> МАРШРУТ ВАШЕГО ПРОЕКТА</div>
        <h2>{milestoneIndex+1}. {milestone.title}</h2>
        <p><strong>{plan.title}</strong> · теория «{topicTitle}»</p>
        <span className="badge badge-accent"><FileCode2 size={13}/> <code>{milestone.path}</code></span>
      </div>
      <button type="button" className="btn btn-secondary btn-sm" data-testid="route-standalone-toggle" onClick={()=>{cancel();onStandalone();}}><BookOpen size={15}/> Самостоятельное упражнение</button>
    </header>
    <details className="route-stage-picker" data-testid="route-stage-picker">
      <summary>План проекта <span>Этап {milestoneIndex+1} из {total}</span></summary>
    <div className="route-progress" aria-label="Прогресс накопленного проекта">
      <div><strong>{reviewed}/{total}</strong><span>Файлы этапов сохранены (вкл. самопроверку)</span><LearningProgress aria-label="Этапы сохранены" max={total} value={reviewed}/></div>
      <div><strong>{verified}/{total}</strong><span>Проверены автоматически</span><LearningProgress aria-label="Этапы подтверждены" max={total} value={verified}/></div>
    </div>
    <nav className="route-practice-stage-list" aria-label="Этапы проекта">
      {plan.milestones.map((stage,i)=>{
        const snap=state?.activeSnapshots.find(s=>s.milestoneIndex===i);
        const kind=snap?snap.verification==='manual'?'manual':'verified':state&&!state.storageError&&i===state.nextIndex?'current':!state||state.storageError||i>state.nextIndex?'blocked':'pending';
        return <button type="button" key={stage.id} data-testid={'route-milestone-'+stage.id} aria-current={i===milestoneIndex?'step':undefined} className={'route-practice-stage '+kind+(i===milestoneIndex?' selected':'')} onClick={()=>{if(i!==milestoneIndex){cancel();onGoToMilestone(stage.id);}}}>
          <span className="route-practice-stage-number">{snap?.verification!=='manual'&&snap?<CheckCircle2 size={16}/>:i+1}</span><span>{stage.title}</span><small>{kind==='verified'?'Проверен':kind==='manual'?'Самопроверка':kind==='blocked'?'После предыдущих':'Доступен'}</small>
        </button>;
      })}
    </nav>
    </details>
    {locked&&<div className="route-notice" role="status"><AlertCircle size={17}/><div><strong>{state?.storageError||!state?'Хранилище маршрута недоступно.':'Сначала сохраните предыдущие этапы.'}</strong><p>Можно читать условие и готовить черновик, но проверка требует фактических предыдущих файлов. Эталон вместо них не используется.</p>{state&&!state.storageError&&state.nextIndex<total&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>onGoToMilestone(plan.milestones[state.nextIndex].id)}>Перейти к доступному этапу <ArrowRight size={14}/></button>}</div></div>}
    {stale&&<div className="route-notice"><GitBranch size={16}/><div>Предыдущий модуль изменён или контракт маршрута обновился. Старые снимки сохранены в истории; этот этап нужно проверить снова.
      {recoverable&&<p><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{if(window.confirm('Восстановить код архивной версии в текущий черновик? Он не будет считаться проверенным, пока не выполните тесты нового контракта.'))update({code:recoverable.code,revealedSolution:recoverable.assisted});}}>Восстановить архивный черновик</button></p>}</div></div>}
    {active&&<div className="route-snapshot-status" role="status">{active.verification==='manual'?'Сохранена версия, отмеченная вами после самопроверки.':'Сохранена версия, прошедшая автоматические проверки.'}{!matching?' Текущий черновик отличается от сохранённой версии.':''}</div>}
    {(state?.storageError||storageError)&&<div className="route-notice" role="alert"><AlertCircle size={16}/><div>{state?.storageError||storageError}</div></div>}
    <div className="route-practice-grid">
      <div className="route-requirements">
        <h3>Задача этапа</h3>
        <p className="route-prompt">{milestone.prompt}</p>
        <h4>Критерии приёмки</h4>
        <ul>{milestone.acceptance.map((text,i)=><li key={i}>{text}</li>)}</ul>
        <p className="route-context-note">Один этап может объединять несколько тем. Сохранённые модули этой цели используются в следующем этапе; отдельные упражнения и их прогресс не переписываются.</p>
        {milestone.inputCases?.length?<details><summary>Примеры проверок ({milestone.inputCases.length})</summary>{milestone.inputCases.map((c,i)=><div className="route-case" key={i}><strong>{c.name}</strong><span>Ввод</span><pre>{c.input||'(пусто)'}</pre><span>Ожидаемый вывод</span><pre>{c.expectedOutput||'(пусто)'}</pre></div>)}</details>:milestone.expectedOutput!==undefined?<details><summary>Ожидаемый вывод</summary><pre className="route-code-sample">{milestone.expectedOutput||'(пусто)'}</pre></details>:null}
        {!!revealedHints.length&&<ol className="route-hints">{revealedHints.map((hint,i)=><li key={i}>{hint}</li>)}</ol>}
        <div className="route-action-row">
          <button type="button" className="btn btn-secondary btn-sm" data-testid="route-hint" disabled={running||draft.hintStep>=milestone.hints.length} onClick={()=>update({hintStep:Math.min(draft.hintStep+1,milestone.hints.length),hintTotal:milestone.hints.length},false)}><Lightbulb size={14}/> Подсказка {draft.hintStep}/{milestone.hints.length}</button>
          <button type="button" className="btn btn-ghost btn-sm" data-testid="route-reference" disabled={running} aria-expanded={referenceOpen} onClick={revealReference}>{referenceOpen?'Скрыть эталон':'Показать эталон'}</button>
        </div>
        {referenceOpen&&<div className="route-reference"><strong>Учебный эталон (не сохранён в ваши файлы)</strong><pre>{milestone.reference}</pre><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{if(window.confirm('Заменить черновик показанным эталоном? Это будет отмечено как решение с подсказкой. Снимок проверенного проекта не изменится.'))update({code:milestone.reference,revealedSolution:true});}}>Вставить с отметкой подсказки</button></div>}
      </div>
      <div className="route-editor-column">
        <div className="route-editor-chrome">
          <header><span><Code2 size={16}/> <code>{milestone.path}</code></span><button type="button" className="btn btn-ghost btn-sm" data-testid="route-reset-draft" onClick={reset}><RotateCcw size={14}/> Рабочая основа</button></header>
          <div data-testid="route-code"><CodeEditor value={draft.code} lang={plan.langId} minHeight={330} onChange={code=>{if(code!==draftRef.current.code)update({code});}} onRun={()=>void check()}/></div>
        </div>
        <div className="route-draft-status" data-testid="route-draft-status" role="status">{storage==='saved'?'Черновик сохранён на устройстве':storage==='session'?'Черновик только в этой вкладке':'Изменения сохраняются автоматически'}{draft.revealedSolution?' · эталон был открыт':''}</div>
        <div className="route-action-row">
          <button type="button" className="btn btn-primary" data-testid="route-check" disabled={locked||running||!draft.code.trim()} aria-busy={running} onClick={()=>void check()}>{running?<Loader2 size={17} className="spin"/>:<Play size={16}/>} {running?'Проверяем код…':outcome?'Проверить ещё раз':'Проверить этап'}</button>
          <button type="button" className="btn btn-secondary" data-testid="route-export-draft" disabled={locked||running||!draft.code.trim()} onClick={exportDraft}><Download size={15}/> Скачать черновик этапа</button>
          {running&&<button type="button" className="btn btn-secondary" onClick={()=>{cancel();setOutcome(null);}}>Отменить</button>}
          {!running&&!locked&&(outcome?.status==='unavailable'||outcome?.status==='review')&&<button type="button" className="btn btn-secondary" data-testid="route-manual-review" onClick={manual}>Проверил локально</button>}
        </div>
        <CodeMentorPanel identity={JSON.stringify([scope.learnerScope,scope.projectId,version,milestone.id])}
          lang={plan.langId} topicTitle={milestone.title} taskPrompt={milestone.prompt} userCode={draft.code} disabled={running}/>
        {(outcome?.status==='unavailable'||outcome?.status==='review')&&<details className="route-local-help"><summary>Как проверить локально</summary><p>Скачайте черновик с фактическими зависимостями и критериями. Команды итогового проекта приведены ниже; на промежуточном этапе используйте имеющиеся файлы.</p><pre>{plan.runCommands.join('\n')}</pre></details>}
        {outcome&&<div className={'route-result '+outcome.status} data-testid="route-check-result" data-status={outcome.status} role="status">
          {outcome.status==='pass'?<CheckCircle2 size={18}/>:outcome.status==='fail'?<XCircle size={18}/>:<AlertCircle size={18}/>}<div><strong>{outcome.status==='pass'?'Этап подтверждён':outcome.status==='manual'?'Самопроверка сохранена':outcome.status==='fail'?'Этап не засчитан':'Требуется самостоятельная проверка'} · {outcome.engine}</strong><p>{outcome.feedback}</p></div>
        </div>}
        {outcome&&'run'in outcome&&outcome.run&&<div className="route-terminal"><header>Терминал · {outcome.run.engine} · {outcome.run.verification==='executed'?'exit '+outcome.run.exitCode:'не выполнялся'} · {outcome.run.durationMs} мс</header><pre>{[outcome.run.stdout,outcome.run.stderr].filter(Boolean).join('\n')||'(вывод пуст)'}</pre>{outcome.run.testResults?.map((t,i)=><div key={i} style={{color:t.passed?'#34d399':'#f87171'}}>{t.passed?'✓':'×'} {t.name}: {t.detail}</div>)}</div>}
        {outcome&&'sqlResult'in outcome&&outcome.sqlResult?.ok&&outcome.sqlResult.columns.length>0&&<div className="route-table-scroll"><table className="mono"><thead><tr>{outcome.sqlResult.columns.map((col,i)=><th key={i}>{col}</th>)}</tr></thead><tbody>{outcome.sqlResult.rows.slice(0,100).map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell===null?'NULL':String(cell)}</td>)}</tr>)}</tbody></table></div>}
        {matching&&<div className="route-action-row route-next-row">{next?<button type="button" className="btn btn-primary" data-testid="route-next" onClick={()=>onGoToMilestone(next.id)}>Следующий этап <ArrowRight size={16}/></button>:<button type="button" className="btn btn-primary" data-testid="route-open-product" onClick={onProduct}>Открыть накопленный продукт <ArrowRight size={16}/></button>}<span>{active?.verification==='manual'?'Автоматическая проверка не подтверждена.':'Изменения модуля сохранены.'}</span></div>}
      </div>
    </div>
  </section>;
}
