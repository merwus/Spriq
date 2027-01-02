import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, Clock3, ListChecks, Loader2, Play, X, XCircle } from 'lucide-react';
import type { SandboxRunResult } from '../../services/codeSandbox';
import type { InterviewTrack } from '../../data/interviewCatalog';
import { assessAnswer, assessCode, clearInterviewDraft, makeInterviewDraft, readInterviewDraft, readyToSubmit,
  saveInterviewDraft, summarizeInterview, type InterviewAnswer, type InterviewDraft, type InterviewMode, type InterviewSessionSummary } from '../../services/interviewSession';
import { InterviewDebrief } from './InterviewDebrief';
import { initialInterviewWorkspace,interviewWorkspaceSampleRunnable } from '../../services/interviewWorkspace';
import { Explanation, InterviewResponse, TYPE_LABELS } from './InterviewResponse';
import './InterviewSessionRunner.css';

interface InterviewSessionRunnerProps {
  track: InterviewTrack; onExit:()=>void;
  onFinish:(scorePct:number|null,trackTitle:string,summary?:InterviewSessionSummary)=>void;
  mode?:InterviewMode; learnerScope?:string; sessionId?:string; timeLimitMinutes?:number;
}
const fmt=(ms:number)=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
export function InterviewSessionRunner(props:InterviewSessionRunnerProps) {
  // A new account or attempt never inherits React state from the previous one.
  return <Session key={JSON.stringify([props.learnerScope,props.sessionId,props.track.id,props.mode])} {...props}/>;
}
function Session({track,onExit,onFinish,mode='practice',learnerScope='guest',sessionId,timeLimitMinutes}:InterviewSessionRunnerProps) {
  const [activeTrack,setActiveTrack]=useState(track);
  const [retrying,setRetrying]=useState(false);
  const [draft,setDraft]=useState<InterviewDraft>(()=>(sessionId&&readInterviewDraft(learnerScope,sessionId,track,mode))||makeInterviewDraft(track,mode,timeLimitMinutes));
  const [now,setNow]=useState(Date.now);
  const [overview,setOverview]=useState(false);
  const [report,setReport]=useState<InterviewSessionSummary|null>(null);
  const [running,setRunning]=useState(false);
  const [sampleRunning,setSampleRunning]=useState(false);
  const [sample,setSample]=useState<Pick<SandboxRunResult,'engine'|'stdout'|'stderr'|'ok'|'verification'>|null>(null);
  const [storageError,setStorageError]=useState(false);
  const live=useRef(draft), finished=useRef(false), maySave=useRef(Boolean(sessionId));
  const controller=useRef<AbortController|null>(null);
  const heading=useRef<HTMLHeadingElement>(null), feedbackHeading=useRef<HTMLHeadingElement>(null);
  const finishCallback=useRef(onFinish);
  useLayoutEffect(()=>{live.current=draft;finishCallback.current=onFinish;},[draft,onFinish]);
  const change=useCallback((f:(prev:InterviewDraft)=>InterviewDraft)=>{
    const next=f(live.current); live.current=next; setDraft(next);
  },[]);
  const flush=useCallback(()=>{
    if(!sessionId||!maySave.current||finished.current) return true;
    return saveInterviewDraft(learnerScope,sessionId,live.current);
  },[learnerScope,sessionId]);
  useEffect(()=>{
    const id=setTimeout(()=>setStorageError(!flush()),240);
    return ()=>clearTimeout(id);
  },[draft,flush]);
  useEffect(()=>{
    function persist(){ flush(); }
    const hide=()=>{if(document.visibilityState==='hidden')persist();};
    window.addEventListener('pagehide',persist);document.addEventListener('visibilitychange',hide);
    return ()=>{window.removeEventListener('pagehide',persist);document.removeEventListener('visibilitychange',hide);controller.current?.abort();controller.current=null;persist();};
  },[flush]);
  const stop=useCallback(()=>{controller.current?.abort();controller.current=null;setRunning(false);setSampleRunning(false);setSample(null);},[]);
  const finish=useCallback(()=>{
    if(finished.current)return; finished.current=true;stop();setOverview(false);
    const r=summarizeInterview(activeTrack,live.current,sessionId??'local');
    setReport(r);
    if(!retrying){
      if(sessionId)clearInterviewDraft(learnerScope,sessionId);
      finishCallback.current(r.scorePct,r.trackTitle,r);
    }
  },[activeTrack,learnerScope,retrying,sessionId,stop]);
  useEffect(()=>{
    if(report || live.current.deadline===null)return;
    const tick=()=>{const t=Date.now();setNow(t);const d=live.current;if(d.deadline!==null&&t>=d.deadline)finish();};
    tick();
    const id=window.setInterval(tick,1000);document.addEventListener('visibilitychange',tick);
    return ()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick);};
  },[finish,report]);
  useEffect(()=>{
    if(report){document.getElementById('iv-report-heading')?.focus();return;}
    heading.current?.focus();
  },[draft.index,overview,report,retrying]);
  const q=activeTrack.questions[draft.index], a=q?(draft.answers[q.id]??{}):{};
  const update=(patch:Partial<InterviewAnswer>)=>{
    if(finished.current||!q)return;
    change(d=>({...d,answers:{...d.answers,[q.id]:{...d.answers[q.id],...patch}}}));
  };
  const practice=draft.mode==='practice', submitted=Boolean(a.verdict && a.verdict!=='unavailable');
  const sent=activeTrack.questions.filter(qq=>{const v=draft.answers[qq.id]?.verdict;return v&&v!=='unavailable';}).length;
  const sampleReady=q?.type==='code'&&(q.workspace?interviewWorkspaceSampleRunnable(q,a.workspace??initialInterviewWorkspace(q)):readyToSubmit(q,a));
  const boundExpired=()=>live.current.deadline!==null&&Date.now()>=live.current.deadline!;
  function go(i:number){stop();setOverview(false);change(d=>({...d,index:i}));}
  function next(){if(draft.index<activeTrack.questions.length-1)go(draft.index+1);else if(sent===activeTrack.questions.length)finish();else {stop();setOverview(true);}}
  function leave(){stop();if(!flush()&&!window.confirm('Не удалось сохранить черновик на устройстве. Выйти без сохранения?'))return;onExit();}
  async function runSample(){
    if(!q||q.type!=='code'||finished.current||controller.current||submitted||!sampleReady)return;
    if(boundExpired()){finish();return;}
    const ws=q.workspace?(a.workspace??initialInterviewWorkspace(q)):undefined;
    const entryCode=ws?.files.find(f=>f.path===q.workspace?.entryPath)?.code??a.text??q.starterCode;
    const c=new AbortController();controller.current=c;setSample(null);setSampleRunning(true);
    let output:Pick<SandboxRunResult,'engine'|'stdout'|'stderr'|'ok'|'verification'>;
    try {
      const {runSandboxCode}=await import('../../services/codeSandbox');
      if(c.signal.aborted)return;
      // Execute only the candidate's files. No reference answer, expected output,
      // alternate SQL fixtures or hidden test harness in the scratch run.
      const res=await runSandboxCode(q.lang,entryCode,undefined,{files:ws?.files,entryPath:q.workspace?.entryPath,signal:c.signal});
      output={engine:res.engine,stdout:res.stdout,stderr:res.stderr,ok:res.ok,verification:res.verification};
    } catch {output={engine:'Среда выполнения',stdout:'',stderr:'Не удалось запустить среду.',ok:false,verification:'unavailable'};}
    finally {if(controller.current===c){controller.current=null;setSampleRunning(false);}}
    if(c.signal.aborted||finished.current)return;
    if(boundExpired()){finish();return;}
    setSample(output);
  }
  async function submit(){
    if(!q||finished.current||controller.current||submitted||!readyToSubmit(q,a))return;
    if(boundExpired()){finish();return;}
    if(q.type!=='code'){
      const verdict=assessAnswer(q,a); if(verdict){
        const manual=q.type==='open'?q.manualCode:undefined;
        update({verdict,...(manual?.workspace?{workspace:a.workspace??initialInterviewWorkspace(manual)}:manual?{text:a.text??manual.starterCode}:{})});
        requestAnimationFrame(()=>feedbackHeading.current?.focus());}return;
    }
    const ws=q.workspace?(a.workspace??initialInterviewWorkspace(q)):undefined;
    const entryCode=ws?.files.find(f=>f.path===q.workspace?.entryPath)?.code??a.text??q.starterCode;
    const c=new AbortController();controller.current=c;setSample(null);setRunning(true);
    let assessment:Pick<InterviewAnswer,'verdict'|'evidence'>;
    try {
      const {runSandboxCode}=await import('../../services/codeSandbox');
      if(c.signal.aborted)return;
      const res=await runSandboxCode(q.lang,entryCode,q.expectedOutput,{testCode:q.testCode,sqlSolution:q.sqlSolution,sqlCases:q.sqlCases,files:ws?.files,entryPath:q.workspace?.entryPath,signal:c.signal});
      assessment=assessCode(res);
    } catch { assessment={verdict:'unavailable',evidence:'Среда проверки не ответила. Код сохранён; можно повторить запуск.'}; }
    finally {if(controller.current===c){controller.current=null;setRunning(false);}}
    if(c.signal.aborted||finished.current)return;
    if(boundExpired()){finish();return;}
    update({...assessment,...(ws?{workspace:ws}:{})});requestAnimationFrame(()=>feedbackHeading.current?.focus());
  }
  function retry(ids:string[]){
    const nextTrack={...track,questions:track.questions.filter(qq=>ids.includes(qq.id))};
    const d=makeInterviewDraft(nextTrack,'practice');
    maySave.current=false;finished.current=false;live.current=d;
    setRetrying(true);setActiveTrack(nextTrack);setDraft(d);setReport(null);setOverview(false);setNow(Date.now());
  }
  function rubric(id:string,list:number[]){
    change(d=>({...d,answers:{...d.answers,[id]:{...d.answers[id],rubric:list}}}));
  }
  if(report)return <InterviewDebrief track={activeTrack} draft={draft} report={report} onExit={onExit} retry={retry} updateRubric={rubric}/>;
  if(!q)return <section className="card iv-sheet"><h2>В этой тренировке пока нет вопросов</h2><button className="btn btn-primary" onClick={leave}>К выбору тренировки</button></section>;
  if(overview)return <section className="tools-interview-session iv-runner"><article className="card iv-sheet"><span className="iv-kicker">{activeTrack.title}</span><h2 ref={heading} tabIndex={-1}>Обзор попытки</h2>
    {draft.deadline!==null&&<span className="iv-clock mono" role="timer"><Clock3 size={15}/>Осталось {fmt(draft.deadline-now)}</span>}
    <p>Отправлено: {sent} из {activeTrack.questions.length}. Можно вернуться к любому вопросу. Неотправленные ответы не считаются ошибками.</p>
    <div className="iv-index">{activeTrack.questions.map((qq,i)=><button type="button" className="btn btn-secondary" key={qq.id} onClick={()=>go(i)}><b>{i+1}.</b><span>{qq.competency}</span><small>{draft.answers[qq.id]?.verdict==='unavailable'?'Без проверки':draft.answers[qq.id]?.verdict?'Отправлено':'Не отправлено'}</small></button>)}</div>
    <div className="iv-actions"><button type="button" className="btn btn-primary" onClick={finish}>Завершить и открыть разбор</button><button type="button" className="btn btn-ghost" onClick={()=>go(draft.index)}>Вернуться к вопросу</button></div>
    </article></section>;
  return <section className="tools-interview-session iv-runner" aria-label="Сессия собеседования">
    <div className="tools-question-progress iv-toolbar"><button type="button" className="btn btn-ghost btn-sm" aria-label="Выйти" title="Выйти из тренировки" onClick={leave}><X size={18}/></button>
      <div className="iv-progress-meta"><span>{retrying?'Повторение без новой оценки':practice?'Практика':'Репетиция'}</span><small>Вопрос {draft.index+1} из {activeTrack.questions.length}</small></div>
      <div className="progress-track tools-progress" role="progressbar" aria-valuenow={sent} aria-valuemax={activeTrack.questions.length} aria-valuemin={0} aria-label={'Отправлено ответов: '+sent+' из '+activeTrack.questions.length}><div className="tools-progress-fill" style={{transform:'scaleX('+sent/activeTrack.questions.length+')'}}/></div>
      {draft.deadline!==null&&<span className="iv-clock mono" role="timer" aria-label="Оставшееся время"><Clock3 size={15}/>{fmt(draft.deadline-now)}</span>}
      <button type="button" className="btn btn-ghost btn-sm" aria-label="Обзор вопросов" title="Обзор вопросов" onClick={()=>{stop();setOverview(true);}}><ListChecks size={18}/></button></div>
    {storageError&&<p role="alert" className="iv-notice">Не удалось сохранить черновик на устройстве. Не закрывайте страницу, пока не закончите.</p>}
    <article key={q.id} className="card tools-interview-question iv-sheet"><div className="iv-tags"><span className="badge badge-accent">{q.competency}</span><span>{q.type==='code'&&q.workspace?'Мини-проект · IDE':q.type==='open'&&q.manualCode?'Код · самопроверка':TYPE_LABELS[q.type]} · {q.level}</span></div>
      <h2 tabIndex={-1} ref={heading}>{q.prompt}</h2>
      <InterviewResponse key={q.id} q={q} a={a} update={patch=>{if(!submitted&&!running){if(sampleRunning||sample)stop();update({...patch,verdict:undefined,evidence:undefined});}}} locked={submitted||running} practice={practice} onRun={()=>void (q.type==='code'?runSample():submit())}/>
      {q.type==='code'&&sample&&<section className="iv-sample" aria-label="Консоль пробного запуска"><div className="iv-sample-head"><strong>Консоль · без оценки</strong><small>{sample.verification==='unavailable'?'Среда недоступна':sample.ok?'Выполнение завершено':'Ошибка выполнения'}</small></div><small>{sample.engine}</small><pre>{sample.stdout||'(нет вывода)'}</pre>{sample.stderr&&<pre aria-label="Сообщения выполнения">{sample.stderr}</pre>}<small>Пробный запуск не отправляет ответ и не использует скрытые тесты.</small></section>}
    </article>
    {a.verdict&&<section className="card tools-feedback iv-sheet" data-feedback={a.verdict==='unavailable'?'pending':!practice?'saved':a.verdict}>
      <h3 ref={feedbackHeading} tabIndex={-1}>{a.verdict==='unavailable'?<><Clock3 size={18}/>Проверка недоступна</>:!practice?<><CheckCircle2 size={18}/>Ответ отправлен</>:a.verdict==='correct'?<><CheckCircle2 className="tools-feedback-icon" size={18}/>Верно</>:a.verdict==='incorrect'?<><XCircle className="tools-feedback-icon" size={18}/>Нужно доработать</>:<>Самопроверка ответа</>}</h3>
      {a.verdict==='unavailable'?<p>Среда не смогла проверить код. Сохраните его для разбора или запустите ещё раз. Это не ошибка в зачёте.</p>:practice?<Explanation q={q} a={a} updateRubric={list=>rubric(q.id,list)}/>:<p>Объяснение и критерии появятся после завершения интервью.</p>}
    </section>}
    <div className="iv-actions iv-session-actions" aria-label="Действия с ответом" aria-busy={running||sampleRunning}>
      {draft.index>0&&<button type="button" className="btn btn-ghost" onClick={()=>go(draft.index-1)}><ArrowLeft size={15}/>Назад</button>}
      {(running||sampleRunning)&&<button type="button" className="btn btn-secondary" onClick={stop}>Отменить запуск</button>}
      {q.type==='code'&&!submitted&&!running&&!sampleRunning&&<button type="button" className="btn btn-secondary" disabled={!sampleReady} onClick={()=>void runSample()}><Play size={15}/>Пробный запуск</button>}
      {sampleRunning&&<span role="status" className="iv-muted"><Loader2 size={15} className="spin"/> Выполняется код…</span>}
      {!submitted&&!running&&<button type="button" className="btn btn-ghost" onClick={next}>{draft.index===activeTrack.questions.length-1?'К обзору вопросов':'Пропустить'}</button>}
      {submitted&&!practice&&<button type="button" className="btn btn-secondary" onClick={()=>update({verdict:undefined,evidence:undefined})}>Изменить ответ</button>}
      {submitted?<button type="button" className="btn btn-primary iv-submit" onClick={next}>{draft.index===activeTrack.questions.length-1?'К результатам':'Следующий вопрос'}<ChevronRight size={15}/></button>:
        <button type="button" className="btn btn-primary iv-submit" disabled={running||sampleRunning||!readyToSubmit(q,a)} onClick={()=>void submit()}>
          {running?<Loader2 size={15} className="spin"/>:<Play size={15}/>}
          {running?'Идёт проверка…':q.type==='code'?(a.verdict==='unavailable'?'Повторить запуск':'Запустить и отправить'):!practice?'Отправить ответ':q.type==='open'?'Сверить с критериями':'Проверить'}</button>}
    </div>
  </section>;
}
