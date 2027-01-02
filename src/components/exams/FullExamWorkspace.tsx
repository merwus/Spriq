import {archive,skillTag} from '../../services/adaptiveExam';
import {RequestReview} from '../teacher/RequestReview';
import {Passport} from '../adaptive/ExamInsights';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useDialogFocus} from '../useDialogFocus';
import {ArrowLeft,ArrowRight,Check,Clock3,Flag,ListOrdered,Play,RotateCcw} from 'lucide-react';
import type {VariantSummary} from '../../data/examCatalog';
import {ExamMaterials,ExamResponse,type ExamTask} from './ExamMaterials';
import {getLanguageExamFormat} from '../../data/languageExamFormat';
import {closeWrittenPhase,completeExamRun,loadExamValue,newPhasedRun,newRun,openOralPhase,readRun,saveRun,scoreAnswer,summarizeRun,type ExamRun} from './examAttempt';
import './fullExam.css';
type Summary=VariantSummary&{durationMinutes?:number;notes?:string;sharedManualPoints?:number};
const clock=(s:number)=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
const verdict={correct:'Верно',incorrect:'Не совпало с ключом',manual:'Нужна проверка',empty:'Без ответа',partial:'Частично верно'};
type Filter='all'|'missed'|'manual'|'empty';
const filters:[Filter,string][]=[['all','Все задания'],['missed','Ошибки'],['manual','Нужна проверка'],['empty','Без ответа']];
export function FullExamWorkspace({variant,variantPicker,tasks,scope,onInsights,storageKey,onAnswer,onOpen,restoreOpen=false}:{variant:Summary;variantPicker?:ReactNode;tasks:ExamTask[];scope:string;onInsights:(skill?:string)=>void;storageKey:string;onAnswer:(correct:boolean)=>void;onOpen:(open:boolean)=>void;restoreOpen?:boolean}){
  const format=getLanguageExamFormat(variant.exam,variant.subjectId);
  function readVariantRun(raw:string|null){const r=readRun(raw);if(!r?.languagePhase)return r;
    if(!format||r.cursor>variant.totalTasks||Object.keys(r.answers).some(k=>+k>variant.totalTasks))return null;const p=r.languagePhase.stage,firstOral=format.writtenTasks+1;
    if(p==='written'&&(r.cursor>=firstOral||Object.keys(r.answers).some(k=>+k>=firstOral))||p==='awaiting-oral'&&(r.cursor!==firstOral||Object.keys(r.answers).some(k=>+k>=firstOral))||p==='oral'&&r.cursor<firstOral)return null;
    return r;
  }
  const [initial]=useState(()=>loadExamValue(storageKey)),stored=useRef(initial);
  const [data,setData]=useState(()=>readVariantRun(initial)),ref=useRef(data);
  const [open,setOpen]=useState(restoreOpen&&data!==null),[timed,setTimed]=useState(false),[timing,setTiming]=useState<'parts'|'combined'>('parts');
  const phase=data?.languagePhase?.stage,writing=phase==='written',awaitingOral=phase==='awaiting-oral',spoken=phase==='oral';
  const [warning,setWarning]=useState<null|'conflict'|'unavailable'|'invalid'>(initial&&!data?'invalid':null),[savedDurably,setSavedDurably]=useState(true),[phaseSaveError,setPhaseSaveError]=useState('');
  const [dialog,setDialog]=useState<null|'finish'|'leave'|'reset'>(null),[now,setNow]=useState(Date.now);
  const [filter,setFilter]=useState<Filter>('all'),[review,setReview]=useState(false),[reviewNumber,setReviewNumber]=useState(1);
  const durable=useRef(true),focusOnNav=useRef(false),heading=useRef<HTMLHeadingElement>(null),numberPanel=useRef<HTMLDetailsElement>(null),intro=useRef<HTMLHeadingElement>(null),returnIntro=useRef(false);
  function prompt(k:'finish'|'leave'|'reset'){setDialog(k);}
  function dismiss(){setDialog(null);}
  const dialogPanel=useDialogFocus(dialog!==null,dismiss);
  useEffect(()=>{if(dialog)dialogPanel.current?.querySelector<HTMLButtonElement>('.btn-secondary')?.focus()},[dialog,dialogPanel]);
  function flip(b:boolean){if(!b)returnIntro.current=true;setOpen(b);onOpen(b);}
  useEffect(()=>{if(!open&&returnIntro.current){returnIntro.current=false;intro.current?.focus()}},[open]);
  function write(run:ExamRun,requireDurable=false){
    let r:ReturnType<typeof saveRun>;try{r=saveRun(localStorage,storageKey,stored.current,run)}catch{r={state:'unavailable',raw:stored.current}};
    if(requireDurable&&r.state==='unavailable'){setPhaseSaveError('Не удалось сохранить переход между этапами. Таймер и сохранённая попытка не заменены. Освободите место и повторите.');return false;}
    setPhaseSaveError('');setWarning(r.state==='saved'?null:r.state);durable.current=r.state==='saved';setSavedDurably(durable.current);
    if(r.state==='conflict')return false;
    stored.current=r.raw;ref.current=run;setData(run);return true;
  }
  function countCompleted(run:ExamRun){
    for(const task of tasks){const input=run.answers[task.taskNumber];if(task.correctAnswer&&input?.trim()){const s=scoreAnswer(task,input);if(!s.pending&&s.status!=='partial')onAnswer(s.status==='correct');}}
  }
  function finish(){
    const r=ref.current;if(!r||r.ended!==null||r.languagePhase?.stage==='awaiting-oral')return;
    if(format&&r.languagePhase?.stage==='written'){
      const now=Date.now();if(write(closeWrittenPhase(r,now,format.writtenTasks+1),r.deadline!==null&&now<r.deadline)){focusOnNav.current=true;setDialog(null)}
      return;
    }
    const updated=completeExamRun(r,Date.now());
    if(!write(updated)){setDialog(null);return;}
    if(durable.current)countCompleted(updated);
    setDialog(null);setReview(false);setFilter('all');focusOnNav.current=true;
  }
  // Persist the absolute deadline; hidden-tab throttling and restarts cannot extend it.
  const finishRef=useRef(finish);useEffect(()=>{finishRef.current=finish});
  const deadline=data?.deadline, ended=data?.ended;
  useEffect(()=>{
    if(!deadline||ended!==null||warning==='conflict')return;
    const tick=()=>{const t=Date.now();setNow(t);if(t>=deadline)finishRef.current()};
    tick();const id=window.setInterval(tick,1000);document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick)};
  },[deadline,ended,warning]);
  useEffect(()=>{const cross=(e:StorageEvent)=>{if((e.key===storageKey||e.key===null)&&loadExamValue(storageKey)!==stored.current)setWarning('conflict')};const remote=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.scope===scope&&d.keys?.includes(storageKey)&&loadExamValue(storageKey)!==stored.current)setWarning('conflict');};window.addEventListener('storage',cross);window.addEventListener('spriq:private-study-remote',remote);return()=>{window.removeEventListener('storage',cross);window.removeEventListener('spriq:private-study-remote',remote)}},[storageKey,scope]);
  useEffect(()=>{if(focusOnNav.current){focusOnNav.current=false;heading.current?.focus()}},[data?.cursor,data?.ended,phase,open,review,reviewNumber]);
  function patch(f:(r:ExamRun)=>ExamRun){const r=ref.current;if(!r||r.ended!==null||r.languagePhase?.stage==='awaiting-oral'||warning==='conflict')return;if(r.deadline&&Date.now()>=r.deadline){finish();return;}write({...f(r),revision:r.revision+1});}
  const [archiveError,setArchiveError]=useState(false);
  function preserve(r:ExamRun){
    try{const ok=archive(scope,variant,tasks,r);setArchiveError(!ok);return ok;}catch{setArchiveError(true);return false;}
  }
  // Also migrate a completed pre-journal run before a learner can replace its draft.
  useEffect(()=>{if(data?.ended)preserve(data)},[scope,variant.id,data?.started,data?.ended]);
  function start(){
    if(ref.current?.ended&&!preserve(ref.current)){setDialog(null);return;}
    const t=Date.now();const initial=timed&&format&&timing==='parts'?newPhasedRun(t,format.writtenMinutes):newRun(t,timed&&variant.durationMinutes?variant.durationMinutes:null);
    if(write(initial,!!initial.languagePhase)){setNow(initial.started);setDialog(null);setReview(false);setFilter('all');focusOnNav.current=true;flip(true);}
  }
  useEffect(()=>{if(restoreOpen&&!data)onOpen(false)},[restoreOpen,data,onOpen]);
  function reload(){setPhaseSaveError('');const raw=loadExamValue(storageKey);stored.current=raw;const next=readVariantRun(raw);ref.current=next;setData(next);durable.current=true;setSavedDurably(true);setWarning(raw&&!next?'invalid':null);setDialog(null);setReview(false);if(!next)flip(false);}
  function goto(n:number){if(numberPanel.current)numberPanel.current.open=false;if(n===task?.taskNumber){heading.current?.focus();return;}focusOnNav.current=true;if(data?.ended!==null)setReviewNumber(n);else patch(r=>({...r,cursor:n}));}
  const answers=data?.answers??{},summary=summarizeRun(tasks,answers);
  const writtenSummary=data?.ended&&format?summarizeRun(tasks.filter(t=>t.taskNumber<=format.writtenTasks),answers):null,oralSummary=data?.ended&&format?summarizeRun(tasks.filter(t=>t.taskNumber>format.writtenTasks),answers):null;
  const result=Boolean(data?.ended),available=tasks.filter(t=>{if(!result&&format&&writing)return t.taskNumber<=format.writtenTasks;if(!result&&format&&(spoken||awaitingOral))return t.taskNumber>format.writtenTasks;if(!result||!review||filter==='all')return true;const s=scoreAnswer(t,answers[t.taskNumber]);return filter==='missed'?s.status==='incorrect'||s.status==='partial':filter==='empty'?s.status==='empty':s.pending>0||s.status==='manual';});
  const selected=result?reviewNumber:(data?.cursor??1),task=available.find(t=>t.taskNumber===selected)??available[0];
  const index=task?available.indexOf(task):-1,score=task?scoreAnswer(task,answers[task.taskNumber]):null;
  const autoMax=tasks.reduce((a,t)=>a+(t.correctAnswer?t.maxPoints:0),0),manualMax=tasks.reduce((a,t)=>a+(!t.correctAnswer?t.maxPoints:0),variant.sharedManualPoints??0);
  const timer=data?.deadline?Math.max(0,Math.ceil((data.deadline-now)/1000)):null;
  const timingControl=<div className="exam-timing-control"><label className="exam-check"><input type="checkbox" checked={timed} disabled={!variant.durationMinutes} onChange={e=>setTimed(e.target.checked)}/><span>С таймером {format?'':variant.durationMinutes?'('+variant.durationMinutes+' мин)':''}<small>{timed?'Время части продолжит идти при выходе.':'Без ограничения времени по умолчанию.'}</small></span></label>{format&&timed&&<label className="exam-field">Режим времени<select className="select" value={timing} onChange={e=>setTiming(e.target.value as 'parts'|'combined')}><option value="parts">По частям: {format.writtenMinutes} + {format.oralMinutes} мин</option><option value="combined">Общий учебный таймер · {variant.durationMinutes} мин</option></select></label>}</div>;
  return <section className="full-exam" aria-label="Полный пробный вариант">
    {phaseSaveError&&!dialog&&<p role="alert" className="card-subtle exam-alert">{phaseSaveError}</p>}
    {archiveError&&<p role="alert" className="card-subtle">История не сохранена. Новая попытка не заменит этот результат, пока запись не удастся сохранить. <button className="btn btn-secondary btn-sm" onClick={()=>data?.ended&&preserve(data)}>Повторить сохранение</button></p>}
    {warning&&<div className="card-subtle exam-alert" role="alert">{warning==='conflict'?'В другой вкладке или на другом устройстве есть более свежая запись. Чужие изменения не перезаписаны.':warning==='invalid'?'Сохранённая попытка повреждена. Начните заново только если она больше не нужна.':'Браузер не смог сохранить попытку. Пока страница открыта, ответы остаются здесь. Скопируйте важные ответы перед выходом.'}
      {warning==='conflict'&&<button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Загрузить сохранённую версию</button>}
      {warning==='unavailable'&&data&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>{const pending=ref.current;if(!pending||durable.current)return;if(write(pending)&&durable.current&&pending.ended!==null){countCompleted(pending);preserve(pending);}}}>Повторить сохранение черновика</button>}</div>}
    {!open||!data?<article className="card exam-intro"><span className="learning-kicker"><ListOrdered size={16}/> ПОЛНЫЙ ПРОБНЫЙ</span><h2 ref={intro} tabIndex={-1} className="section-title">{variant.title}</h2>
      <p className="exam-muted">Решите всю работу — ответы и разбор откроются после сдачи.</p>
      {variantPicker}
      <div className="exam-meta"><span>{tasks.length} заданий</span>{format?<><span><Clock3 size={15}/> Письменная: {format.writtenMinutes} мин</span><span>Устная: {format.oralMinutes} мин отдельно</span></>:variant.durationMinutes&&<span><Clock3 size={15}/>{variant.durationMinutes} мин</span>}<span>До {variant.maxPrimary} первичных баллов</span></div>
      {(data||warning==='invalid')?<><p>{data?.ended?'Попытка завершена.':data?'Сохранено ответов: '+summary.answered+' из '+tasks.length+(awaitingOral?'. Письменная часть закрыта; можно начать устную.':data.deadline?'. Таймер продолжает идти.':'.'):null}</p><div className="exam-actions">
        {data&&<button className="btn btn-primary" type="button" disabled={warning==='conflict'} onClick={()=>{focusOnNav.current=true;flip(true)}}>{result?'Открыть результат':'Продолжить вариант'} <ArrowRight size={16}/></button>}
        <button className="btn btn-secondary btn-sm" type="button" disabled={warning==='conflict'} onClick={()=>prompt('reset')}><RotateCcw size={14}/> Начать заново</button></div></>:
        <>{timingControl}<button className="btn btn-primary" type="button" disabled={!tasks.length||warning==='conflict'} onClick={start}><Play size={16}/> Начать полный вариант</button></>}
      {variant.notes&&<details className="exam-disclosure"><summary>Формат и условия</summary><p>{variant.notes}</p></details>}</article>:
      awaitingOral&&format?<article className="card exam-result" aria-label="Перерыв между частями"><span className="learning-kicker">ПИСЬМЕННАЯ ЧАСТЬ ЗАВЕРШЕНА</span><h2 ref={heading} tabIndex={-1} className="section-title">Теперь — устная часть</h2><p>{data.languagePhase?.writtenExpired?'Время письменной части истекло.':'Письменная часть сдана.'} Ответы закрыты для изменений и будут разобраны после полной работы.</p><div className="exam-meta"><span>{format.oralTasks} задания · {format.oralMinutes} мин</span><span>До {format.oralMax} баллов с ручной проверкой</span></div><div className="exam-actions"><button className="btn btn-primary" type="button" disabled={warning==='conflict'} onClick={()=>{const r=ref.current;if(!r)return;const t=Date.now();const next=openOralPhase(r,t,format.oralMinutes);if(next===r){setPhaseSaveError('Системное время изменилось. Проверьте часы устройства и попробуйте начать устную часть снова.');return;}if(write(next,true)){focusOnNav.current=true;setNow(t)}}}>Начать устную часть <ArrowRight size={16}/></button><button type="button" className="btn btn-secondary btn-sm" onClick={()=>prompt('leave')}>Продолжить позже</button></div><p className="exam-muted">До нажатия кнопки отдельный устный таймер не идёт.</p></article>:
      result&&!review?<article className="card exam-result"><span className="learning-kicker"><Check size={16}/> ПОПЫТКА ЗАВЕРШЕНА</span><h2 ref={heading} tabIndex={-1} className="section-title">Результат · вариант {variant.number}</h2>
        {(data.expired||data.languagePhase?.writtenExpired)&&<p role="status">{data.languagePhase?.writtenExpired?'Время письменной части истекло. ':''}{data.expired?(data.languagePhase?'Время устной части истекло. ':'Время истекло. '):''}Учтены ответы, сохранённые до окончания соответствующей части.</p>}
        <div className="exam-metrics"><div><strong>{summary.answered}/{tasks.length}</strong><span>Заданий с ответом</span></div><div><strong>{summary.points}/{autoMax}</strong><span>Баллы по ключу</span></div><div><strong>{summary.skipped}</strong><span>Без ответа</span></div></div>
        {format&&writtenSummary&&oralSummary&&<p className="exam-muted">Письменная: {writtenSummary.answered}/{format.writtenTasks} с ответом, по ключу {writtenSummary.points} б. Устная: {oralSummary.answered}/{format.oralTasks} с ответом; до {oralSummary.pending} б. ожидают ручной оценки. {data.languagePhase?'Раздельный таймер.':'Общая учебная попытка.'}</p>}
        <p>Проверено по ключам. {manualMax>0?'До '+manualMax+' баллов за задания и критерии с ручной проверкой. ':''}{variant.sharedManualPoints?'Из них '+variant.sharedManualPoints+' баллов за общие критерии всей работы. ':''}{summary.pending>0?'Часть ответов требует проверки по образцу. ':''}Это не официальный балл экзамена.</p>
        <div className="exam-actions">{tasks.some(t=>{const s=scoreAnswer(t,answers[t.taskNumber]);return !s.pending&&(s.status==='incorrect'||s.status==='partial')})&&<button type="button" className="btn btn-secondary" onClick={()=>{const t=tasks.find(t=>{const s=scoreAnswer(t,answers[t.taskNumber]);return !s.pending&&(s.status==='incorrect'||s.status==='partial')});if(t&&preserve(data)){flip(false);onInsights(skillTag(variant.exam,variant.subjectId,t).id);}}}>Исправить слабую тему</button>}<button type="button" className="btn btn-primary" onClick={()=>{focusOnNav.current=true;setReview(true);setReviewNumber(1);setFilter('all')}}>Разбор заданий <ArrowRight size={16}/></button><button type="button" className="btn btn-secondary" onClick={()=>flip(false)}>К вариантам</button><button type="button" className="btn btn-ghost btn-sm" onClick={()=>{if(preserve(data)){flip(false);onInsights()}}}>История и навыки</button></div><Passport variant={variant}/></article>:
      <><header className="exam-run-head"><div className="exam-meta"><strong>Вариант {variant.number}</strong>{format&&!result&&<span className="badge badge-accent">{writing?'Письменная часть':spoken?'Устная часть':task&&task.taskNumber>format.writtenTasks?'Устная · общий режим':'Письменная · общий режим'}</span>}<span>{result?'Разбор ответов':'Заполнено: '+summary.answered+' / '+tasks.length}</span>{!result&&timer!==null&&<span className="exam-countdown" data-urgent={timer<=300||undefined} role="timer" aria-label="Оставшееся время"><Clock3 size={15}/>{clock(timer)}</span>}</div>
        {!result&&<progress className="exam-run-progress" max={tasks.length} value={summary.answered} aria-label="Заполнено заданий"/>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={()=>result?setReview(false):prompt('leave')}>{result?'К результату':'Выйти'}</button></header>
        {result&&<label className="exam-field">Показать<select className="select" value={filter} onChange={e=>{setFilter(e.target.value as Filter);setReviewNumber(1)}}>{filters.map(([v,title])=><option key={v} value={v}>{title}</option>)}</select></label>}
        <details ref={numberPanel} className="exam-disclosure"><summary>Номера заданий · {available.length}</summary><div className="exam-number-grid">{available.map(t=><button type="button" key={t.id} title={t.topic} aria-label={'Задание '+t.taskNumber+(format&&t.taskNumber>format.writtenTasks?', устное № '+(t.taskNumber-format.writtenTasks):'')+(answers[t.taskNumber]?.trim()?', ответ записан':'')} aria-current={task?.id===t.id?'step':undefined} data-filled={!!answers[t.taskNumber]?.trim()} onClick={()=>goto(t.taskNumber)}>{t.taskNumber}{format&&t.taskNumber>format.writtenTasks?<small className="exam-number-oral">Устн. {t.taskNumber-format.writtenTasks}</small>:null}</button>)}</div></details>
        {!task?<p className="card-subtle">Заданий с таким статусом нет.</p>:<article className="card exam-task" key={task.id}>
          <div className="exam-actions"><span className="badge badge-accent">Задание {task.taskNumber} из {tasks.length}</span>{format&&task.taskNumber>format.writtenTasks&&<span className="badge">Устное № {task.taskNumber-format.writtenTasks}</span>}<span className="exam-muted">{task.correctAnswer?'Краткий ответ':'Развёрнутый ответ'} · до {task.maxPoints} б.</span></div>
          <h3 ref={heading} tabIndex={-1}>{task.topic}</h3><div className="exam-pre">{task.prompt}</div><ExamMaterials task={task} review={result}/>
          {result&&score?<div className="card-subtle exam-worked"><strong>{verdict[score.status]}{score.status==='correct'||score.status==='partial'?' · '+score.points+' б.':''}</strong>
            <p className="exam-pre"><b>Ваш ответ: </b>{answers[task.taskNumber]?.trim()||'Не записан'}</p>{task.correctAnswer&&<p className="exam-pre"><b>Ключ: </b>{task.correctAnswer}</p>}
            <h4>{task.correctAnswer?'Разбор':'Образец и критерии самопроверки'}</h4><p className="exam-pre">{task.solutionText}</p>{task.manualReason&&<p>{task.manualReason}</p>}{!task.correctAnswer&&answers[task.taskNumber]?.trim()&&<RequestReview accountId={/^account:[1-9]\d*$/.test(scope)?Number(scope.slice(8)):null} title={variant.title+' · № '+task.taskNumber} workKey={variant.id+':'+data.started+':'+task.taskNumber} answer={answers[task.taskNumber]} prompt={task.prompt} rubric={[task.manualReason||'Проверить полноту и обоснование ответа.',task.solutionText]}/>}<Passport variant={variant} number={task.taskNumber}/>{score.pending>0&&task.correctAnswer&&<small>Проверка по точному ключу не исключает частичного балла при ручной оценке.</small>}</div>:
            <ExamResponse task={task} input={answers[task.taskNumber]??''} setInput={s=>patch(r=>({...r,answers:{...r.answers,[task.taskNumber]:s}}))} disabled={warning==='conflict'}/>}
          <div className="exam-pager"><button type="button" className="btn btn-secondary btn-sm" disabled={index<=0} onClick={()=>goto(available[index-1].taskNumber)}><ArrowLeft size={15}/> Назад</button>
            {index<available.length-1?<button type="button" className="btn btn-primary btn-sm" onClick={()=>goto(available[index+1].taskNumber)}>Следующее <ArrowRight size={15}/></button>:<button type="button" className="btn btn-primary btn-sm" onClick={()=>result?setReview(false):prompt('finish')}>{result?'К результату':writing?'Сдать письменную часть':'Сдать вариант'} <Flag size={14}/></button>}</div>
        </article>}{!result&&index<available.length-1&&<button type="button" className="btn btn-ghost btn-sm exam-early" onClick={()=>prompt('finish')}><Flag size={14}/> {writing?'Завершить письменную досрочно':'Завершить досрочно'}</button>}</>}
    {dialog&&createPortal(<div className="exam-prompt-backdrop" onClick={e=>{if(e.target===e.currentTarget)dismiss()}}><div ref={dialogPanel} className="card exam-confirm" role="alertdialog" aria-modal="true" aria-labelledby="exam-confirm-title">
      <h3 id="exam-confirm-title">{dialog==='finish'?(writing?'Сдать письменную часть?':'Сдать вариант?'):dialog==='leave'?'Выйти из варианта?':'Начать новую попытку?'}</h3>
      <p>{dialog==='finish'?(writing?'После сдачи письменные ответы изменять нельзя. Устная часть начнётся отдельным таймером по вашей команде.':'Заполнено '+summary.answered+' из '+tasks.length+'. После сдачи ответы изменить нельзя.'): dialog==='leave'?(savedDurably?'Ответы сохранены на этом устройстве. ':'Ответы не сохранены. Скопируйте их перед выходом. ')+(data?.deadline?'Время продолжит идти.':'Можно вернуться позже.'):(data?.ended?'Завершённая работа останется в истории вместе со сданными ответами.':'Незавершённый черновик этого варианта будет заменён. Остальные варианты сохранятся.')}</p>
      {phaseSaveError&&<p role="alert">{phaseSaveError}</p>}
      {dialog==='reset'&&timingControl}
      <div className="exam-actions"><button className="btn btn-secondary" type="button" onClick={dismiss}>Отмена</button><button type="button" className="btn btn-primary" onClick={()=>{if(dialog==='finish')finish();else if(dialog==='reset')start();else{setDialog(null);flip(false)}}}>{dialog==='finish'?(writing?'Закрыть письменную часть':'Сдать работу'):dialog==='reset'?'Начать заново':'Выйти'}</button></div></div></div>,document.body)}
  </section>;
}
