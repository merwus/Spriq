import { useEffect, useMemo, useState } from 'react';
import { LearningProgress } from '../components/LearningProgress';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock, ExternalLink, GraduationCap, ListChecks, RotateCcw, Target } from 'lucide-react';
import { buildFullVariantTasks, getSubjectsForExam, getVariantSummaries, type ExamKind } from '../data/examCatalog';
import { loadExamNav, saveExamNav, saveLastLearningSpot } from '../services/resumeTracker';

import { getExamTopics, topicAnswerMatches, EXAM_STUDY_SOURCES, type ExamTopic } from '../data/examTopics';

interface ExamPageProps {
  learnerScope?: string;
  exam: ExamKind;
  totalSolved: number;
  totalCorrect: number;
  onAnswer: (correct: boolean) => void;
}

type Mode = 'topics' | 'variants' | 'number' | 'criteria';
type Filter = 'all' | 'unseen' | 'mistakes';
interface Attempt { input?: string; correct?: boolean; reviewed?: boolean; }
type Attempts = Record<string, Attempt>;
const ATTEMPTS = 'spriq_authored_exam_attempts_v2';
const TIMER = 25 * 60;

function loadAttempts(): Attempts {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(ATTEMPTS) ?? '{}');
    if(!raw || typeof raw!=='object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([,v])=>v && typeof v==='object' &&
      (v.input===undefined||typeof v.input==='string') && (v.correct===undefined||typeof v.correct==='boolean') &&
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
  attempts:Attempts;onPatch:(id:string,data:Attempt)=>void;onAnswer:(correct:boolean)=>void;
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
    onPatch(id,{input,correct});onAnswer(correct);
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
      return <article className="card exam-question" key={id} style={stack}>
        <div style={flex}><span className="badge badge-accent">{i+1} · {q.level}</span><span className="badge">{q.answer===null?'Самопроверка':'Краткий ответ'}</span></div>
        <strong style={{fontSize:16,lineHeight:1.6,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{q.prompt}</strong>
        {q.answer!==null?<>
          {q.alternatives?<div style={stack}>{q.alternatives.map(option=><button key={option} type="button" className="btn btn-secondary exam-choice" data-answer-state={checked?(topicAnswerMatches(option,q.answer!,true)?'correct':a.input===option?'incorrect':'other'):undefined} disabled={checked} style={{whiteSpace:'normal',height:'auto',textAlign:'left',justifyContent:'flex-start',overflowWrap:'anywhere'}} onClick={()=>check(id,option,q.answer!,true)}>{option}{checked&&topicAnswerMatches(option,q.answer!,true)?' ✓':''}</button>)}</div>
          :<form onSubmit={e=>{e.preventDefault();check(id,a.input??'',q.answer!);}} style={stack}><label style={{...stack,gap:4}}>Ваш ответ<input className="input" value={a.input??''} disabled={checked} onChange={e=>onPatch(id,{input:e.target.value})}/></label>
            <button type="submit" className="btn btn-primary" style={{justifySelf:'start'}} disabled={checked||!a.input?.trim()}>Проверить</button></form>}
          {checked&&<div role="status" className={`card-subtle exam-feedback ${a.correct?'is-correct':'is-incorrect'}`} style={{overflowWrap:'anywhere'}}><strong>{a.correct?'Верно.':`Пока неверно. Ответ: ${q.answer}.`}</strong><p>{q.explanation}</p>{!a.correct&&<p>Ваш ответ: {a.input}</p>}<button type="button" className="btn btn-sm btn-secondary" onClick={()=>onPatch(id,{input:'',correct:undefined,reviewed:false})}>Повторить задание</button></div>}
        </>:<>
          <label style={{...stack,gap:4}}>Ваше решение<textarea className="textarea" value={a.input??''} rows={5} onChange={e=>onPatch(id,{input:e.target.value,reviewed:false})} placeholder="Ответьте и объясните ход рассуждения."/></label>
          {!a.reviewed?<button type="button" className="btn btn-primary" style={{justifySelf:'start'}} disabled={!a.input?.trim()} onClick={()=>onPatch(id,{reviewed:true})}>Сверить с образцом</button>:<div role="status" className="card-subtle learning-state-enter" style={{overflowWrap:'anywhere'}}> <strong>Разбор для самопроверки</strong><p style={{whiteSpace:'pre-wrap'}}>{q.explanation}</p><small>Проверьте факты, полноту и ход рассуждения. Самопроверка не пересчитывается в официальные баллы.</small></div>}
        </>}
      </article>;
    })}
    {status.answered===current.exercises.length&&<div className="card-subtle exam-complete" role="status">{status.mistakes?'Урок пройден. Вернитесь к заданиям с ошибкой и попробуйте ещё раз.':'Все задания урока пройдены. Запланируйте повтор без подсказки.'}</div>}</div></div>
    <div className="learning-lesson-nav" style={{...flex,justifyContent:'space-between'}}><button type="button" className="btn btn-secondary btn-sm" disabled={index===0} onClick={()=>showTopic(topics[index-1].id)}><ArrowLeft size={14}/> Предыдущая тема</button>
      {index<topics.length-1?<button type="button" className="btn btn-primary btn-sm" onClick={()=>showTopic(topics[index+1].id)}>Следующая тема <ArrowRight size={14}/></button>:<button type="button" className="btn btn-secondary btn-sm" onClick={()=>showTopic(null)}>К программе <CheckCircle2 size={14}/></button>}</div>
  </section>;
}

function sameAnswer(input:string,answer:string){
  const normalize=(s:string)=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase('ru').replace(/ё/g,'е');
  const a=normalize(input), b=normalize(answer);
  const decimal=/^[+-]?\d+(?:[.,]\d+)?$/;
  return decimal.test(a)&&decimal.test(b) ? Number(a.replace(',','.'))===Number(b.replace(',','.')) : a===b;
}

export function ExamPage(props:ExamPageProps){
  return <ExamPractice key={props.exam} {...props}/>;
}

function ExamPractice({exam,totalSolved,totalCorrect,onAnswer,learnerScope='guest'}:ExamPageProps){
  const label=exam==='ege'?'ЕГЭ':'ОГЭ';
  const subjects=useMemo(()=>getSubjectsForExam(exam),[exam]);
  const [saved]=useState(()=>loadExamNav(exam));
  const [courseNav]=useState(()=>loadCourseNav(exam));
  const [subjectId,setSubjectId]=useState<string|null>(()=>subjects.find(s=>s.id===(courseNav?.subjectId??saved?.subjectId))?.id??null);
  const [mode,setMode]=useState<Mode>(()=>courseNav?'topics':saved?.mode??'topics');
  const [topicId,setTopicId]=useState<string|null>(()=>courseNav?.topicId??null);
  const [number,setNumber]=useState<number|null>(()=>subjectId===saved?.subjectId?saved?.activeVariantNumber??null:null);
  const [selected,setSelected]=useState(()=>saved?.activeTaskId?.includes('_practice2_')?Number(saved.activeTaskId.match(/_t(\d+)$/)?.[1]??1):1);
  const [filter,setFilter]=useState<Filter>('all');
  const [subjectQuery,setSubjectQuery]=useState('');
  const [attempts,setAttempts]=useState<Attempts>(loadAttempts);
  const [storageError,setStorageError]=useState(false);
  const [seconds,setSeconds]=useState(TIMER);
  const [end,setEnd]=useState<number|null>(null);
  const subject=subjects.find(s=>s.id===subjectId);
  const topics=useMemo(()=>subject?getExamTopics(exam,subject.id):[],[exam,subject]);
  const currentTopic=topics.find(t=>t.id===topicId);
  const sets=useMemo(()=>subject?getVariantSummaries(exam,subject.id):[],[exam,subject]);
  const variant=sets.find(v=>v.number===number) ?? (mode==='number'?sets[0]:null);
  const tasks=useMemo(()=>variant&&subject?buildFullVariantTasks(exam,subject.id,variant):[],[exam,subject,variant]);
  const shown=tasks.filter(t=>filter==='all'||(filter==='mistakes'?attempts[t.id]?.correct===false:attempts[t.id]?.correct===undefined&&!attempts[t.id]?.reviewed));
  const current=(mode==='number'?tasks:shown).find(t=>t.taskNumber===selected) ?? (mode==='number'?tasks[0]:shown[0]);
  const attempt=current?attempts[current.id]??{}:{};
  const shownTasks=mode==='number'?tasks:shown;
  const currentIndex=current?shownTasks.findIndex(t=>t.id===current.id):-1;
  const reviewed=tasks.filter(t=>attempts[t.id]?.reviewed||typeof attempts[t.id]?.correct==='boolean').length;
  const earned=tasks.filter(t=>attempts[t.id]?.correct===true).length;
  const accuracy=totalSolved?Math.round(totalCorrect*100/totalSolved):0;

  function persist(next:Attempts){
    setAttempts(next);
    try{localStorage.setItem(ATTEMPTS,JSON.stringify(next));setStorageError(false);}catch{setStorageError(true);}
  }
  useEffect(()=>{
    try{
      if(mode==='topics'&&subjectId)localStorage.setItem(COURSE_NAV+'_'+exam,JSON.stringify({subjectId,topicId:currentTopic?.id??null}));
      else localStorage.removeItem(COURSE_NAV+'_'+exam);
    }catch{/* Состояние курса остаётся доступным в текущем сеансе. */}
    if(mode!=='topics'||!subjectId)saveExamNav({exam,subjectId,mode:mode==='topics'?'variants':mode,activeVariantNumber:variant?.number??null,activeTaskId:current?.id??null,selectedNumber:current?.taskNumber??1});
    if(subject)saveLastLearningSpot({route:'learning',learningSection:exam,label:`${label} · ${subject.shortName}`,subtitle:mode==='topics'?currentTopic?.title??'Программа обучения':variant&&current?`Тренировка ${variant.number}, задание ${current.taskNumber}`:subject.name},learnerScope);
  },[exam,label,mode,subjectId,subject,variant,current,currentTopic,learnerScope]);
  useEffect(()=>{
    if(end===null)return;
    const id=window.setInterval(()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000));
      setSeconds(left);
      if(!left)setEnd(null);
    },250);
    return ()=>window.clearInterval(id);
  },[end]);
  function patch(data:Attempt){if(current)persist({...attempts,[current.id]:{...attempts[current.id],...data}});}
  function chooseSubject(id:string|null){setSubjectId(id);setNumber(null);setSelected(1);setFilter('all');setTopicId(null);setMode('topics');}
  function chooseVariant(n:number){setNumber(n);setSelected(1);setFilter('all');}
  function check(input:string){
    if(!current||current.part!==1||!input.trim()||typeof attempt.correct==='boolean')return;
    const correct=sameAnswer(input,current.correctAnswer??'');
    patch({input,correct});onAnswer(correct);
  }
  function changeMode(next:Mode){setMode(next);setFilter('all');if(next==='number'&&!variant)setNumber(1);}
  function reset(){
    if(!variant||!window.confirm('Очистить ответы и черновики только этой тренировки? Общая статистика попыток сохранится.'))return;
    persist(Object.fromEntries(Object.entries(attempts).filter(([id])=>!tasks.some(t=>t.id===id))));
    setFilter('all');setSelected(1);
  }
  const flex={display:'flex',gap:8,flexWrap:'wrap' as const,alignItems:'center'};
  const stack={display:'grid',gap:12,minWidth:0};

  return <div className="exam-workspace learning-workspace" style={{...stack,gap:16}}>
    {!subject?<header className="learning-page-hero">
      <div className="learning-page-hero-copy"><span className="learning-kicker"><GraduationCap size={16}/> ПОДГОТОВКА К ЭКЗАМЕНАМ</span><h1 className="page-title">{label}: подготовка по темам</h1>
        <p className="page-subtitle">Авторская программа Spriq: уроки, теория, примеры и практика. Не официальные КИМ, демоверсии или прогноз баллов экзамена.</p></div>
      <div className="learning-score"><strong className="tabular">{totalSolved}</strong><span>Проверенных попыток</span>{totalSolved>0&&<span className="badge badge-accent tabular">Верно {accuracy}%</span>}</div>
    </header>:<header className="code-context exam-context"><div><span className="learning-kicker"><GraduationCap size={14}/> {label} · АВТОРСКАЯ ПРАКТИКА</span><h1 className="page-title">{subject.name}</h1><p className="learning-muted">Не официальные КИМ</p></div>{totalSolved>0&&<span className="badge tabular">Всего проверено: {totalSolved} · верно {accuracy}%</span>}</header>}
    {storageError&&<p role="alert" className="card-subtle">Браузер не смог сохранить ответы. Оставьте страницу открытой и скопируйте важный черновик.</p>}
    {!subject?<>
      <label className="learning-search" style={{...stack,gap:4}}>Найти предмет<input className="input" type="search" value={subjectQuery} onChange={e=>setSubjectQuery(e.target.value)} placeholder="Например, математика"/></label>
      <div className="grid-3 exam-subject-grid">{subjects.filter(s=>(s.name+' '+s.shortName).toLowerCase().includes(subjectQuery.trim().toLowerCase())).map(s=>{
        const catalog=getVariantSummaries(exam,s.id);
        const subjectTopics=getExamTopics(exam,s.id);
        const done=subjectTopics.filter(t=>topicStatus(exam,s.id,t,attempts).answered===t.exercises.length).length;
        return <button key={s.id} type="button" className="card card-interactive exam-subject-card" style={{...stack,textAlign:'left'}} onClick={()=>chooseSubject(s.id)}>
          <div className="exam-topic-meta"><span className="learning-track-icon"><BookOpen size={19}/></span><span className="badge badge-accent">Тем: {subjectTopics.length} · подборок: {catalog.length}</span></div>
          <strong style={{fontSize:18}}>{s.shortName}</strong><span className="exam-subject-desc">{subjectTopics.slice(0,2).map(t=>t.title).join(' · ')}</span>
          <LearningProgress max={subjectTopics.length||1} value={done} aria-label={`Тем освоено: ${done} из ${subjectTopics.length}`}/><div className="exam-topic-foot"><span>{done}/{subjectTopics.length} тем пройдено</span><ArrowRight size={17}/></div></button>;})}</div>
      {!subjects.some(s=>(s.name+' '+s.shortName).toLowerCase().includes(subjectQuery.trim().toLowerCase()))&&<p role="status">Такого предмета нет. Попробуйте другое название.</p>}
    </>:<>
      <div className="exam-subject-nav" style={flex}><button type="button" className="btn btn-secondary btn-sm" onClick={()=>chooseSubject(null)}><ArrowLeft size={14}/> Все предметы</button></div>
      <div className="card-subtle exam-timer" style={{...flex,justifyContent:'space-between'}}>
        <span><Clock size={17}/> Учебный таймер · <strong className="mono">{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</strong></span>
        <div style={flex}><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{if(end!==null){setSeconds(Math.max(0,Math.ceil((end-Date.now())/1000)));setEnd(null);}else{const s=seconds||TIMER;setSeconds(s);setEnd(Date.now()+s*1000);}}}>{end!==null?'Пауза':seconds===TIMER?'Начать 25 минут':'Продолжить'}</button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Сбросить учебный таймер" onClick={()=>{setSeconds(TIMER);setEnd(null);}}><RotateCcw size={14}/></button></div>
        {seconds===0&&<span role="status">Время вышло. Можно продолжить в своём темпе.</span>}
      </div>
      <div className="learning-mode-tabs" style={flex} aria-label="Режим тренировки">{([['topics','Учебные темы'],['variants','Подборки'],['number','По номеру'],['criteria','Как проверяется']] as const).map(([v,text])=><button type="button" key={v} className={`btn btn-sm ${mode===v?'btn-primary':'btn-secondary'}`} aria-pressed={mode===v} onClick={()=>changeMode(v)}>{text}</button>)}</div>
      {mode==='topics'&&subjectId?<ExamTopicStudy key={`${exam}:${subjectId}`} exam={exam} subjectId={subjectId} topics={topics} topicId={topicId} onTopic={setTopicId} attempts={attempts} onPatch={(id,data)=>persist({...attempts,[id]:{...attempts[id],...data}})} onAnswer={onAnswer}/>
      : mode==='criteria'?<article className="card learning-screen-panel" style={stack}><h2 className="section-title">Как проверяется ответ</h2><p>Краткий ответ сравнивается с ключом задания. Для десятичной дроби подойдут точка и запятая: 0,50 и 0.5 равнозначны. Развёрнутое решение можно сверить с образцом; оно не получает автоматический балл за длину или ключевые слова.</p><p>Номер обозначает место в этой тренировке, а не номер в официальной работе. Внешние материалы ниже доступны для отдельного изучения и не являются источником авторских вопросов.</p></article>
      : mode==='variants'&&!variant?<section className="learning-screen-panel" style={stack}><h2 className="section-title">Выберите тренировку</h2><div className="grid-2 exam-topic-grid">{sets.map(v=><button type="button" key={v.id} className="card card-interactive exam-topic-card" onClick={()=>chooseVariant(v.number)} style={{...stack,textAlign:'left'}}>
        <strong>{v.title}</strong><span style={{color:'var(--text-secondary)'}}>3 коротких задания и 1 разбор{sets.length>1?' · свой набор чисел':''}</span></button>)}</div></section>
      : variant?<section className="exam-variant-panel" style={stack}>
        <div style={{...flex,justifyContent:'space-between'}}><h2 className="section-title" style={{margin:0}}>{variant.title}</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={()=>{setNumber(null);setMode('variants');setFilter('all');}}>К подборкам</button></div>
        <div style={flex}><span className="badge badge-accent">Пройдено: {reviewed} / {tasks.length}</span><span className="badge">Верных кратких ответов: {earned} / {variant.maxPrimary}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Сбросить эту тренировку</button></div>
        {mode==='number'&&sets.length>1&&<label>Вариант чисел <select aria-label="Вариант чисел" className="select" value={variant.number} onChange={e=>setNumber(Number(e.target.value))}>{sets.map(v=><option key={v.id} value={v.number}>{v.number}</option>)}</select></label>}
        {mode==='variants'&&<label>Показать <select className="select" aria-label="Фильтр заданий" value={filter} onChange={e=>setFilter(e.target.value as Filter)}><option value="all">Все задания</option><option value="unseen">Непройденные</option><option value="mistakes">С ошибкой</option></select></label>}
        <div style={flex}>{shownTasks.map(t=><button key={t.id} type="button" className={`btn btn-sm ${current?.id===t.id?'btn-primary':'btn-secondary'}`} aria-pressed={current?.id===t.id} aria-label={`Задание ${t.taskNumber}: ${t.topic}`} onClick={()=>setSelected(t.taskNumber)}>№{t.taskNumber}{attempts[t.id]?.correct===true?' ✓':attempts[t.id]?.correct===false?' ×':attempts[t.id]?.reviewed?' ·':''}</button>)}</div>
        {!current?<div className="card-subtle" role="status">Нет заданий с таким статусом. <button type="button" className="btn btn-secondary btn-sm" onClick={()=>setFilter('all')}>Показать все</button></div>
        :<article className="card exam-question exam-variant-question" style={stack} key={current.id}>
          <div style={flex}><span className="badge badge-accent">№{current.taskNumber} · {current.topic}</span><span className="badge">{current.part===1?'Краткий ответ':'Самопроверка'}</span></div>
          <h3 style={{fontSize:18,lineHeight:1.55,margin:0}}>{current.prompt}</h3>
          {current.part===1?<>{current.options?<div style={stack}>{current.options.map(o=><button key={o} type="button" disabled={typeof attempt.correct==='boolean'} className="btn btn-secondary exam-choice" data-answer-state={attempt.correct!==undefined?(o===current.correctAnswer?'correct':attempt.input===o?'incorrect':'other'):undefined} style={{whiteSpace:'normal',height:'auto',textAlign:'left',justifyContent:'flex-start'}} onClick={()=>check(o)}>{o}{attempt.correct!==undefined&&o===current.correctAnswer?' ✓':''}</button>)}</div>
          :<form onSubmit={e=>{e.preventDefault();check(attempt.input??'');}} style={flex}><label>Ваш ответ <input className="input" value={attempt.input??''} disabled={typeof attempt.correct==='boolean'} onChange={e=>patch({input:e.target.value})}/></label>
            <button type="submit" className="btn btn-primary" disabled={typeof attempt.correct==='boolean'||!attempt.input?.trim()}>Проверить</button></form>}
          {typeof attempt.correct==='boolean'&&<div role="status" className={`card-subtle exam-feedback ${attempt.correct?'is-correct':'is-incorrect'}`}><strong>{attempt.correct?'Верно.':`Пока неверно. Ответ: ${current.correctAnswer}.`}</strong> {current.solutionText}
            {!attempt.correct&&<p style={{marginBottom:0}}>Ваш ответ: {attempt.input}</p>}</div>}</>
          :<><label style={{...stack,gap:6}}>Ваше рассуждение<textarea className="textarea" rows={5} value={attempt.input??''} onChange={e=>patch({input:e.target.value,reviewed:false})} placeholder="Сформулируйте ответ и объясните ход мысли."/></label>
            {!attempt.reviewed?<button type="button" style={{justifySelf:'start'}} className="btn btn-primary" disabled={!attempt.input?.trim()} onClick={()=>patch({reviewed:true})}>Сверить с образцом</button>:<div role="status" className="card-subtle learning-state-enter"><strong>Один из возможных разборов</strong><p>{current.solutionText}</p><small>Проверьте, совпадает ли логика рассуждения, а не дословная формулировка. Этот ответ не включается в процент верных.</small></div>}</>}
          <div style={{...flex,justifyContent:'space-between'}}><button type="button" className="btn btn-secondary btn-sm" disabled={currentIndex<1} onClick={()=>setSelected(shownTasks[currentIndex-1].taskNumber)}><ArrowLeft size={14}/> Назад</button>
            {currentIndex<shownTasks.length-1?<button type="button" className="btn btn-secondary btn-sm" onClick={()=>setSelected(shownTasks[currentIndex+1].taskNumber)}>Следующее <ArrowRight size={14}/></button>:<button type="button" className="btn btn-secondary btn-sm" onClick={()=>{setNumber(null);setMode('variants');setFilter('all');}}><CheckCircle2 size={14}/> К подборкам</button>}</div>
        </article>}
      </section>:null}
      <details className="card-subtle exam-resources"><summary>Внешние материалы по предмету</summary><p>Официальная структура и требования: документы ФИПИ 2027 года. Учебные вопросы здесь оригинальные, не скопированы из официальной или сторонней базы. Программа использует чередование разобранных примеров и самостоятельной практики с обратной связью.</p>
        <div style={flex}><a href={EXAM_STUDY_SOURCES[exam].documents} target="_blank" rel="noreferrer" className="badge badge-info">ФИПИ: документы 2027 <ExternalLink size={11}/></a><a href={EXAM_STUDY_SOURCES[exam].navigator} target="_blank" rel="noreferrer" className="badge badge-info">ФИПИ: навигатор подготовки <ExternalLink size={11}/></a><a href={EXAM_STUDY_SOURCES.methods} target="_blank" rel="noreferrer" className="badge badge-info">WWC: методика обучения <ExternalLink size={11}/></a></div>
        <div style={flex}>{subject.sources.map(s=><a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="badge badge-info">{s.name} <ExternalLink size={11}/></a>)}</div></details>
    </>}
  </div>;
}
