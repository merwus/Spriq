import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Clock3,Flag,ListOrdered,Play,RotateCcw} from 'lucide-react';
import type {VariantSummary} from '../../data/examCatalog';
import {ExamMaterials,ExamResponse,type ExamTask} from './ExamMaterials';
import {loadExamValue,newRun,readRun,saveRun,scoreAnswer,summarizeRun,type ExamRun} from './examAttempt';
import './fullExam.css';
type Summary=VariantSummary&{durationMinutes?:number;notes?:string;sharedManualPoints?:number};
const clock=(s:number)=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
const verdict={correct:'Верно',incorrect:'Не совпало с ключом',manual:'Нужна проверка',empty:'Без ответа',partial:'Частично верно'};
type Filter='all'|'missed'|'manual'|'empty';
const filters:[Filter,string][]=[['all','Все задания'],['missed','Ошибки'],['manual','Нужна проверка'],['empty','Без ответа']];
export function FullExamWorkspace({variant,tasks,storageKey,onAnswer,onOpen,restoreOpen=false}:{variant:Summary;tasks:ExamTask[];storageKey:string;onAnswer:(correct:boolean)=>void;onOpen:(open:boolean)=>void;restoreOpen?:boolean}){
  const [initial]=useState(()=>loadExamValue(storageKey)),stored=useRef(initial);
  const [data,setData]=useState(()=>readRun(initial)),ref=useRef(data);
  const [open,setOpen]=useState(restoreOpen&&data!==null),[timed,setTimed]=useState(false);
  const [warning,setWarning]=useState<null|'conflict'|'unavailable'|'invalid'>(initial&&!data?'invalid':null),[savedDurably,setSavedDurably]=useState(true);
  const [dialog,setDialog]=useState<null|'finish'|'leave'|'reset'>(null),[now,setNow]=useState(Date.now);
  const [filter,setFilter]=useState<Filter>('all'),[review,setReview]=useState(false),[reviewNumber,setReviewNumber]=useState(1);
  const durable=useRef(true),focusOnNav=useRef(false),heading=useRef<HTMLHeadingElement>(null),confirmFocus=useRef<HTMLButtonElement>(null),originFocus=useRef<HTMLElement|null>(null);
  function prompt(k:'finish'|'leave'|'reset'){originFocus.current=document.activeElement as HTMLElement;setDialog(k);}
  function dismiss(){setDialog(null);requestAnimationFrame(()=>originFocus.current?.isConnected&&originFocus.current.focus());}
  useEffect(()=>{if(dialog)confirmFocus.current?.focus()},[dialog]);
  function flip(b:boolean){setOpen(b);onOpen(b);}
  function write(run:ExamRun){
    let r:ReturnType<typeof saveRun>;try{r=saveRun(localStorage,storageKey,stored.current,run)}catch{r={state:'unavailable',raw:stored.current}};setWarning(r.state==='saved'?null:r.state);durable.current=r.state==='saved';setSavedDurably(durable.current);
    if(r.state==='conflict')return false;
    stored.current=r.raw;ref.current=run;setData(run);return true;
  }
  function finish(expired=false){
    const r=ref.current;if(!r||r.ended!==null)return;
    const updated={...r,ended:Math.max(r.started,expired&&r.deadline?r.deadline:Date.now()),expired,revision:r.revision+1};
    if(!write(updated)){setDialog(null);return;}
    if(durable.current)for(const task of tasks){const input=r.answers[task.taskNumber];if(task.correctAnswer&&input?.trim()){const s=scoreAnswer(task,input);if(!s.pending&&s.status!=='partial')onAnswer(s.status==='correct');}}
    setDialog(null);setReview(false);setFilter('all');focusOnNav.current=true;
  }
  // Persist the absolute deadline; hidden-tab throttling and restarts cannot extend it.
  const finishRef=useRef(finish);useEffect(()=>{finishRef.current=finish});
  const deadline=data?.deadline, ended=data?.ended;
  useEffect(()=>{
    if(!deadline||ended!==null||warning==='conflict')return;
    const tick=()=>{const t=Date.now();setNow(t);if(t>=deadline)finishRef.current(true)};
    tick();const id=window.setInterval(tick,1000);document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick)};
  },[deadline,ended,warning]);
  useEffect(()=>{const cross=(e:StorageEvent)=>{if((e.key===storageKey||e.key===null)&&loadExamValue(storageKey)!==stored.current)setWarning('conflict')};window.addEventListener('storage',cross);return()=>window.removeEventListener('storage',cross)},[storageKey]);
  useEffect(()=>{if(focusOnNav.current){focusOnNav.current=false;heading.current?.focus()}},[data?.cursor,data?.ended,open,review,reviewNumber]);
  function patch(f:(r:ExamRun)=>ExamRun){const r=ref.current;if(!r||r.ended!==null||warning==='conflict')return;if(r.deadline&&Date.now()>=r.deadline){finish(true);return;}write({...f(r),revision:r.revision+1});}
  function start(){
    const initial=newRun(Date.now(),timed&&variant.durationMinutes?variant.durationMinutes:null);
    if(write(initial)){setNow(initial.started);setDialog(null);setReview(false);setFilter('all');focusOnNav.current=true;flip(true);}
  }
  useEffect(()=>{if(restoreOpen&&!data)onOpen(false)},[restoreOpen,data,onOpen]);
  function reload(){const raw=loadExamValue(storageKey);stored.current=raw;const next=readRun(raw);ref.current=next;setData(next);durable.current=true;setSavedDurably(true);setWarning(raw&&!next?'invalid':null);setDialog(null);setReview(false);if(!next)flip(false);}
  function goto(n:number){focusOnNav.current=true;if(data?.ended!==null)setReviewNumber(n);else patch(r=>({...r,cursor:n}));}
  const answers=data?.answers??{},summary=summarizeRun(tasks,answers);
  const result=Boolean(data?.ended),available=tasks.filter(t=>{if(!result||!review||filter==='all')return true;const s=scoreAnswer(t,answers[t.taskNumber]);return filter==='missed'?s.status==='incorrect'||s.status==='partial':filter==='empty'?s.status==='empty':s.pending>0||s.status==='manual';});
  const selected=result?reviewNumber:(data?.cursor??1),task=available.find(t=>t.taskNumber===selected)??available[0];
  const index=task?available.indexOf(task):-1,score=task?scoreAnswer(task,answers[task.taskNumber]):null;
  const autoMax=tasks.reduce((a,t)=>a+(t.correctAnswer?t.maxPoints:0),0),manualMax=tasks.reduce((a,t)=>a+(!t.correctAnswer?t.maxPoints:0),variant.sharedManualPoints??0);
  const timer=data?.deadline?Math.max(0,Math.ceil((data.deadline-now)/1000)):null;
  return <section className="full-exam" aria-label="Полный пробный вариант">
    {warning&&<div className="card-subtle exam-alert" role="alert">{warning==='conflict'?'В другой вкладке есть более свежая запись. Чужие изменения не перезаписаны.':warning==='invalid'?'Сохранённая попытка повреждена. Начните заново только если она больше не нужна.':'Браузер не смог сохранить попытку. Пока страница открыта, ответы остаются здесь. Скопируйте важные ответы перед выходом.'}
      {warning==='conflict'&&<button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Загрузить сохранённую версию</button>}</div>}
    {!open||!data?<article className="card exam-intro"><span className="learning-kicker"><ListOrdered size={16}/> ПОЛНЫЙ ПРОБНЫЙ</span><h2 className="section-title">{variant.title}</h2>
      <p className="exam-muted">Весь вариант от первого до последнего задания. Ответы и разбор откроются после сдачи.</p>
      <div className="exam-meta"><span>{tasks.length} заданий</span>{variant.durationMinutes&&<span><Clock3 size={15}/>{variant.durationMinutes} мин</span>}<span>До {variant.maxPrimary} первичных баллов</span></div>
      {(data||warning==='invalid')?<><p>{data?.ended?'Попытка завершена.':data?'Сохранено ответов: '+summary.answered+' из '+tasks.length+(data.deadline?'. Таймер продолжает идти.':'.'):null}</p><div className="exam-actions">
        {data&&<button className="btn btn-primary" type="button" disabled={warning==='conflict'} onClick={()=>{focusOnNav.current=true;flip(true)}}>{result?'Открыть результат':'Продолжить вариант'} <ArrowRight size={16}/></button>}
        <button className="btn btn-secondary btn-sm" type="button" disabled={warning==='conflict'} onClick={()=>prompt('reset')}><RotateCcw size={14}/> Начать заново</button></div></>:
        <><label className="exam-check"><input type="checkbox" checked={timed} disabled={!variant.durationMinutes} onChange={e=>setTimed(e.target.checked)}/> С таймером {variant.durationMinutes?'('+variant.durationMinutes+' мин)':''}</label><button className="btn btn-primary" type="button" disabled={!tasks.length||warning==='conflict'} onClick={start}><Play size={16}/> Начать полный вариант</button></>}
      {variant.notes&&<details className="exam-disclosure"><summary>Формат и условия</summary><p>{variant.notes}</p></details>}</article>:
      result&&!review?<article className="card exam-result"><span className="learning-kicker"><Check size={16}/> ПОПЫТКА ЗАВЕРШЕНА</span><h2 ref={heading} tabIndex={-1} className="section-title">Результат · вариант {variant.number}</h2>
        {data.expired&&<p role="status">Время истекло. Учтены ответы, сохранённые до окончания.</p>}
        <div className="exam-metrics"><div><strong>{summary.answered}/{tasks.length}</strong><span>Заданий с ответом</span></div><div><strong>{summary.points}/{autoMax}</strong><span>Баллы по ключу</span></div><div><strong>{summary.skipped}</strong><span>Без ответа</span></div></div>
        <p>Проверено по ключам. {manualMax>0?'До '+manualMax+' баллов за задания и критерии с ручной проверкой. ':''}{variant.sharedManualPoints?'Из них '+variant.sharedManualPoints+' баллов за общие критерии всей работы. ':''}{summary.pending>0?'Часть ответов требует проверки по образцу. ':''}Это не официальный балл экзамена.</p>
        <div className="exam-actions"><button type="button" className="btn btn-primary" onClick={()=>{focusOnNav.current=true;setReview(true);setReviewNumber(1);setFilter('all')}}>Разбор заданий <ArrowRight size={16}/></button><button type="button" className="btn btn-secondary" onClick={()=>flip(false)}>К вариантам</button></div></article>:
      <><header className="exam-run-head"><div className="exam-meta"><strong>Вариант {variant.number}</strong><span>{result?'Разбор ответов':'Заполнено: '+summary.answered+' / '+tasks.length}</span>{!result&&timer!==null&&<span role="timer" aria-label="Оставшееся время"><Clock3 size={15}/>{clock(timer)}</span>}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={()=>result?setReview(false):prompt('leave')}>{result?'К результату':'Выйти'}</button></header>
        {result&&<label className="exam-field">Показать<select className="select" value={filter} onChange={e=>{setFilter(e.target.value as Filter);setReviewNumber(1)}}>{filters.map(([v,title])=><option key={v} value={v}>{title}</option>)}</select></label>}
        <details className="exam-disclosure"><summary>Номера заданий · {available.length}</summary><div className="exam-number-grid">{available.map(t=><button type="button" key={t.id} title={t.topic} aria-label={'Задание '+t.taskNumber+(answers[t.taskNumber]?.trim()?', ответ записан':'')} aria-current={task?.id===t.id?'step':undefined} data-filled={!!answers[t.taskNumber]?.trim()} onClick={()=>goto(t.taskNumber)}>{t.taskNumber}</button>)}</div></details>
        {!task?<p className="card-subtle">Заданий с таким статусом нет.</p>:<article className="card exam-task" key={task.id}>
          <div className="exam-actions"><span className="badge badge-accent">Задание {task.taskNumber} из {tasks.length}</span><span className="exam-muted">{task.correctAnswer?'Краткий ответ':'Развёрнутый ответ'} · до {task.maxPoints} б.</span></div>
          <h3 ref={heading} tabIndex={-1}>{task.topic}</h3><div className="exam-pre">{task.prompt}</div><ExamMaterials task={task} review={result}/>
          {result&&score?<div className="card-subtle exam-worked"><strong>{verdict[score.status]}{score.status==='correct'||score.status==='partial'?' · '+score.points+' б.':''}</strong>
            <p className="exam-pre"><b>Ваш ответ: </b>{answers[task.taskNumber]?.trim()||'Не записан'}</p>{task.correctAnswer&&<p className="exam-pre"><b>Ключ: </b>{task.correctAnswer}</p>}
            <h4>{task.correctAnswer?'Разбор':'Образец и критерии самопроверки'}</h4><p className="exam-pre">{task.solutionText}</p>{task.manualReason&&<p>{task.manualReason}</p>}{score.pending>0&&task.correctAnswer&&<small>Проверка по точному ключу не исключает частичного балла при ручной оценке.</small>}</div>:
            <ExamResponse task={task} input={answers[task.taskNumber]??''} setInput={s=>patch(r=>({...r,answers:{...r.answers,[task.taskNumber]:s}}))} disabled={warning==='conflict'}/>}
          <div className="exam-pager"><button type="button" className="btn btn-secondary btn-sm" disabled={index<=0} onClick={()=>goto(available[index-1].taskNumber)}><ArrowLeft size={15}/> Назад</button>
            {index<available.length-1?<button type="button" className="btn btn-primary btn-sm" onClick={()=>goto(available[index+1].taskNumber)}>Следующее <ArrowRight size={15}/></button>:<button type="button" className="btn btn-primary btn-sm" onClick={()=>result?setReview(false):prompt('finish')}>{result?'К результату':'Сдать вариант'} <Flag size={14}/></button>}</div>
        </article>}{!result&&index<available.length-1&&<button type="button" className="btn btn-ghost btn-sm exam-early" onClick={()=>prompt('finish')}><Flag size={14}/> Завершить досрочно</button>}</>}
    {dialog&&<div className="exam-prompt-backdrop" onClick={e=>{if(e.target===e.currentTarget)dismiss()}}><div className="card exam-confirm" role="alertdialog" aria-modal="true" aria-labelledby="exam-confirm-title" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();dismiss()}else if(e.key==='Tab'){const b=e.currentTarget.querySelectorAll('button');const first=b[0],last=b[b.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}}}>
      <h3 id="exam-confirm-title">{dialog==='finish'?'Сдать вариант?':dialog==='leave'?'Выйти из варианта?':'Начать новую попытку?'}</h3>
      <p>{dialog==='finish'?'Заполнено '+summary.answered+' из '+tasks.length+'. После сдачи ответы изменить нельзя.':dialog==='leave'?(savedDurably?'Ответы сохранены на этом устройстве. ':'Ответы не сохранены. Скопируйте их перед выходом. ')+(data?.deadline?'Время продолжит идти.':'Можно вернуться позже.'):'Текущая попытка этого варианта будет заменена. Остальные варианты и общая статистика сохранятся.'}</p>
      {dialog==='reset'&&<label className="exam-check"><input type="checkbox" checked={timed} disabled={!variant.durationMinutes} onChange={e=>setTimed(e.target.checked)}/> С таймером ({variant.durationMinutes||'—'} мин)</label>}
      <div className="exam-actions"><button ref={confirmFocus} className="btn btn-secondary" type="button" onClick={dismiss}>Отмена</button><button type="button" className="btn btn-primary" onClick={()=>{if(dialog==='finish')finish();else if(dialog==='reset')start();else{setDialog(null);flip(false)}}}>{dialog==='finish'?'Сдать работу':dialog==='reset'?'Начать заново':'Выйти'}</button></div></div></div>}
  </section>;
}
