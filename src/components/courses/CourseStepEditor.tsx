import { useState } from 'react';
import { ArrowDown,ArrowUp,Plus,Trash2,Upload } from 'lucide-react';
import type { CustomCourseStep, CustomAssessmentQuestion } from '../../data/customCoursesCatalog';
import { COURSE_ASSET_ACCEPT } from '../../services/courseAssetsApi';
import { createAssessmentQuestion, moveItem } from '../../services/courseBuilder';
import { Field, IconButton, Lines, NumberField, OptionEditor, SelectField } from './CourseFields';

export interface CourseStepEditorProps {
  step: CustomCourseStep;
  onPatch: (changes: Partial<CustomCourseStep>)=>void;
  canUploadAssets?: boolean;
  onUpload?: (file:File, field:'mediaUrl'|'resourceUrl')=>Promise<void>;
}
export function CourseStepEditor({step,onPatch,canUploadAssets,onUpload}:CourseStepEditorProps){
  const [uploadState,setUploadState]=useState('');
  async function upload(file:File|undefined,field:'mediaUrl'|'resourceUrl'){
    if(!file||!onUpload)return;
    if(file.size>25*1024*1024){setUploadState('Файл больше 25 МБ.');return;}
    setUploadState('Загружается…');
    try{await onUpload(file,field);setUploadState('Файл прикреплён.');}
    catch(e){setUploadState(e instanceof Error?e.message:'Загрузка не удалась.');}
  }
  const linkField=(field:'mediaUrl'|'resourceUrl')=><>
    <Field label={field==='mediaUrl'?'HTTPS-ссылка на мультимедиа':'HTTPS-ссылка на материал'} testId={field==='mediaUrl'?'media-url':'resource-url'} value={step[field]??''} maxLength={2048} onChange={v=>onPatch({[field]:v})} placeholder="https://…"/>
    <div className="studio-field">
      {canUploadAssets&&onUpload?<label className="btn btn-secondary btn-sm studio-upload"><Upload size={15}/> Прикрепить файл (до 25 МБ)<input type="file" aria-label="Прикрепить файл" accept={COURSE_ASSET_ACCEPT} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void upload(f,field);}} disabled={uploadState==='Загружается…'}/></label>:<small>Для загрузки файла сначала сохраните черновик на сервере. Можно указать внешнюю HTTPS-ссылку.</small>}
      {uploadState&&<small role="status">{uploadState}</small>}
    </div>
  </>;
  function assessmentQuestions(next:CustomAssessmentQuestion[]){onPatch({questions:next});}
  return <div className="studio-fields">
    <Field label="Название шага" testId="step-title" value={step.title} onChange={title=>onPatch({title})} maxLength={140}/>
    <NumberField label="Время прохождения, мин (необязательно)" testId="step-minutes" value={step.estimatedMinutes} onChange={estimatedMinutes=>onPatch({estimatedMinutes})} min={1} max={1440}/>
    <Field label="Учебный текст / условие задания" testId="step-body" area rows={8} value={step.body} onChange={body=>onPatch({body})} placeholder="Объясните понятие или сформулируйте действие ученика. Текст поддерживает переносы строк."/>
    {step.type==='theory'&&<>
      <Lines label="Ключевые тезисы" values={step.keyPoints??[]} onChange={keyPoints=>onPatch({keyPoints})} testId="key-points"/>
      {linkField('resourceUrl')}
    </>}
    {step.type==='quiz'&&<>
      <label className="studio-check"><input type="checkbox" checked={!!step.multiSelect} data-testid="quiz-multi" onChange={e=>{
        const multiSelect=e.currentTarget.checked;const selected=step.correctIndices?.[0]??step.correctIndex??0;
        onPatch({multiSelect,correctIndex:selected,correctIndices:[selected]});
      }}/> Несколько правильных ответов</label>
      <OptionEditor options={step.options??['','']} indices={step.multiSelect?step.correctIndices??[]:step.correctIndex===undefined?[]:[step.correctIndex]} multi={!!step.multiSelect} onChange={(options,correctIndices)=>onPatch({options,correctIndices,correctIndex:correctIndices[0]})}/>
    </>}
    {step.type==='short_answer'&&<Lines label="Допустимые ответы" values={step.acceptedAnswers??[]} onChange={acceptedAnswers=>onPatch({acceptedAnswers})} testId="accepted-answers" placeholder="Например: 12"/>}
    {(step.type==='flashcards'||step.type==='matching')&&<div className="studio-field">
      <strong>{step.type==='flashcards'?'Лицевая и обратная стороны':'Пары термина и ответа'}</strong>
      {(step.pairs??[]).map((pair,i)=><div className="studio-pair" key={i}>
        <Field label={'Левая сторона '+(i+1)} value={pair.left} testId={'pair-left-'+i} maxLength={1500} onChange={left=>onPatch({pairs:(step.pairs??[]).map((p,j)=>j===i?{...p,left}:p)})}/>
        <Field label={'Правая сторона '+(i+1)} value={pair.right} testId={'pair-right-'+i} maxLength={1500} onChange={right=>onPatch({pairs:(step.pairs??[]).map((p,j)=>j===i?{...p,right}:p)})}/>
        <div className="studio-mini-actions">
          <IconButton label="Пара выше" disabled={i===0} onClick={()=>onPatch({pairs:moveItem(step.pairs??[],i,i-1)})}><ArrowUp size={14}/></IconButton>
          <IconButton label="Пара ниже" disabled={i===(step.pairs?.length??0)-1} onClick={()=>onPatch({pairs:moveItem(step.pairs??[],i,i+1)})}><ArrowDown size={14}/></IconButton>
          <IconButton label={'Удалить пару '+(i+1)} onClick={()=>onPatch({pairs:(step.pairs??[]).filter((_,j)=>j!==i)})}><Trash2 size={14}/></IconButton>
        </div>
      </div>)}
      <button className="btn btn-secondary btn-sm" type="button" disabled={(step.pairs?.length??0)>=100} onClick={()=>onPatch({pairs:[...(step.pairs??[]),{left:'',right:''}]})}><Plus size={14}/> Добавить пару</button>
    </div>}
    {step.type==='ordering'&&<Lines label="Элементы в правильном порядке" values={step.orderedItems??[]} onChange={orderedItems=>onPatch({orderedItems})} testId="ordered-items"/>}
    {step.type==='fill_blank'&&<Field area label="Шаблон: каждое слово для ввода выделите {{скобками}}" testId="blank-template" value={step.blankTemplate??''} onChange={blankTemplate=>onPatch({blankTemplate})} placeholder="Вода замерзает при {{0}} °C."/>}
    {step.type==='checklist'&&<Lines label="Пункты чек-листа" values={step.checklistItems??[]} onChange={checklistItems=>onPatch({checklistItems})} testId="checklist-items"/>}
    {step.type==='code'&&<>
      <SelectField label="Язык" testId="code-lang" value={step.lang??'javascript'} onChange={v=>onPatch({lang:v as CustomCourseStep['lang']})} options={['javascript','typescript','python','sql'].map(value=>({value,label:value==='sql'?'SQL (SQLite)':value}))}/>
      <Field label="Начальный код ученика" area rows={6} testId="starter-code" value={step.starterCode??''} onChange={starterCode=>onPatch({starterCode})}/>
      {step.lang==='sql'?<Field label="Эталонный SQL-запрос (результат сравнивается с запросом учащегося)" area testId="sql-solution" value={step.sqlSolution??''} onChange={sqlSolution=>onPatch({sqlSolution})}/>:<Field label="Ожидаемый stdout (пустой вывод тоже допустим)" area testId="expected-output" value={step.expectedOutput??''} onChange={expectedOutput=>onPatch({expectedOutput})}/>}
    </>}
    {step.type==='media'&&<>
      <SelectField label="Вид мультимедиа" value={step.mediaKind??'link'} testId="media-kind" onChange={mediaKind=>onPatch({mediaKind:mediaKind as CustomCourseStep['mediaKind']})} options={[{value:'image',label:'Изображение'},{value:'audio',label:'Аудио'},{value:'video',label:'Видео'},{value:'link',label:'Внешняя страница'}]}/>
      {linkField('mediaUrl')}
      {step.mediaKind==='image'&&<Field label="Текстовое описание изображения (alt)" testId="media-alt" maxLength={1000} value={step.mediaAlt??''} onChange={mediaAlt=>onPatch({mediaAlt})}/>}
      {['video','audio'].includes(step.mediaKind??'')&&<Field label="Расшифровка или эквивалент материала" area testId="transcript" value={step.transcript??''} onChange={transcript=>onPatch({transcript})}/>}
      <small>Для прямой ссылки на видео/аудио используйте URL самого поддерживаемого файла. Для страницы видеохостинга используйте «Внешняя страница».</small>
    </>}
    {step.type==='resource'&&<><Field label="Название ссылки" testId="resource-label" maxLength={140} value={step.resourceLabel??''} onChange={resourceLabel=>onPatch({resourceLabel})}/>{linkField('resourceUrl')}</>}
    {step.type==='assignment'&&<>
      <Lines label="Критерии самостоятельной проверки" values={step.rubric??[]} onChange={rubric=>onPatch({rubric})} testId="rubric"/>
      <Field label="Образец или подробный разбор решения" area rows={6} value={step.sampleAnswer??''} onChange={sampleAnswer=>onPatch({sampleAnswer})} testId="sample-answer"/>
      <small>Это самопроверка ученика по авторским критериям, не автоматическая оценка преподавателем.</small>
    </>}
    {step.type==='assessment'&&<>
      <NumberField label="Проходной балл, %" testId="pass-percent" value={step.passPercent} onChange={passPercent=>onPatch({passPercent})} min={1} max={100}/>
      {(step.questions??[]).map((q,i)=>{
        const kind=q.kind??(q.correctIndices.length>1?'multi':'single'), update=(patch:Partial<CustomAssessmentQuestion>)=>assessmentQuestions((step.questions??[]).map(x=>x.id===q.id?{...x,...patch}:x));
        return <details className="card-subtle studio-question" key={q.id} open>
          <summary>Вопрос {i+1} {q.prompt?'· '+q.prompt:''}</summary>
          <div className="studio-mini-actions">
            <IconButton label="Вопрос выше" disabled={i===0} onClick={()=>assessmentQuestions(moveItem(step.questions??[],i,i-1))}><ArrowUp size={14}/></IconButton>
            <IconButton label="Вопрос ниже" disabled={i===(step.questions?.length??0)-1} onClick={()=>assessmentQuestions(moveItem(step.questions??[],i,i+1))}><ArrowDown size={14}/></IconButton>
            <IconButton label="Удалить вопрос" onClick={()=>assessmentQuestions((step.questions??[]).filter(x=>x.id!==q.id))}><Trash2 size={14}/></IconButton>
          </div>
          <Field label={'Формулировка вопроса '+(i+1)} testId={'assessment-prompt-'+i} maxLength={5000} area value={q.prompt} onChange={prompt=>update({prompt})}/>
          <SelectField label="Тип вопроса" testId={'assessment-kind-'+i} value={kind} onChange={v=>update(v==='short'?{kind:'short',options:[],correctIndices:[],acceptedAnswers:q.acceptedAnswers?.length?q.acceptedAnswers:['']}:{kind:v as CustomAssessmentQuestion['kind'],options:q.options.length?q.options:['',''],correctIndices:v==='single'?[q.correctIndices[0]??0]:q.correctIndices.length?q.correctIndices:[0],acceptedAnswers:undefined})} options={[{value:'single',label:'Один правильный ответ'},{value:'multi',label:'Несколько правильных'},{value:'short',label:'Короткий ответ'}]}/>
          {kind==='short'?<Lines label="Допустимые ответы" testId={'assessment-answers-'+i} values={q.acceptedAnswers??[]} onChange={acceptedAnswers=>update({acceptedAnswers})}/>:<OptionEditor prefix="assessment-" testSuffix={i+'-'} multi={kind==='multi'} options={q.options.length?q.options:['','']} indices={q.correctIndices} onChange={(options,correctIndices)=>update({options,correctIndices})}/>}
          <Field label="Объяснение ответа" area testId={'assessment-explanation-'+i} maxLength={5000} value={q.explanation} onChange={explanation=>update({explanation})}/>
        </details>;
      })}
      <button type="button" className="btn btn-secondary btn-sm" data-testid="assessment-add-question" disabled={(step.questions?.length??0)>=40} onClick={()=>assessmentQuestions([...(step.questions??[]),createAssessmentQuestion()])}><Plus size={14}/> Добавить вопрос</button>
    </>}
    <details className="card-subtle studio-question" open>
      <summary>Подсказка и обратная связь</summary>
      <Field label="Подсказка ученику" area value={step.hint??''} testId="step-hint" maxLength={5000} onChange={hint=>onPatch({hint})}/>
      <Field label="Пояснение после проверки" area value={step.explanation??''} testId="step-explanation" maxLength={5000} onChange={explanation=>onPatch({explanation})}/>
    </details>
  </div>;
}
