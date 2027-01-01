import {useEffect,useState} from 'react';
import {ArrowRight,CalendarDays,SlidersHorizontal} from 'lucide-react';
import type {LastLearningSpot} from '../../services/resumeTracker';
import type {ExamKind} from '../../data/examCatalog';
import {dayAfter,dayKey,upcomingWeek,nextStep,savePlan,observations,skillRows,validPlan,type StudyPlan,type SessionChoice} from '../../services/adaptiveExam';
import {useLearningState} from './useLearningState';
import './adaptive.css';
export type ExamDestination={subject:string;view:'overview'|'diagnosis'|'review'|'mock';skill?:string};
export const handoffKey=(scope:string,exam:string)=>'spriq_exam_action:'+JSON.stringify([scope,exam]);
export function readDestination(scope:string,exam:ExamKind):ExamDestination|null{
 try{const x=JSON.parse(sessionStorage.getItem(handoffKey(scope,exam))??'null');return x&&typeof x.subject==='string'&&['overview','diagnosis','review','mock'].includes(x.view)&&(!x.skill||typeof x.skill==='string')?x:null;}catch{return null;}
}
const WDAY=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const shortDate=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
const defaultPlan=(today:string):StudyPlan=>({v:1,exam:'ege',subject:'informatics',name:'Информатика',target:'',deadline:dayAfter(today,90),minutes:30,days:[1,2,3,4,5],intervals:[1,3,7],snooze:null});
function PlanEditor({initial,today,onSave,onCancel}:{initial:StudyPlan;today:string;onSave:(p:StudyPlan)=>boolean;onCancel:()=>void}){
 const [p,setP]=useState(initial),[err,setErr]=useState(''),[subjects,setSubjects]=useState<{id:string;shortName:string}[]>([]),[loading,setLoading]=useState(true);
 useEffect(()=>{let mounted=true;setLoading(true);import('../../data/examCatalog').then(m=>{if(!mounted)return;const items=m.getSubjectsForExam(p.exam);setSubjects(items);setLoading(false);setP(old=>{const current=items.find(s=>s.id===old.subject)??items.find(s=>s.id==='informatics')??items[0];return {...old,name:current.shortName,subject:current.id};});}).catch(()=>{if(mounted){setErr('Не удалось загрузить список предметов. Проверьте соединение и откройте настройки снова.');setLoading(false)}});return()=>{mounted=false};},[p.exam]);
 return <form className="adaptive-form" onSubmit={e=>{e.preventDefault();if(!validPlan(p)||p.deadline<today){setErr('Выберите дату не раньше сегодняшней, хотя бы один учебный день и три возрастающих интервала от 1 до 90 дней.');return;}if(!onSave({...p,snooze:null}))setErr('Браузер не смог сохранить план. Освободите место и повторите.');}}>
 <div className="adaptive-fields"><label>Экзамен<select className="select" value={p.exam} onChange={e=>setP({...p,exam:e.target.value as ExamKind})}><option value="ege">ЕГЭ</option><option value="oge">ОГЭ</option></select></label>
 <label>Предмет<select className="select" value={p.subject} disabled={loading} onChange={e=>{const s=subjects.find(s=>s.id===e.target.value)!;setP({...p,subject:s.id,name:s.shortName});}}>{subjects.map(s=><option key={s.id} value={s.id}>{s.shortName}</option>)}</select></label>
 <label>Готовлюсь к дате<input required type="date" className="input" min={today} value={p.deadline} onChange={e=>setP({...p,deadline:e.target.value})}/></label>
 <label>Время в учебный день<select className="select" value={p.minutes} onChange={e=>setP({...p,minutes:+e.target.value as StudyPlan['minutes']})}>{[15,30,60].map(n=><option key={n} value={n}>{n} мин</option>)}</select></label></div>
 <label>Моя цель <small>необязательно</small><input className="input" maxLength={160} value={p.target} placeholder="Например, разобраться с графами" onChange={e=>setP({...p,target:e.target.value})}/></label>
 <fieldset><legend>Учебные дни</legend><div className="adaptive-days">{[1,2,3,4,5,6,0].map(d=><label key={d}><input type="checkbox" checked={p.days.includes(d)} onChange={e=>setP({...p,days:e.target.checked?[...p.days,d]:p.days.filter(n=>n!==d)})}/>{WDAY[d]}</label>)}</div></fieldset>
 <details><summary>Интервалы повторения</summary><div className="adaptive-fields">{p.intervals.map((n,i)=><label key={i}>Повтор {i+1}, через дней<input className="input" type="number" min="1" max="90" value={n||''} onChange={e=>{const intervals:[number,number,number]=[...p.intervals];intervals[i]=Number(e.target.value);setP({...p,intervals});}}/></label>)}</div></details>
 {err&&<p role="alert">{err}</p>}<div className="adaptive-actions"><button className="btn btn-primary" disabled={loading||!subjects.length}>Сохранить план</button><button type="button" className="btn btn-secondary" onClick={onCancel}>Отмена</button></div></form>;
}
export function PlanCard({scope,today,onResume,whenUnconfigured}:{scope:string;today:string;onResume:(s:LastLearningSpot)=>void;whenUnconfigured?:(onConfigure:()=>void,onSkills?:()=>void)=>React.ReactNode}){
 const state=useLearningState(scope),plan=state.plan;
 const [editing,setEditing]=useState(false),[error,setError]=useState('');
 const write=(p:StudyPlan)=>{try{return savePlan(scope,p);}catch{return false;}};
 if(!plan&&!editing){const recent=[...state.attempts.map(a=>({at:a.ended,exam:a.exam,subject:a.subject})),...state.practices].sort((a,b)=>b.at-a.at)[0];
 const openRecent=recent?()=>{try{sessionStorage.setItem(handoffKey(scope,recent.exam),JSON.stringify({subject:recent.subject,view:'overview'}));}catch{/* fallback to normal exam entry */}onResume({route:'learning',learningSection:recent.exam,label:'Мои ошибки и навыки',subtitle:'Последнее занятие',updatedAt:new Date().toISOString()});}:undefined;return <>{whenUnconfigured?.(()=>setEditing(true),openRecent)}</>;}
 if(editing)return <section className="card adaptive-card adaptive-plan" aria-label="Настройки учебного плана"><h2>Мой план</h2><PlanEditor initial={plan??defaultPlan(today)} today={today} onSave={p=>{const ok=write(p);if(ok)setEditing(false);return ok;}} onCancel={()=>setEditing(false)}/></section>;
 if(!plan)return null;
 const week=upcomingWeek(plan,today),step=nextStep(state,plan,today),examName=plan.exam==='ege'?'ЕГЭ':'ОГЭ',obs=observations(state,plan.exam,plan.subject),rows=skillRows(obs,plan.intervals);
 const finished=obs.some(o=>dayKey(new Date(o.at))===today&&o.status!=='empty'),lastDay=plan.deadline<today;
 const subtitle=lastDay?'Срок цели прошёл. Измените дату, чтобы продолжить план.':!week[0].active?'Сегодня день отдыха. Можно позаниматься по желанию.':finished?'Сегодня вы уже позанимались. Следующее задание можно оставить на потом.':step.why;
 function open(view:ExamDestination['view'],skill?:string){if(!plan)return;try{sessionStorage.setItem(handoffKey(scope,plan.exam),JSON.stringify({subject:plan.subject,view,skill}));onResume({route:'learning',learningSection:plan.exam,label:examName+' · '+plan.name,subtitle:'Мой план',updatedAt:new Date().toISOString()});}catch{setError('Браузер не разрешил переход к выбранному заданию. Откройте предмет в разделе «Обучение».');}}
 return <section className="card adaptive-card adaptive-plan" aria-label="Мой план"><div className="adaptive-line"><span className="learning-kicker"><CalendarDays size={16}/> МОЙ ПЛАН · {examName}</span><button className="btn btn-ghost btn-sm" onClick={()=>setEditing(true)} aria-label="Изменить учебный план"><SlidersHorizontal size={16}/></button></div>
 <h2>{step.kind==='review'?step.label:plan.target||plan.name}</h2><p>{subtitle}</p>
 <div className="adaptive-actions"><button className="btn btn-primary" onClick={()=>lastDay?setEditing(true):open(step.kind,step.id)}>{lastDay?'Изменить дату':step.kind==='review'?'Исправить ошибку':finished?'Продолжить практику':step.label}<ArrowRight size={16}/></button>
 {obs.length>0&&<button className="btn btn-ghost btn-sm" onClick={()=>open('overview')}>Мои ошибки и навыки{rows.filter(r=>r.due&&r.due<=today).length?' · '+rows.filter(r=>r.due&&r.due<=today).length:''}</button>}</div>
 <details className="adaptive-week"><summary>Неделя · {plan.minutes} мин в учебный день · до {shortDate(plan.deadline)}</summary><ol>{week.map(d=><li key={d.date} data-active={d.active}><span>{WDAY[new Date(d.date+'T12:00:00').getDay()]} {shortDate(d.date)}</span><strong>{d.active?(d.choice==='mock'?'Пробник':d.choice==='review'?'Повтор':d.choice==='practice'?'Практика':d.date===today&&step.kind==='review'?'Повтор':obs.length<3?'Диагностика':'Практика'):'Свободно'}</strong><small>{d.active?plan.minutes+' мин':''}</small></li>)}</ol>
 <details><summary>Изменить задания на неделе</summary><div className="adaptive-fields">{week.filter(d=>d.date<=plan.deadline).map(d=><label key={d.date}>{WDAY[new Date(d.date+'T12:00:00').getDay()]} {shortDate(d.date)}<select className="select" value={d.choice} onChange={e=>{const sessions=Object.fromEntries(Object.entries(plan.sessions??{}).filter(([date])=>date>=today&&date<=dayAfter(today,28)));sessions[d.date]=e.target.value as SessionChoice;if(!write({...plan,sessions}))setError('Изменение не сохранено.');}}>{Object.entries({auto:'По плану',practice:'Новая практика',review:'Повтор навыка',mock:'Пробный вариант',rest:'Выходной'}).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>)}</div></details><p>Если пропустить день, задание останется первым в очереди. Нагрузка не удвоится.</p>
 {!finished&&week[0].active&&<button className="btn btn-secondary btn-sm" onClick={()=>{if(!write({...plan,snooze:dayAfter(today,1)}))setError('Перенос не сохранён.');}}>Перенести сегодняшнее занятие</button>}</details>{error&&<p role="alert">{error}</p>}</section>;
}
