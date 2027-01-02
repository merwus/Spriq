import {useEffect,useRef,useState} from 'react';
import {ArrowLeft, ArrowRight, BookOpen, Download, FileCheck2, Table2} from 'lucide-react';
import {activeRows,checkStep,claims,digitalKey,evidence,freshWork,makeArtifact,makeCsv,mergeDigitalDraft,parseWork,rowFormula,series,sessions,workshops,type CourseId,type DigitalWork} from '../data/digitalSkills';
import {getLastLearningSpot,saveLastLearningSpot} from '../services/resumeTracker';
import './digitalSkills.css';

const choiceLabels=[['yes','Подтверждается'],['no','Опровергается'],['unknown','Недостаточно данных']] as const;
function download(body:string,name:string,type:string){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function choose<T extends string>(label:string,value:T,pairs:readonly(readonly[string,string])[],change:(v:T)=>void){return <label className="digital-field">{label}<select className="select" aria-label={label} value={value} onChange={e=>change(e.target.value as T)}>{pairs.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;}
export function DigitalSkillsPage({scope,initialCourse,onConsumeInitialCourse}:{scope:string;initialCourse?:CourseId;onConsumeInitialCourse?:()=>void}){
 const key=digitalKey(scope),[w,setW]=useState<DigitalWork>(()=>{try{return parseWork(localStorage.getItem(key))??freshWork();}catch{return freshWork();}});
 const [opened,open]=useState(()=>!!initialCourse||getLastLearningSpot(scope)?.learningSection==='digital'),[feedback,setFeedback]=useState(''),[storageError,storage]=useState<null|'unavailable'|'conflict'>(null);
 const ref=useRef(w),base=useRef(w),dirty=useRef(new Set<keyof DigitalWork>()),stepHeading=useRef<HTMLHeadingElement>(null),focusStep=useRef(false);
 const course=w.course,steps=workshops[course].steps,stepKey=course==='data'?'stepData':'stepAi',idx=w[stepKey],step=steps[idx];
 function persist(){
   try{
     const latest=parseWork(localStorage.getItem(key))??freshWork();
     const merged=mergeDigitalDraft(base.current,ref.current,latest,dirty.current);
     if(merged.conflicts.length){storage('conflict');return false;}
     localStorage.setItem(key,JSON.stringify(merged.work));
     ref.current=merged.work;base.current=merged.work;dirty.current.clear();setW(merged.work);storage(null);
     window.dispatchEvent(new Event('spriq:private-study-edited'));return true;
   }catch{storage('unavailable');return false;}
 }
 function change<K extends keyof DigitalWork>(k:K,val:DigitalWork[K]){
   const next={...ref.current,[k]:val};dirty.current.add(k);ref.current=next;setW(next);setFeedback('');
   persist();
 }
 function reloadSaved(){
   if(dirty.current.size&&!window.confirm('Заменить несохранённый черновик сохранённой версией?'))return;
   try{const next=parseWork(localStorage.getItem(key))??freshWork();ref.current=next;base.current=next;dirty.current.clear();setW(next);storage(null);setFeedback('');}catch{storage('unavailable');}
 }
 useEffect(()=>{
   function refresh(){try{const next=parseWork(localStorage.getItem(key))??freshWork();if(dirty.current.size){if(mergeDigitalDraft(base.current,ref.current,next,dirty.current).conflicts.length)storage('conflict');return;}ref.current=next;base.current=next;setW(next);setFeedback('');}catch{/* preserve current unsaved work */}}
   const onStorage=(e:StorageEvent)=>{if(e.key===key||e.key===null)refresh();};
   const onSync=(e:Event)=>{const d=(e as CustomEvent<{scope:string;keys:string[]}>).detail;if(d?.scope===scope&&d.keys.includes(key))refresh();};
   window.addEventListener('storage',onStorage);window.addEventListener('spriq:private-study-remote',onSync);
   return ()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('spriq:private-study-remote',onSync);};
 },[key,scope]);
 useEffect(()=>{if(opened)saveLastLearningSpot({route:'learning',learningSection:'digital',label:workshops[course].title,subtitle:step.title},scope);},[scope,opened,course,step.title]);
 function start(c:CourseId){change('course',c);open(true);}
 const appliedCourse=useRef<CourseId|undefined>(undefined);
 useEffect(()=>{
   if(!initialCourse){appliedCourse.current=undefined;return;}
   if(appliedCourse.current!==initialCourse){
     appliedCourse.current=initialCourse;start(initialCourse);onConsumeInitialCourse?.();
   }
 },[initialCourse,onConsumeInitialCourse]);
 function move(to:number,focus=false){if(to===idx)return;focusStep.current=focus;change(stepKey,to);}
 useEffect(()=>{if(focusStep.current){focusStep.current=false;stepHeading.current?.focus()}},[idx,course]);
 function longField(label:string,k:'finding'|'limit'|'action'|'defense'|'rewrite'|'followup'){return <label className="digital-field">{label}<textarea className="input" rows={3} maxLength={3000} value={w[k]} onChange={e=>change(k,e.target.value)}/></label>;}
 function smallField(label:string,k:'formula'|'total'|'chartTitle'|'growth',placeholder=''){return <label className="digital-field">{label}<input className="input" inputMode={['total','growth'].includes(k)?'decimal':'text'} value={w[k]} maxLength={160} placeholder={placeholder} onChange={e=>change(k,e.target.value)}/></label>;}
 const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2}),results=series(w);
 function table(edit=false){const rows=edit?sessions:activeRows(w);return <><p className="digital-table-tip">Таблицу можно прокручивать внутри рамки.</p><div className="digital-table-scroll" tabIndex={0} role="region" aria-label="Учебный журнал сессий"><table><caption>Журнал библиотеки · учебные данные</caption><thead><tr>{edit&&<th>В расчёт</th>}{['ID','Неделя','Формат','B · Записались','C · Пришли',...(!edit?['D · Явка, %']:[])].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{edit&&<td><input aria-label={'Строка '+(i+1)+' · '+r.id} type="checkbox" checked={w.included[i]} onChange={e=>change('included',w.included.map((x,j)=>j===i?e.target.checked:x))}/></td>}<th scope="row">{r.id}</th><td>{r.week}</td><td>{r.format}</td><td>{r.booked}</td><td>{r.visits??'Нет данных'}</td>{!edit&&<td>{r.visits===null||rowFormula(w.formula,r.booked,r.visits)===null?'—':fmt(rowFormula(w.formula,r.booked,r.visits)!)}</td>}</tr>)}</tbody></table></div></>;}
 const chart=<figure className="digital-chart"><figcaption>{w.chartTitle||'Сравнение форматов'}</figcaption>{results.map(r=><div key={r.name}><div>{r.name} <strong>{w.metric==='rate'?(r.rate===null?'Нет данных':fmt(r.rate)+'%'):r.visits+' посещ.'}</strong></div>{r[w.metric]!==null&&<meter title={r.name} min="0" max={w.metric==='rate'?100:Math.max(...results.map(x=>x.visits),1)} value={r[w.metric]!}/>} </div>)}<small>Только строки с известной явкой · неделя {w.week==='all'?'1 и 2':w.week}</small></figure>;
 const documents=<div className="digital-sources">{evidence.map(e=><article key={e.id} className="card-subtle"><h3>{e.id} · {e.title}</h3><p>{e.body}</p></article>)}</div>;
 const promptData=[table(true),<>{smallField('Формула D2','formula','=…')}{table()}</>,<>{choose('Период',w.week,[['all','Обе недели'],['1','Неделя 1'],['2','Неделя 2']],v=>change('week',v))}{table()}{smallField('Посещения за вторую неделю','total')}</>,<>{choose('Показатель',w.metric,[['visits','Число посещений'],['rate','Явка, %']],v=>change('metric',v))}{smallField('Заголовок диаграммы','chartTitle')}{chart}</>,<>{chart}{longField('Что видно на графике?','finding')}{longField('Чего данные не показывают?','limit')}{longField('Что предлагаете проверить?','action')}</>,<>{chart}{longField('Почему вы исключили две строки? Что изменится, если появятся недостающие данные?','defense')}</>];
 const sourceOptions:[string,string][]=[['','Выберите источник'],...evidence.map((s):[string,string]=>[s.id,s.id+' · '+s.title])];
 const promptAi=[<>{documents}{claims.map((c,i)=><div key={c.text}>{choose(c.text,w.verdicts[i],[['','Выберите вердикт'],...choiceLabels],v=>change('verdicts',w.verdicts.map((x,j)=>j===i?v:x)))}</div>)}</>,<>{documents}{choose('Где проверить число посещений?',w.sourceVisits,sourceOptions,v=>change('sourceVisits',v))}{choose('Где проверить, когда началась рассылка?',w.sourceMail,sourceOptions,v=>change('sourceMail',v))}</>,<>{documents}{smallField('Относительный рост посещений, %','growth')}</>,<><details><summary>Посмотреть документы кейса</summary>{documents}</details>{longField('Исправленная заметка со ссылкой на документ A, B или C','rewrite')}</>,<>{longField('Какие дополнительные наблюдения нужны для вывода о причине?','followup')}</>];
 function verify(){const status=checkStep(w,course,idx);setFeedback(status.text);if(status.ok&&idx<steps.length-1){move(idx+1,true);setFeedback('Предыдущий этап: '+status.text);}}
 const completedCount=steps.filter((_,i)=>checkStep(w,course,i).ok).length,complete=completedCount===steps.length;
 if(!opened)return <section className="learning-workspace digital-work"><header><span className="learning-kicker">ПРИКЛАДНАЯ МАСТЕРСКАЯ</span><h1 className="page-title">Цифровые навыки</h1><p className="page-subtitle">Выберите результат, который хотите создать. Работа останется в вашем черновике.</p></header><div className="grid-2">{(['data','ai'] as const).map(c=>{const Icon=c==='data'?Table2:FileCheck2;return <button key={c} className="card card-interactive digital-card" onClick={()=>start(c)}><Icon aria-hidden="true"/><strong>{workshops[c].title}</strong><span>{workshops[c].outcome}</span><small>{workshops[c].steps.length} этапов · {w[c==='data'?'stepData':'stepAi']>0?'Продолжить':'Открыть мастерскую'} →</small></button>})}</div></section>;
 return <section className="learning-workspace digital-work"><header><button className="btn btn-secondary btn-sm" onClick={()=>{if(dirty.current.size&&!window.confirm('Черновик ещё не сохранён. Вернуться к списку мастерских?'))return;open(false);setFeedback('')}}><ArrowLeft size={14}/> Мастерские</button><h1 className="page-title">{workshops[course].title}</h1></header><article className="card digital-panel">
 <div className="digital-stepnav"><span className="learning-kicker"><BookOpen size={15}/> Этап {idx+1} из {steps.length}</span><label>Перейти <select aria-label="Перейти к этапу" className="select" value={idx} onChange={e=>move(Number(e.target.value))}>{steps.map((s,i)=><option key={s.title} value={i}>{i+1} / {steps.length} · {s.title}</option>)}</select></label></div><div className="digital-progress"><span>{completedCount} из {steps.length} условий выполнено</span><progress aria-label="Выполнено условий мастерской" max={steps.length} value={completedCount}/></div>
 <h2 ref={stepHeading} tabIndex={-1}>{step.title}</h2><p className="digital-goal">{step.goal}</p><details className="card-subtle"><summary>Пример на других данных</summary><p>{step.example}</p></details><p><strong>{step.task}</strong></p>
 <div className="digital-controls">{(course==='data'?promptData:promptAi)[idx]}</div>
 {feedback&&<p role="status" className="card-subtle">{feedback}</p>}{storageError&&<div className="card-subtle" role="alert"><p>{storageError==='conflict'?'В другой вкладке изменилось то же поле. Ваш черновик не заменён.':'Не удалось сохранить черновик. Все изменения остались в открытой вкладке.'} Не закрывайте страницу, пока не сохраните или не скачаете работу.</p><div className="digital-actions"><button className="btn btn-secondary btn-sm" onClick={persist}>Повторить сохранение</button><button className="btn btn-secondary btn-sm" onClick={()=>download(JSON.stringify(w,null,2),'spriq-workshop-draft.json','application/json;charset=utf-8')}>Скачать черновик (JSON)</button>{storageError==='conflict'&&<button className="btn btn-secondary btn-sm" onClick={reloadSaved}>Загрузить сохранённую версию</button>}</div></div>}
 <div className="digital-actions"><button className="btn btn-primary" onClick={verify}>{idx===steps.length-1?'Проверить комплектность':'Проверить и продолжить'} <ArrowRight size={15}/></button>{idx>0&&<button className="btn btn-secondary" onClick={()=>move(idx-1,true)}>Назад</button>}</div>
 {idx===steps.length-1&&<div className="digital-export"><h3>{complete?'Комплект готов к показу':'Экспорт черновика'}</h3><p>{complete?'Числовые задания проверены. Письменные решения оставлены для вашей или преподавательской проверки.':'Можно скачать и незавершённую работу. Открывайте этапы через список выше, чтобы заполнить пропуски.'}</p><div className="digital-actions"><button className="btn btn-secondary" onClick={()=>download(makeArtifact(w,course),course==='data'?'spriq-data-report.html':'spriq-factcheck.html','text/html;charset=utf-8')}><Download size={15}/>{course==='data'?'Скачать презентацию':'Скачать досье'}</button>{course==='data'&&<button className="btn btn-secondary" onClick={()=>download(makeCsv(w),'spriq-visits.csv','text/csv;charset=utf-8')}>Скачать таблицу CSV</button>}</div></div>}
 </article><details className="card-subtle"><summary>Методические ориентиры</summary><p>Данные и задания придуманы SPRIQ. Для самостоятельного изучения: {course==='data'?<a href="https://help.libreoffice.org/latest/ru/text/scalc/guide/autofilter.html" target="_blank" rel="noreferrer">Справка LibreOffice Calc: автофильтр</a>:<a href="https://www.unesco.org/en/articles/ai-competency-framework-students" target="_blank" rel="noreferrer">UNESCO: AI competency framework for students</a>}.</p></details></section>;
}
