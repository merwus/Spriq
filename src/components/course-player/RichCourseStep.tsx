import { useId, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, FileText, RotateCcw } from 'lucide-react';
import {
  type AssessmentQuestion, type AssessmentResult, type Responses,
  safeCourseUrl, isRichCourseStep, validAssessment, passThreshold,
  questionKind, questionAnswered, correctResponse, gradeAssessment,
  assignmentDraftKey, assessmentDraftKey, assessmentRevision, DRAFT_LIMIT,
} from '../../services/coursePlayer';
import { RequestReview } from '../teacher/RequestReview';
import type { SignalKind } from '../../services/learningFeedback';
import './course-player.css';


export interface RichStepData {
  id: string;
  type: string;
  title: string;
  body: string;
  hint?: string;
  explanation?: string;
  mediaUrl?: string;
  mediaKind?: 'image' | 'audio' | 'video' | 'link';
  mediaAlt?: string;
  transcript?: string;
  resourceUrl?: string;
  resourceLabel?: string;
  rubric?: string[];
  sampleAnswer?: string;
  questions?: AssessmentQuestion[];
  passPercent?: number;
}
interface Props {
  courseId: string;
  learnerScope?: string;
  step: RichStepData;
  preview?: boolean;
  completed?: boolean;
  onComplete: () => void;
  onSignal?:(kind:SignalKind)=>void;
  onPreviewComplete?: () => void;
}
interface BlockProps {
  step: RichStepData; preview: boolean; done: boolean; complete: () => void;
  courseId: string; scope: string; onSignal?:(kind:SignalKind)=>void;
}

function readLocal(key: string): string {
  try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; }
}
function writeLocal(key: string, value: string): boolean {
  try {
    if (value) window.localStorage.setItem(key,value);
    else window.localStorage.removeItem(key);
    return true;
  } catch { return false; }
}

function Plain({ children }: { children?: string }) {
  return children?.trim() ? <p className="cp-plain">{children}</p> : null;
}
function Problem({ children }: { children: string }) {
  return <p className="cp-problem" role="alert">{children}</p>;
}
function Note({ children }: { children: string }) {
  return <p className="cp-note">{children}</p>;
}
function CompleteButton({ done, preview, disabled, label, onClick }: { done:boolean;preview:boolean;disabled?:boolean;label:string;onClick:()=>void }) {
  return done
    ? <p className="cp-status" role="status"><CheckCircle2 size={18} aria-hidden="true"/>{preview?'Пробное завершение. Реальный прогресс не изменился.':'Шаг отмечен как завершённый.'}</p>
    : <button className="btn btn-primary" type="button" disabled={disabled} onClick={onClick}>{label}</button>;
}
function Hints({ hint,onSignal }: { hint?:string;onSignal?:(kind:SignalKind)=>void }) {
  return hint?.trim() ? <details className="cp-reveal" onToggle={e=>{if(e.currentTarget.open)onSignal?.('help');}}><summary>Подсказка автора</summary><Plain>{hint}</Plain></details> : null;
}

function MediaBlock({step, done, preview, complete,onSignal}: BlockProps) {
  const url = safeCourseUrl(step.mediaUrl);
  const kind = step.mediaKind ?? 'link';
  const [loaded,setLoaded] = useState(false);
  const [opened,setOpened] = useState(false);
  const [transcriptRead,setTranscriptRead] = useState(false);
  const [failed,setFailed] = useState(false);
  if (!url || !['image','audio','video','link'].includes(kind)) return <Problem>Медиафайл пока не настроен: проверьте тип и безопасную ссылку в редакторе.</Problem>;
  const origin = url.startsWith('/') ? 'файл SPRIQ' : new URL(url).hostname;
  return <div className="cp-stack">
    <Plain>{step.body}</Plain>
    <Note>{'Источник: ' + origin + '. Внешний файл или сайт загружается только по вашему действию.'}</Note>
    {kind !== 'link' && !loaded && <button className="btn btn-secondary" type="button" onClick={()=>{setLoaded(true);setFailed(false);}}>
      {kind==='image'?'Показать изображение':kind==='audio'?'Загрузить аудио':'Загрузить видео'}
    </button>}
    {loaded && kind==='image' && !failed && <img className="cp-image" src={url} alt={step.mediaAlt?.trim() || 'Изображение к уроку: '+step.title} referrerPolicy="no-referrer" onLoad={()=>setOpened(true)} onError={()=>setFailed(true)}/>}
    {loaded && kind==='audio' && !failed && <audio className="cp-media" src={url} controls preload="none" onPlay={()=>setOpened(true)} onError={()=>setFailed(true)} aria-label={step.mediaAlt || step.title}/>}
    {loaded && kind==='video' && !failed && <video className="cp-media" src={url} controls playsInline preload="none" onPlay={()=>setOpened(true)} onError={()=>setFailed(true)} aria-label={step.mediaAlt || step.title}/>}
    {failed && <Problem>Не удалось воспроизвести файл в браузере. Откройте источник или воспользуйтесь расшифровкой, если она есть.</Problem>}
    <a className="btn btn-secondary cp-link" href={url} target="_blank" rel="noopener noreferrer" onClick={()=>setOpened(true)}>
      <ArrowUpRight size={16} aria-hidden="true"/> {kind==='link'?'Открыть медиаматериал в новой вкладке':'Открыть исходный файл'}
    </a>
    {step.transcript?.trim() && <details className="cp-reveal" onToggle={e=>{if(e.currentTarget.open)setTranscriptRead(true);}}><summary>Расшифровка / текстовая версия</summary><Plain>{step.transcript}</Plain></details>}
    <Hints hint={step.hint} onSignal={onSignal}/>
    <Note>Материал можно изучить в удобном темпе; воспроизведение файла не засчитывает его автоматически.</Note>
    <CompleteButton done={done} preview={preview} disabled={!opened&&!transcriptRead} label="Отметить материал изученным" onClick={complete}/>
  </div>;
}

function ResourceBlock({step,done,preview,complete,onSignal}: BlockProps) {
  const url = safeCourseUrl(step.resourceUrl);
  const [opened,setOpened] = useState(false);
  if (!url) return <Problem>Ссылка на ресурс отсутствует или небезопасна. Проверьте её в редакторе.</Problem>;
  return <div className="cp-stack">
    <Plain>{step.body}</Plain>
    <div className="cp-resource">
      <FileText size={22} aria-hidden="true"/>
      <div>
        <strong>{step.resourceLabel?.trim() || 'Материал к уроку'}</strong>
        <Note>{url.startsWith('/') ? 'Файл курса · открытие или скачивание' : new URL(url).hostname + ' · новая вкладка'}</Note>
      </div>
    </div>
    <a href={url} rel="noopener noreferrer" target="_blank" className="btn btn-secondary cp-link" onClick={()=>setOpened(true)}><ArrowUpRight size={16} aria-hidden="true"/> Открыть ресурс</a>
    <Hints hint={step.hint} onSignal={onSignal}/>
    <Note>Изучите содержание и только затем отметьте выполнение. Само открытие ссылки не даёт зачёт.</Note>
    <CompleteButton done={done} preview={preview} disabled={!opened} label="Отметить ресурс изученным" onClick={complete}/>
  </div>;
}

function AssignmentBlock({step,done,preview,complete,courseId,scope,onSignal}: BlockProps) {
  const key = assignmentDraftKey(courseId,step.id,scope);
  const [draft,setDraft] = useState(()=>preview?'':readLocal(key).slice(0,DRAFT_LIMIT));
  const [checked,setChecked] = useState<number[]>([]);
  const [model,setModel] = useState(false);
  const [storageFailed,setStorageFailed] = useState(false);
  const draftId = useId();
  const rubric = Array.isArray(step.rubric) ? step.rubric.filter(r=>typeof r==='string'&&r.trim()) : [];
  function changeDraft(next: string) {
    setDraft(next);setChecked([]);if (!next.trim()) setModel(false);
    if (!preview) setStorageFailed(!writeLocal(key,next));
  }
  if (!step.body?.trim() || !rubric.length) return <Problem>Для самостоятельной работы необходимо условие и хотя бы один критерий самопроверки.</Problem>;
  const hasDraft = draft.trim().length>0;
  const allChecked = rubric.every((_,i)=>checked.includes(i));
  return <div className="cp-stack">
    <Plain>{step.body}</Plain>
    <Hints hint={step.hint} onSignal={onSignal}/>
    <label htmlFor={draftId} className="cp-strong">Ваше решение</label>
    <textarea id={draftId} className="textarea cp-draft" rows={6} maxLength={DRAFT_LIMIT} value={draft} onChange={e=>changeDraft(e.target.value)} placeholder="Запишите ответ или ход решения своими словами."/>
    <Note>{preview?'Черновик доступен только в этом пробном просмотре.':storageFailed?'Не удалось сохранить черновик в браузере. Не закрывайте страницу, пока не скопируете свой ответ.':'Черновик сохраняется только в браузере для этого ученика; он не отправляется автору курса.'}</Note>
    {step.sampleAnswer?.trim() && <div className="cp-stack">
      <button className="btn btn-secondary" type="button" disabled={!hasDraft} aria-expanded={model} onClick={()=>{if(!model)onSignal?.('help');setModel(v=>!v);}}>{model?'Скрыть образец':'Свериться с образцом после попытки'}</button>
      {model && <div className="cp-model"><strong>Один из возможных вариантов решения</strong><Plain>{step.sampleAnswer}</Plain></div>}
    </div>}
    <fieldset className="cp-field">
      <legend>Самопроверка по критериям</legend>
      <Note>Отмечайте только те пункты, которые можете показать в своём ответе. При изменении ответа отметки сбросятся.</Note>
      {rubric.map((criterion,i)=><label className="cp-choice" key={i}><input type="checkbox" checked={checked.includes(i)} disabled={!hasDraft} onChange={()=>setChecked(prev=>prev.includes(i)?prev.filter(n=>n!==i):[...prev,i])}/><span>{criterion}</span></label>)}
      <p className="cp-note">{checked.length} из {rubric.length} критериев отмечено.</p>
    </fieldset>
    <Note>Это самостоятельная оценка, а не проверка преподавателем или автоматическая оценка решения.</Note>
    <CompleteButton done={done} preview={preview} disabled={!hasDraft||!allChecked} label="Завершить самостоятельную работу" onClick={()=>{onSignal?.('attempt');complete();}}/>
    {!preview&&hasDraft&&<RequestReview workKey={courseId+':'+step.id} title={step.title} prompt={step.body} answer={draft} rubric={rubric} accountId={scope.startsWith('account:')?Number(scope.slice(8)):null}/>}
  </div>;
}

function loadAssessmentDraft(key:string,revision:string,questions:AssessmentQuestion[]):Responses {
  try {
    const saved=JSON.parse(readLocal(key));
    if (!saved || saved.revision!==revision || !saved.answers || typeof saved.answers!=='object' || Array.isArray(saved.answers)) return {};
    return Object.fromEntries(questions.filter(q=>Object.hasOwn(saved.answers,q.id)&&questionAnswered(q,saved.answers[q.id])).map(q=>[q.id,saved.answers[q.id]]));
  } catch { return {}; }
}
function AssessmentBlock(props: BlockProps) {
  const {step} = props;
  const threshold=passThreshold(step.passPercent);
  if (!validAssessment(step.questions) || threshold===null) return <Problem>Итоговая проверка пока не настроена: проверьте вопросы, правильные ответы и проходной процент в редакторе.</Problem>;
  // Grading rules can change without altering visible prompts. Reset a live
  // attempt on such an edit, while preserving historical completion and its draft.
  const gradingKey=JSON.stringify([assessmentRevision(step.questions),threshold,step.questions.map(q=>[q.correctIndices,q.acceptedAnswers])]);
  return <AssessmentAttempt key={gradingKey} {...props} questions={step.questions} threshold={threshold}/>;
}
function AssessmentAttempt({step,courseId,scope,done,preview,complete,questions,threshold,onSignal}:BlockProps&{questions:AssessmentQuestion[];threshold:number}) {
  const key=assessmentDraftKey(courseId,step.id,scope);
  const revision=assessmentRevision(questions), prefix=useId(), resultRef=useRef<HTMLDivElement>(null);
  const [responses,setResponses]=useState<Responses>(()=>preview?{}:loadAssessmentDraft(key,revision,questions));
  const [result,setResult]=useState<AssessmentResult|null>(null);
  const [storageFailed,setStorageFailed]=useState(false);
  const answered=questions.filter(q=>questionAnswered(q,responses[q.id])).length;
  function change(q:AssessmentQuestion,value:string|number[]) {
    const next={...responses,[q.id]:value};setResponses(next);
    if(!preview)setStorageFailed(!writeLocal(key,JSON.stringify({revision,answers:next})));
  }
  function submit() {
    const graded=gradeAssessment(questions,responses,threshold);
    if(!graded||result)return;
    setResult(graded);onSignal?.(graded.passed?'pass':'miss');
    if(graded.passed)complete();
    requestAnimationFrame(()=>resultRef.current?.focus());
  }
  function retry() {
    setResponses({});setResult(null);
    if(!preview)setStorageFailed(!writeLocal(key,''));
    requestAnimationFrame(()=>document.getElementById(prefix+'-question-0')?.focus());
  }
  return <div className="cp-stack">
    <Plain>{step.body}</Plain>
    <p className="cp-note">Вопросов: {questions.length}. Для зачёта требуется не менее {threshold}% верных ответов. Порог считается без округления. У каждого вопроса одинаковый вес; выбор нескольких вариантов засчитывается только при полном совпадении.</p>
    {!result && done && <Note>Шаг был зачтён ранее. Новая попытка проверяет текущие вопросы, но не удаляет предыдущую отметку.</Note>}
    {!result && <p className="cp-note" aria-live="polite">Заполнено: {answered} из {questions.length}. {preview?'Ответы не сохраняются вне предпросмотра.':storageFailed?'Браузер не смог сохранить черновик.':'Черновик ответа хранится в браузере.'}</p>}
    {questions.map((q,i)=>{
      const kind=questionKind(q), response=responses[q.id], picked=Array.isArray(response)?response:[];
      return <fieldset className="cp-field" key={q.id}>
        <legend id={prefix+'-question-'+i} tabIndex={-1}>{i+1}. {q.prompt}</legend>
        {kind==='short' ? <>
          <label className="cp-note" htmlFor={prefix+'-short-'+i}>Краткий ответ (регистр и лишние пробелы не учитываются)</label>
          <input className="input cp-input" id={prefix+'-short-'+i} value={typeof response==='string'?response:''} disabled={!!result} maxLength={DRAFT_LIMIT} onChange={e=>change(q,e.target.value)}/>
        </> : <>
          <Note>{kind==='multi'?'Отметьте все подходящие варианты.':'Выберите один вариант.'}</Note>
          {q.options.map((option,oi)=><label className="cp-choice" key={oi}>
            <input type={kind==='multi'?'checkbox':'radio'} name={prefix+'-'+i} checked={picked.includes(oi)} disabled={!!result}
              onChange={()=>change(q,kind==='single'?[oi]:picked.includes(oi)?picked.filter(n=>n!==oi):[...picked,oi])}/>
            <span>{option}</span>
          </label>)}
        </>}
        {result && <div className="cp-model" data-answer-state={correctResponse(q,response)?'correct':'review'}>
          <strong>{correctResponse(q,response)?'Верно':'Неверно'}</strong>
          <p>Ожидаемый ответ: {kind==='short'?(q.acceptedAnswers??[]).join(' / '):q.correctIndices.map(n=>q.options[n]).join(' · ')}</p>
          <Plain>{q.explanation}</Plain>
        </div>}
      </fieldset>;
    })}
    {!result ? <button className="btn btn-primary" disabled={answered!==questions.length} type="button" onClick={submit}>Проверить ответы</button> : <>
      <div className="cp-result" data-result-state={result.passed?'correct':'review'} ref={resultRef} tabIndex={-1} role="status">
        <strong>{result.passed?'Проходной порог достигнут':'Проходной порог пока не достигнут'}</strong>
        <p>{result.correct} из {result.total} ({result.percent.toLocaleString('ru-RU',{maximumFractionDigits:2})}%) · требуется {threshold}%.</p>
        <p>{preview?'Пробный результат: реальные результаты не сохранены.':result.passed?'Учебный шаг зачтён.':done?'Прошлая успешная попытка остаётся зачтённой.':'Шаг пока не зачтён.'}</p>
      </div>
      <Plain>{step.explanation}</Plain>
      <button className="btn btn-secondary" type="button" onClick={retry}><RotateCcw size={16} aria-hidden="true"/> Новая попытка</button>
    </>}
  </div>;
}

function Block({step,courseId,learnerScope,preview=false,completed=false,onComplete,onPreviewComplete,onSignal}:Props) {
  const existingDone=completed&&(!preview||Boolean(onPreviewComplete));
  const [localDone,setLocalDone] = useState(existingDone);
  const called=useRef(existingDone);
  const done=localDone||existingDone;
  function complete() {
    if (done||called.current) return;
    called.current=true;
    setLocalDone(true);
    if (preview) onPreviewComplete?.();
    else onComplete();
  }
  const props:BlockProps={step,courseId,scope:learnerScope?.trim()||'guest',done,preview,complete,onSignal};
  return <section className="cp-player" aria-label={step.title}>
    {preview && <p className="cp-preview">Предпросмотр ученика · прогресс и ответы не сохраняются</p>}
    {step.type==='media' ? <MediaBlock {...props}/> : step.type==='resource' ? <ResourceBlock {...props}/> : step.type==='assignment' ? <AssignmentBlock {...props}/> : step.type==='assessment' ? <AssessmentBlock {...props}/> : null}
  </section>;
}
export function RichCourseStep(props:Props) {
  if (!isRichCourseStep(props.step.type)) return null;
  return <Block key={JSON.stringify([props.courseId,props.step.id,props.step.type,props.learnerScope,!!props.preview])} {...props}/>;
}
