import {useCallback,useEffect,useRef,useState} from 'react';
import {learningFeedback as api,type SignalAnalysis,type SignalKind} from '../../services/learningFeedback';
import './teacher.css';

// Read consent once per course. Never send solutions, time stamps, or text typed by learners.
export function useCourseSignals(cid:string|undefined,revision:number|undefined,step:string|undefined,account?:number,completed=false){
  const [consent,setConsent]=useState<{key:string;enabled:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const key=account&&cid?account+':'+cid:'',seq=useRef(Promise.resolve()),generation=useRef(0),practised=useRef(new Set<string>());
  const path='/courses/'+encodeURIComponent(cid||'');
  useEffect(()=>{const run=++generation.current;setConsent(null);setBusy(false);setError('');if(!key)return;
    void api<{enabled:boolean}>(path+'/consent','GET',undefined,account).then(r=>{if(generation.current===run)setConsent({key,enabled:r.enabled});}).catch(()=>{if(generation.current===run)setError('Не удалось получить настройки обмена. События не отправляются.');});
    return()=>{++generation.current;};
  },[key,path,account]);
  const enabled=!!key&&consent?.key===key&&consent.enabled;
  const record=useCallback((event:SignalKind)=>{if(!revision||!step||!account)return;
    const slot=JSON.stringify([key,revision,step]);
    const kind=event==='pass'&&(completed||practised.current.has(slot))?'attempt':event;
    if(event!=='reached')practised.current.add(slot); // only in this page's memory, never transmitted before consent
    if(!enabled)return;
    const run=generation.current;
    seq.current=seq.current.then(async()=>{if(run===generation.current)await api(path+'/signals','POST',{revision,stepId:step,kind},account);}).catch(()=>{if(generation.current===run)setError('Не все учебные события доставлены. Прохождение курса продолжается.');});
  },[enabled,revision,step,account,path,key,completed]);
  useEffect(()=>{record('reached');},[record]);
  async function toggle(want:boolean){const run=generation.current;if(!key||busy)return;setBusy(true);setError('');
    try{const r=await api<{enabled:boolean}>(path+'/consent','PUT',{enabled:want},account);if(run===generation.current)setConsent({key,enabled:r.enabled});}
    catch(e){if(run===generation.current)setError(e instanceof Error?e.message:'Сохранение не удалось.');}
    finally{if(run===generation.current)setBusy(false);}}
  return {record,control:key?<div><label className="lf-consent"><input type="checkbox" checked={enabled} disabled={busy||(consent?.key!==key&&!error)} onChange={e=>void toggle(e.target.checked)}/>Учитывать мои шаги в общей статистике этой программы</label><small>Без текста ответов. Отключение удаляет ваши события из отчётов.</small>{error&&<p role="status">{error}</p>}</div>:null};
}

export function CourseAnalytics({courseId,account,canOpen,onStep}:{courseId:string;account?:number;canOpen:(step:string)=>boolean;onStep:(step:string)=>void}){
  const [open,setOpen]=useState(false),[report,setReport]=useState<SignalAnalysis|null>(null),[revision,setRevision]=useState(0),[error,setError]=useState(''),[n,bump]=useState(0);
  useEffect(()=>{if(!open)return;let live=true;setError('');void api<SignalAnalysis>('/courses/'+encodeURIComponent(courseId)+'/analytics','GET',undefined,account)
    .then(x=>{if(live){setReport(x);setRevision(old=>x.steps.some(s=>s.revision===old)?old:x.currentRevision||x.steps[0]?.revision||0);}}).catch(e=>{if(live){setReport(null);setError(String(e));}});return()=>{live=false;};},[open,courseId,account,n]);
  const versions=report?[...new Set([...(report.currentRevision?[report.currentRevision]:[]),...report.steps.map(s=>s.revision)])].sort((a,b)=>b-a):[];
  const steps=report?.steps.filter(s=>s.revision===revision)||[];
  return <details className="lf-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Где застревают ученики</summary>{open&&<div className="lf-stack">
    <p>Только участники, которые согласились на статистику. «Решили сами» означает: прошли проверку в плеере с первой попытки, без открытой подсказки. Просмотр и самопроверка не дают зачёт.</p>
    {report&&<><small>Показатель скрыт, если участников меньше {report.minimum}. Ответы и имена учеников не отображаются.</small>
    {versions.length>0&&<label>Опубликованная версия<select className="input" value={revision} onChange={e=>setRevision(Number(e.target.value))}>{versions.map(v=><option key={v} value={v}>Версия {v}{v===report.currentRevision?' · текущая':''}</option>)}</select></label>}
    {!steps.length?<p>Для этой версии пока недостаточно данных.</p>:<div className="lf-analysis">{steps.map(s=><article key={s.stepId}><strong>{s.title}</strong><dl>{[['Дошли',s.reached],['Попытались',s.attempted],['Решили сами',s.independent],['Взяли подсказку',s.helped]].map(([label,num])=><div key={label}><dt>{label}</dt><dd>{num??'Скрыто'}</dd></div>)}</dl>{canOpen(s.stepId)?<button className="btn btn-secondary btn-sm" onClick={()=>onStep(s.stepId)}>Открыть шаг в редакторе</button>:<small>В рабочей редакции этого шага больше нет.</small>}</article>)}</div>}</>}
    {!report&&!error&&<small>Загрузка…</small>}{error&&<p role="alert">{error}</p>}<button type="button" className="btn btn-ghost btn-sm" onClick={()=>bump(n+1)}>Обновить отчёт</button></div>}</details>;
}
