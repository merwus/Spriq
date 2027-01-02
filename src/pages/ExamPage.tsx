import {ContextTutor} from '../components/learning/ContextTutor';
import {ExamInsights} from '../components/adaptive/ExamInsights';
import {handoffKey,readDestination,type ExamDestination} from '../components/adaptive/PlanCard';
import { ExamLanguagePilots } from '../components/exams/ExamLanguagePilots';
import { FullExamWorkspace } from '../components/exams/FullExamWorkspace';
import { ExamDrill } from '../components/exams/ExamDrill';
import { examKey,loadExamValue,MAX_ANSWER } from '../components/exams/examAttempt';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LearningProgress } from '../components/LearningProgress';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ExternalLink, GraduationCap, ListChecks, Target } from 'lucide-react';
import { buildFullVariantTasks, getSubjectsForExam, getVariantSummaries, type ExamKind } from '../data/examCatalog';
import {getLanguageExamFormat} from '../data/languageExamFormat';
import { loadExamNav, saveLastLearningSpot } from '../services/resumeTracker';

import { getExamTopics, topicAnswerMatches, EXAM_STUDY_SOURCES, type ExamTopic } from '../data/examTopics';

interface ExamPageProps {
  learnerScope?: string;
  exam: ExamKind;
  totalSolved: number;
  totalCorrect: number;
  onAnswer: (correct: boolean) => void;
}

type Mode = 'topics' | 'variants' | 'number' | 'criteria';

interface Attempt { input?: string; correct?: boolean; reviewed?: boolean; }
type Attempts = Record<string, Attempt>;
const ATTEMPTS = 'spriq_authored_exam_attempts_v2';


function loadAttempts(key=ATTEMPTS): Attempts {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(key) ?? '{}');
    if(!raw || typeof raw!=='object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([,v])=>v && typeof v==='object' &&
      (v.input===undefined||typeof v.input==='string'&&v.input.length<=MAX_ANSWER) && (v.correct===undefined||typeof v.correct==='boolean') &&
      (v.reviewed===undefined||typeof v.reviewed==='boolean')));
  } catch { return {}; }
}


const COURSE_NAV='spriq_exam_topic_nav_v1';
interface CourseNav { subjectId: string; topicId: string | null; }
function loadCourseNav(exam:ExamKind):CourseNav|null{
  try {
    const nav=JSON.parse(localStorage.getItem(COURSE_NAV+'_'+exam)??'null');
    return nav&&typeof nav.subjectId==='string'&&(nav.topicId===null||typeof nav.topicId==='string')?nav:null;
  }catch{return null;}
}
function topicKey(exam:ExamKind,subjectId:string,topic:ExamTopic,index:number){
  return `topic:${exam}:${subjectId}:${topic.id}:${index+1}`;
}
function topicStatus(exam:ExamKind,subjectId:string,topic:ExamTopic,attempts:Attempts){
  const done=topic.exercises.map((_,i)=>attempts[topicKey(exam,subjectId,topic,i)]);
  return {answered:done.filter(a=>a?.reviewed||typeof a?.correct==='boolean').length, mistakes:done.some(a=>a?.correct===false)};
}
function ExamTopicStudy({exam,subjectId,topics,topicId,onTopic,attempts,onPatch,onAnswer}:{
  exam:ExamKind;subjectId:string;topics:ExamTopic[];topicId:string|null;onTopic:(id:string|null)=>void;
  attempts:Attempts;onPatch:(id:string,data:Attempt)=>boolean;onAnswer:(correct:boolean)=>void;
}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'all'|'todo'|'mistakes'>('all');
  const current=topics.find(t=>t.id===topicId);
  const stack={display:'grid',gap:12,minWidth:0};
  const flex={display:'flex',gap:8,flexWrap:'wrap' as const,alignItems:'center'};
  const complete=topics.filter(t=>topicStatus(exam,subjectId,t,attempts).answered===t.exercises.length).length;
  function showTopic(id:string|null){onTopic(id);}
  if(!current){
    const visible=topics.filter(t=>{
      const s=topicStatus(exam,subjectId,t,attempts);
      return t.title.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru').trim())&&
        (filter==='all'||(filter==='todo'&&s.answered<t.exercises.length)||(filter==='mistakes'&&s.mistakes));
    });
    const first=topics.find(t=>topicStatus(exam,subjectId,t,attempts).answered<t.exercises.length);
    return <section className="exam-curriculum" style={stack} aria-label="Тематическая программа">
      <article className="card learning-course-summary" style={stack}>
        <div style={{...flex,justifyContent:'space-between'}}><h2 className="section-title" style={{margin:0}}><BookOpen size={19}/> Программа обучения</h2><span className="badge badge-accent">{complete} из {topics.length} тем пройдено</span></div>
        <LearningProgress max={topics.length||1} value={complete} aria-label="Прогресс по темам" style={{width:'100%'}}/>
        <p style={{margin:0}}>Изучите теорию и разобранный пример, затем решите задачи трёх уровней. После разбора ошибочных ответов повторите их без подсказки на следующий день и через неделю.</p>
        <button type="button" className="btn btn-primary" style={{justifySelf:'start'}} onClick={()=>showTopic((first??topics[0])?.id??null)} disabled={!topics.length}>{complete===0?'Начать обучение':first?'Продолжить обучение':'Повторить программу'} <ArrowRight size={14}/></button>
      </article>
      <label className="learning-search" style={{...stack,gap:4}}>Найти тему<input className="input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Название темы"/></label>
      <div className="learning-filter" style={flex} aria-label="Фильтр тем">{([['all','Все'],['todo','Не пройдены'],['mistakes','Есть ошибки']] as const).map(([v,text])=><button type="button" key={v} className={`btn btn-sm ${filter===v?'btn-primary':'btn-secondary'}`} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{text}</button>)}</div>
      <div className="grid-2 exam-topic-grid">{visible.map(t=>{
        const s=topicStatus(exam,subjectId,t,attempts);
        return <button type="button" key={t.id} className="card card-interactive exam-topic-card" style={{...stack,textAlign:'left'}} onClick={()=>showTopic(t.id)}>
          <div className="exam-topic-meta"><span className="learning-index">{String(topics.indexOf(t)+1).padStart(2,'0')}</span><span className={`badge ${s.answered===t.exercises.length?'badge-success':''}`}>{s.answered}/{t.exercises.length} заданий</span>{s.mistakes&&<span className="badge badge-warning">Есть ошибка</span>}</div>
          <strong style={{fontSize:16}}>{t.title}</strong><div className="exam-topic-foot"><span>Теория и практика</span><ArrowRight size={17}/></div>
        </button>;
      })}</div>
      {!visible.length&&<p role="status">Нет тем по выбранному фильтру. <button type="button" className="btn btn-sm btn-secondary" onClick={()=>{setFilter('all');setQuery('');}}>Показать все</button></p>}
    </section>;
  }
  const index=topics.indexOf(current);
  const status=topicStatus(exam,subjectId,current,attempts);
  function check(id:string,input:string,answer:string,choice=false){
    if(!input.trim()||typeof attempts[id]?.correct==='boolean')return;
    const correct=topicAnswerMatches(input,answer,choice);
    if(onPatch(id,{input,correct}))onAnswer(correct);
  }
  return <section className="exam-lesson" style={stack} aria-label="Урок">
    <div style={{...flex,justifyContent:'space-between'}}>
      <button type="button" className="btn btn-secondary btn-sm" onClick={()=>showTopic(null)}><ArrowLeft size={14}/> Все темы</button>
      <span className="badge badge-accent">Тема {index+1} из {topics.length} · {status.answered}/{current.exercises.length}</span>
    </div>
    <div className="exam-lesson-grid"><article className="card exam-theory" key={current.id} style={stack}>
      <span className="learning-kicker"><BookOpen size={15}/> МАТЕРИАЛ УРОКА</span><h2 className="section-title">{current.title}</h2>
      <h3 style={{fontSize:16,margin:0}}>Теория</h3>
      <p style={{whiteSpace:'pre-wrap',margin:0,lineHeight:1.75,overflowWrap:'anywhere'}}>{current.theory}</p>
      <div className="card-subtle exam-example" style={stack}>
        <strong><Target size={17}/> Разобранный пример</strong><p style={{margin:0}}>{current.example.prompt}</p>
        <details><summary style={{cursor:'pointer'}}>Показать ход решения</summary><p style={{whiteSpace:'pre-wrap',lineHeight:1.65,overflowWrap:'anywhere'}}>{current.example.solution}</p></details>
      </div>
    </article>
    <div className="exam-practice-stack" style={stack}><h3 className="section-title" style={{marginBottom:0}}><ListChecks size={19}/> Самостоятельная практика</h3>
    {current.exercises.map((q,i)=>{
      const id=topicKey(exam,subjectId,current,i);
      const a=attempts[id]??{};
      const checked=typeof a.correct==='boolean';
      return <article className="card exam-question" id={'question-'+id} tabIndex={-1} key={id} style={stack}>
        <div style={flex}><span className="badge badge-accent">{i+1} · {q.level}</span><span className="badge">{q.answer===null?'Самопроверка':'Краткий ответ'}</span></div>
        <strong style={{fontSize:16,lineHeight:1.6,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{q.prompt}</strong>
        {q.answer!==null?<>
          {q.alternatives?<div style={stack}>{q.alternatives.map(option=><button key={option} type="button" className="btn btn-secondary exam-choice" data-answer-state={checked?(topicAnswerMatches(option,q.answer!,true)?'correct':a.input===option?'incorrect':'other'):undefined} disabled={checked} style={{whiteSpace:'normal',height:'auto',textAlign:'left',justifyContent:'flex-start',overflowWrap:'anywhere'}} onClick={()=>check(id,option,q.answer!,true)}>{option}{checked&&topicAnswerMatches(option,q.answer!,true)?' ✓':''}</button>)}</div>
          :<form onSubmit={e=>{e.preventDefault();check(id,a.input??'',q.answer!);}} style={stack}><label style={{...stack,gap:4}}>Ваш ответ<input className="input" maxLength={MAX_ANSWER} value={a.input??''} disabled={checked} onChange={e=>onPatch(id,{input:e.target.value})}/></label>
            <button type="submit" className="btn btn-primary" style={{justifySelf:'start'}} disabled={checked||!a.input?.trim()}>Проверить</button></form>}
          {checked&&<div role="status" className={`card-subtle exam-feedback ${a.correct?'is-correct':'is-incorrect'}`} style={{overflowWrap:'anywhere'}}><strong>{a.correct?'Верно.':`Пока неверно. Ответ: ${q.answer}.`}</strong><p>{q.explanation}</p>{!a.correct&&<p>Ваш ответ: {a.input}</p>}<button type="button" className="btn btn-sm btn-secondary" onClick={()=>onPatch(id,{input:'',correct:undefined,reviewed:false})}>Повторить задание</button></div>}
        </>:<>
          <label style={{...stack,gap:4}}>Ваше решение<textarea className="textarea" maxLength={MAX_ANSWER} value={a.input??''} rows={5} onChange={e=>onPatch(id,{input:e.target.value,reviewed:false})} placeholder="Ответьте и объясните ход рассуждения."/></label>
          {!a.reviewed?<button type="button" className="btn btn-primary" style={{justifySelf:'start'}} disabled={!a.input?.trim()} onClick={()=>onPatch(id,{reviewed:true})}>Сверить с образцом</button>:<div role="status" className="card-subtle learning-state-enter" style={{overflowWrap:'anywhere'}}> <strong>Разбор для самопроверки</strong><p style={{whiteSpace:'pre-wrap'}}>{q.explanation}</p><small>Проверьте факты, полноту и ход рассуждения. Самопроверка не пересчитывается в официальные баллы.</small></div>}
        </>}
        <ContextTutor identity={id} title={current.title} prompt={q.prompt} learnerInput={a.input} feedback={checked||a.reviewed?q.explanation:undefined} hints={[current.theory,current.example.prompt]} onSimilar={current.exercises.some((_,j)=>j!==i&&!attempts[topicKey(exam,subjectId,current,j)]?.reviewed&&typeof attempts[topicKey(exam,subjectId,current,j)]?.correct!=='boolean')?()=>{
          const j=current.exercises.findIndex((_,n)=>n!==i&&!attempts[topicKey(exam,subjectId,current,n)]?.reviewed&&typeof attempts[topicKey(exam,subjectId,current,n)]?.correct!=='boolean');
          document.getElementById('question-'+topicKey(exam,subjectId,current,j))?.focus();
        }:undefined}/>
      </article>;
    })}
    {status.answered===current.exercises.length&&<div className="card-subtle exam-complete" role="status">{status.mistakes?'Урок пройден. Вернитесь к заданиям с ошибкой и попробуйте ещё раз.':'Все задания урока пройдены. Запланируйте повтор без подсказки.'}</div>}</div></div>
    <div className="learning-lesson-nav" style={{...flex,justifyContent:'space-between'}}><button type="button" className="btn btn-secondary btn-sm" disabled={index===0} onClick={()=>showTopic(topics[index-1].id)}><ArrowLeft size={14}/> Предыдущая тема</button>
      {index<topics.length-1?<button type="button" className="btn btn-primary btn-sm" onClick={()=>showTopic(topics[index+1].id)}>Следующая тема <ArrowRight size={14}/></button>:<button type="button" className="btn btn-secondary btn-sm" onClick={()=>showTopic(null)}>К программе <CheckCircle2 size={14}/></button>}</div>
  </section>;
}

function isMode(m:unknown):m is Mode{return m==='topics'||m==='variants'||m==='number'||m==='criteria';}
interface ExamNav {subjectId:string|null;mode:Mode;topicId:string|null;number:number;selected:number;opened:boolean}
function readNav(scope:string,exam:ExamKind):ExamNav {
  const clean:ExamNav={subjectId:null,mode:'variants',topicId:null,number:1,selected:1,opened:false};
  try{const x=JSON.parse(loadExamValue(examKey(scope,exam,'nav'))??'null');if(x&&isMode(x.mode)&&(x.subjectId===null||typeof x.subjectId==='string'))return {...clean,subjectId:x.subjectId,mode:x.mode,topicId:typeof x.topicId==='string'?x.topicId:null,number:Number.isInteger(x.number)&&x.number>0?x.number:1,selected:Number.isInteger(x.selected)&&x.selected>0?x.selected:1,opened:x.opened===true};}catch{/* fallback */}
  if(scope==='guest'){
    const c=loadCourseNav(exam),p=loadExamNav(exam);
    if(c)return {...clean,subjectId:c.subjectId,topicId:c.topicId,mode:'topics'};
    if(p)return {...clean,subjectId:p.subjectId,mode:p.mode,number:p.activeVariantNumber??1,selected:p.selectedNumber};
  }return clean;
}
function scopedAttempts(scope:string,exam:ExamKind){
  const key=examKey(scope,exam,'topics');
  if(loadExamValue(key)!==null)return loadAttempts(key);
  // Only the original anonymous device profile inherits its old practice history.
  if(scope!=='guest')return {};
  return Object.fromEntries(Object.entries(loadAttempts(ATTEMPTS)).filter(([k])=>k.startsWith('topic:'+exam+':')));
}
export function ExamPage(props:ExamPageProps){
  return <ExamPractice key={(props.learnerScope??'guest')+':'+props.exam} {...props}/>;
}
function ExamPractice({exam,totalSolved,totalCorrect,onAnswer,learnerScope='guest'}:ExamPageProps){
  const label=exam==='ege'?'ЕГЭ':'ОГЭ';
  const subjects=useMemo(()=>getSubjectsForExam(exam),[exam]);
  const [incoming]=useState(()=>readDestination(learnerScope,exam));
  const [adaptive,setAdaptive]=useState<ExamDestination|null>(incoming?.view==='mock'?null:incoming);
  const [nav,setNav]=useState(()=>{const base=readNav(learnerScope,exam);return incoming?{...base,...(incoming.view==='mock'?{mode:'variants' as const}:{}),subjectId:incoming.subject,opened:false}:base;});
  useEffect(()=>{if(incoming)try{sessionStorage.removeItem(handoffKey(learnerScope,exam));}catch{/* optional handoff */}},[learnerScope,exam,incoming]);
  const [subjectQuery,setSubjectQuery]=useState(''),[attempts,setAttempts]=useState<Attempts>(()=>scopedAttempts(learnerScope,exam)),[storageError,setStorageError]=useState<null|'conflict'|'unavailable'>(null);
  const topicStore=examKey(learnerScope,exam,'topics'),savedAttempts=useRef(attempts),localAttempts=useRef(attempts),dirtyTopics=useRef(new Set<string>());
  const subject=subjects.find(s=>s.id===nav.subjectId);
  const topics=useMemo(()=>subject?getExamTopics(exam,subject.id):[],[exam,subject]);
  const currentTopic=topics.find(t=>t.id===nav.topicId);
  const languageFormat=subject?getLanguageExamFormat(exam,subject.id):undefined,languageGroups=!!languageFormat&&!topics.length;
  const sets=useMemo(()=>subject?getVariantSummaries(exam,subject.id):[],[exam,subject]);
  const drillKeys=useMemo(()=>sets.map(v=>examKey(learnerScope,exam,'practice:'+v.id)),[sets,exam,learnerScope]);
  const variant=sets.find(v=>v.number===nav.number)??sets[0];
  const tasks=useMemo(()=>subject&&variant&&(nav.mode==='variants'||nav.mode==='number')?buildFullVariantTasks(exam,subject.id,variant):[],[exam,subject,variant,nav.mode]);
  const accuracy=totalSolved?Math.round(totalCorrect*100/totalSolved):0;
  const set=(p:Partial<ExamNav>)=>setNav(x=>({...x,...p}));
  const drillFocus=useRef<false|'task'|'variation'>(false),variantFocus=useRef(false),variantSelect=useRef<HTMLSelectElement>(null);
  useEffect(()=>{if(variantFocus.current){variantFocus.current=false;variantSelect.current?.focus({preventScroll:true})}},[nav.number]);
  const chooseSubject=(id:string|null)=>{drillFocus.current=false;setAdaptive(null);set({subjectId:id,number:1,selected:1,topicId:null,mode:'variants',opened:false});};
  const equalAttempt=(a:Attempt|undefined,b:Attempt|undefined)=>JSON.stringify(a)===JSON.stringify(b);
  function saveTopics(candidate=localAttempts.current,dirty=dirtyTopics.current){
    try{
      const latest=scopedAttempts(learnerScope,exam);
      // A failing storage read must never be treated as an empty document.
      localStorage.getItem(topicStore);
      if([...dirty].some(id=>!equalAttempt(latest[id],savedAttempts.current[id])&&!equalAttempt(latest[id],candidate[id]))){setStorageError('conflict');return false;}
      const next={...latest};for(const id of dirty)next[id]=candidate[id];
      localStorage.setItem(topicStore,JSON.stringify(next));window.dispatchEvent(new Event('spriq:private-study-edited'));savedAttempts.current=next;localAttempts.current=next;dirtyTopics.current.clear();setAttempts(next);setStorageError(null);return true;
    }catch{setStorageError('unavailable');return false;}
  }
  function patch(id:string,delta:Attempt):boolean{
    const previous=localAttempts.current[id];
    const next={...localAttempts.current,[id]:{...previous,...delta}};
    if(typeof delta.correct==='boolean'||delta.reviewed===true){
      if(saveTopics(next,new Set([...dirtyTopics.current,id])))return true;
      // Preserve the typed answer without falsely marking it checked.
      if(delta.input!==undefined){const draft={...localAttempts.current,[id]:{...previous,input:delta.input}};localAttempts.current=draft;dirtyTopics.current.add(id);setAttempts(draft);}
      return false;
    }
    localAttempts.current=next;dirtyTopics.current.add(id);setAttempts(next);return saveTopics();
  }
  function reloadTopics(){
    if(dirtyTopics.current.size&&!window.confirm('Заменить несохранённые ответы сохранённой версией?'))return;
    try{localStorage.getItem(topicStore);const latest=scopedAttempts(learnerScope,exam);savedAttempts.current=latest;localAttempts.current=latest;dirtyTopics.current.clear();setAttempts(latest);setStorageError(null);}catch{setStorageError('unavailable');}
  }
  useEffect(()=>{
    function refresh(){
      if(dirtyTopics.current.size){const latest=scopedAttempts(learnerScope,exam);if([...dirtyTopics.current].some(id=>!equalAttempt(latest[id],savedAttempts.current[id])&&!equalAttempt(latest[id],localAttempts.current[id])))setStorageError('conflict');return;}
      reloadTopics();
    }
    const onStorage=(e:StorageEvent)=>{if(e.key===topicStore||e.key===null)refresh();};
    const onSync=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.scope===learnerScope&&d.keys?.includes(topicStore))refresh();};
    window.addEventListener('storage',onStorage);window.addEventListener('spriq:private-study-remote',onSync);
    return()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('spriq:private-study-remote',onSync);};
  },[topicStore,learnerScope]);
  useEffect(()=>{
    try{localStorage.setItem(examKey(learnerScope,exam,'nav'),JSON.stringify(nav));}catch{/* Keep navigation available in memory. */}
    if(subject)saveLastLearningSpot({route:'learning',learningSection:exam,label:label+' · '+subject.shortName,subtitle:nav.mode==='topics'?currentTopic?.title??'Учебные темы':nav.mode==='number'?'Задание № '+nav.selected:nav.mode==='variants'?'Пробный вариант '+(variant?.number??''):subject.name},learnerScope);
  },[nav,subject,exam,label,learnerScope,currentTopic,variant]);
  const flex={display:'flex',gap:8,flexWrap:'wrap' as const,alignItems:'center'};
  const stack={display:'grid',gap:12,minWidth:0};
  const active=!adaptive&&nav.mode==='variants'&&nav.opened;
  const subjectLinks=(subject?.sources??[]).filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i&&s.url!==EXAM_STUDY_SOURCES[exam].documents&&s.url!==EXAM_STUDY_SOURCES[exam].navigator);
  const resources=<details className="card-subtle exam-resources"><summary>Дополнительные задания и официальные варианты у источников</summary><p>Задания и разборы подготовлены Spriq. Это тренировочные варианты, а не официальные КИМ. Для сравнения структуры и требований используйте спецификацию ФИПИ.</p><div style={flex}><a href={EXAM_STUDY_SOURCES[exam].documents} target="_blank" rel="noreferrer" className="badge badge-info">Спецификации ФИПИ <ExternalLink size={11}/></a><a href={EXAM_STUDY_SOURCES[exam].navigator} target="_blank" rel="noreferrer" className="badge badge-info">Навигатор подготовки <ExternalLink size={11}/></a></div>{subjectLinks.length?<><p>Банки заданий и другие площадки для самостоятельной практики. Ссылки открываются отдельно; их материалы не выданы за авторские варианты Spriq.</p><div style={flex}>{subjectLinks.map(s=><a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="badge badge-info">{s.name} <ExternalLink size={11}/></a>)}</div></>:null}</details>;
  return <div className="exam-workspace learning-workspace" data-active-run={active||undefined} style={stack}>
    {!subject?<header className="learning-page-hero"><div className="learning-page-hero-copy"><span className="learning-kicker"><GraduationCap size={16}/> ПОДГОТОВКА К ЭКЗАМЕНАМ</span><h1 className="page-title">{label}: пробные варианты</h1>
      <p className="page-subtitle">Выберите предмет, чтобы пройти работу целиком или потренироваться по отдельному номеру.</p></div>
      {totalSolved>0&&<div className="learning-score"><strong className="tabular">{totalSolved}</strong><span>Проверенных ответов</span><span className="badge badge-accent tabular">Верно {accuracy}%</span></div>}</header>:
      <header className="code-context exam-context"><div><span className="learning-kicker"><GraduationCap size={14}/> {label} · АВТОРСКАЯ ПРАКТИКА</span><h1 className="page-title">{subject.name}</h1></div>{!active&&!adaptive&&<button type="button" className="btn btn-ghost btn-sm exam-subject-back" onClick={()=>chooseSubject(null)}><ArrowLeft size={14}/> Все предметы</button>}</header>}
    {storageError&&<div role="alert" className="card-subtle"><p>{storageError==='conflict'?'В другой вкладке изменился ответ. Ваш черновик не перезаписан.':'Браузер не смог сохранить ответы.'} Оставьте страницу открытой и скопируйте важный черновик.</p><div style={flex}><button className="btn btn-secondary btn-sm" onClick={()=>saveTopics()}>Повторить сохранение</button>{storageError==='conflict'&&<button className="btn btn-secondary btn-sm" onClick={reloadTopics}>Загрузить сохранённую версию</button>}</div></div>}
    {!subject?<><label className="learning-search" style={{...stack,gap:4}}>Найти предмет<input className="input" type="search" value={subjectQuery} onChange={e=>setSubjectQuery(e.target.value)} placeholder="Например, математика"/></label>
      <div className="grid-3 exam-subject-grid">{subjects.filter(s=>(s.name+' '+s.shortName).toLowerCase().includes(subjectQuery.trim().toLowerCase())).map(s=>{
        const catalog=getVariantSummaries(exam,s.id),ts=getExamTopics(exam,s.id),done=ts.filter(t=>topicStatus(exam,s.id,t,attempts).answered===t.exercises.length).length;
        return <button key={s.id} type="button" className="card card-interactive exam-subject-card" style={{...stack,textAlign:'left'}} onClick={()=>chooseSubject(s.id)}><div className="exam-topic-meta"><span className="learning-track-icon"><BookOpen size={19}/></span><span className="badge badge-accent">Вариантов: {catalog.length}</span></div>
        <strong style={{fontSize:18}}>{s.shortName}</strong><span className="exam-subject-desc">{catalog[0]?.totalTasks??s.totalTasks} заданий в пробном · {ts.length?'Тем: '+ts.length:'5 разделов, включая говорение'}</span>
        {done>0&&<LearningProgress max={ts.length||1} value={done} aria-label={'Пройдено тем '+done+' из '+ts.length}/>}<div className="exam-topic-foot"><span>К подготовке</span><ArrowRight size={17}/></div></button>})}</div>
      <ExamLanguagePilots key={exam} exam={exam}/>
      {!subjects.some(s=>(s.name+' '+s.shortName).toLowerCase().includes(subjectQuery.trim().toLowerCase()))&&<p role="status">Такого предмета нет. Попробуйте другое название.</p>}</>:
      <>{adaptive?<ExamInsights scope={learnerScope} exam={exam} subject={subject.id} view={adaptive.view} skillId={adaptive.skill} onNavigate={(view,skill)=>setAdaptive({subject:subject.id,view,skill})} onClose={()=>{setAdaptive(null);set({opened:false})}} onAnswer={onAnswer}/>:<>{!active&&<div className="learning-mode-tabs exam-mode-tabs" role="group" aria-label="Режим подготовки">{([['variants','Пробные варианты'],['number','По номеру'],['topics',languageGroups?'Разделы работы':'Учебные темы']] as const).map(([v,title])=><button type="button" key={v} className="btn btn-sm btn-secondary" aria-pressed={nav.mode===v} onClick={()=>{drillFocus.current=false;set({mode:v,opened:false})}}>{title}</button>)}</div>}
      {nav.mode==='topics'?languageGroups&&languageFormat?<section className="exam-curriculum exam-language-sections" aria-label="Разделы языкового экзамена"><article className="card exam-language-overview"><span className="learning-kicker">ФОРМАТ ФИПИ 2027</span><h2 className="section-title">Тренируйтесь по навыку</h2><p>Выберите раздел, затем нужный номер. Для каждого номера доступно 25 авторских вариаций. Письменная часть · {languageFormat.writtenMinutes} мин. Устная отдельно · {languageFormat.oralMinutes} мин.</p></article><div className="grid-2 exam-topic-grid">{languageFormat.sections.map(s=><button type="button" className="card card-interactive exam-topic-card" key={s.from} onClick={()=>{drillFocus.current='task';set({mode:'number',selected:s.from,opened:false})}}><div className="exam-topic-meta"><span className="badge badge-accent">№ {s.from}{s.to!==s.from?'–'+s.to:''}</span></div><strong>{s.label}</strong><p>{s.goal}</p><div className="exam-topic-foot"><span>К заданиям раздела</span><ArrowRight size={17}/></div></button>)}</div></section>:<ExamTopicStudy key={subject.id} exam={exam} subjectId={subject.id} topics={topics} topicId={nav.topicId} onTopic={id=>set({topicId:id})} attempts={attempts} onPatch={patch} onAnswer={onAnswer}/>:
       nav.mode==='criteria'?<article className="card learning-screen-panel" style={stack}><h2 className="section-title">Как проверяется работа</h2>{languageFormat&&<p>Письменная часть: {languageFormat.writtenTasks} заданий, {languageFormat.writtenMinutes} минут, до {languageFormat.writtenMax} баллов. Устная: {languageFormat.oralTasks} заданий, {languageFormat.oralMinutes} минут, до {languageFormat.oralMax} баллов, проверяются человеком. Можно использовать два отдельных таймера или общий учебный режим.</p>}<p>В пробном варианте можно менять ответы до сдачи. Краткие ответы сравниваются с ключами. Если указан числовой ответ, десятичную дробь можно писать с точкой или запятой.</p><p>Решения, сочинения, устные и практические ответы сверяются с образцом. Баллы за длину текста не присваиваются. Результат по ключу не переводится в официальную экзаменационную оценку.</p></article>:
       variant?<>{nav.mode==='variants'?<FullExamWorkspace variantPicker={<div className="exam-list-controls"><label className="exam-field exam-field-short">Выберите вариант<select ref={variantSelect} className="select" value={variant.number} onChange={e=>{variantFocus.current=true;set({number:+e.target.value,opened:false})}}>{sets.map(v=><option key={v.id} value={v.number}>Вариант {v.number} из {sets.length}</option>)}</select></label></div>} key={variant.id} variant={variant} tasks={tasks} scope={learnerScope} onInsights={(skill)=>setAdaptive({subject:subject.id,view:skill?'review':'overview',skill})} storageKey={examKey(learnerScope,exam,'mock:'+variant.id)} onAnswer={onAnswer} restoreOpen={active} onOpen={b=>set({opened:b})}/>:
        <ExamDrill key={variant.id} scope={learnerScope} variant={variant} tasks={tasks} variantKeys={drillKeys} variation={variant.number} focusOnMount={drillFocus.current} onVariation={(n,destination)=>{drillFocus.current=destination??'task';set({number:n,opened:false})}} selected={nav.selected} onSelect={n=>set({selected:n})} storeKey={examKey(learnerScope,exam,'practice:'+variant.id)} onAnswer={onAnswer}/>}</>:<p role="status">Для этого предмета нет вариантов.</p>}
      {!active&&<div className="exam-support"><div className="exam-support-links"><button type="button" className="btn btn-ghost btn-sm" onClick={()=>setAdaptive({subject:subject.id,view:'overview'})}>Готовность к экзамену <ArrowRight size={14}/></button><button type="button" className="btn btn-ghost btn-sm" aria-pressed={nav.mode==='criteria'} onClick={()=>set({mode:'criteria',opened:false})}>Как проверяется</button></div>{resources}</div>}</>}</>}
  </div>;
}
