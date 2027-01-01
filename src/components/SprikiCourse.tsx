import { useEffect, useMemo, useState } from 'react';
import { useVisibleNow } from './useVisibleNow';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock3, RotateCcw, Target, XCircle } from 'lucide-react';
import { SPRIKI_LESSONS, type SprikiCourseArea, type SprikiLesson } from '../data/sprikiLessons';
import { readSprikiResults, scheduleSprikiReview, sprikiReviewKey, type SprikiResult as Result } from '../services/sprikiReview';
import {editedStudy,watchStudyKeys} from '../services/privateStudyKey';

type Results = Record<string, Result>;
const AREA_LABELS: Record<SprikiCourseArea, string> = { math: 'Математика', logic: 'Логика', finance: 'Финансовая грамотность', blitz: 'Научная и общая грамотность', games: 'Стратегия и мини-игры' };
const SOURCES: Record<SprikiCourseArea, Array<[string,string]>> = {
 math: [['OpenStax · Prealgebra','https://openstax.org/books/prealgebra-2e/pages/preface'],['OpenStax · Algebra and Trigonometry','https://openstax.org/books/algebra-and-trigonometry-2e/pages/preface'],['OpenStax · Calculus','https://openstax.org/books/calculus-volume-1/pages/preface']],
 logic: [['OpenStax · Contemporary Mathematics (logic)','https://openstax.org/books/contemporary-mathematics/pages/2-introduction']],
 finance: [['CFPB · Financial literacy activities','https://www.consumerfinance.gov/consumer-tools/educator-tools/youth-financial-education/teach/activities/'],['CFPB · Your Money, Your Goals','https://www.consumerfinance.gov/consumer-tools/educator-tools/your-money-your-goals/toolkit/']],
 blitz: [['IES · Organizing Instruction and Study','https://ies.ed.gov/ncee/wwc/PracticeGuide/1']],
 games: [['FIDE · Laws of Chess','https://handbook.fide.com/chapter/e012023']],
};

const lessonSizes=new Map(SPRIKI_LESSONS.map(lesson=>[lesson.id,lesson.questions.length]));
function loadResults(scope:string):Results {return readSprikiResults(scope,lessonSizes);}

interface Props { area: SprikiCourseArea; learnerScope?:string; onBack: () => void; onResult: (correct: boolean) => void; }
export function SprikiCourse({ area, learnerScope='guest', onBack, onResult }: Props) {
  const lessons = useMemo(() => SPRIKI_LESSONS.filter(lesson => lesson.area === area), [area]);
  const [results, setResults] = useState(()=>loadResults(learnerScope));
  useEffect(()=>watchStudyKeys(learnerScope,[sprikiReviewKey(learnerScope)],()=>setResults(loadResults(learnerScope))),[learnerScope]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [group, setGroup] = useState('all');
  const [dueOnly, setDueOnly] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [now,setNow]=useVisibleNow();
  const selected = lessons.find(lesson => lesson.id === selectedId);
  const complete = lessons.filter(l => results[l.id]).length;
  const due = lessons.filter(l => results[l.id]?.dueAt <= now).length;
  const perfect = lessons.filter(l => results[l.id]?.score === l.questions.length).length;
  const groups = [...new Set(lessons.map(l => l.group))];
  const visible = lessons.filter(l => (group === 'all' || group === l.group) && (!dueOnly || results[l.id]?.dueAt <= now));
  const recommended = visible.find(l=>results[l.id]?.dueAt<=now) ?? visible.find(l=>!results[l.id]) ?? visible.find(l=>results[l.id]?.score<l.questions.length) ?? [...visible].sort((a,b)=>(results[a.id]?.dueAt??Infinity)-(results[b.id]?.dueAt??Infinity))[0];
  function finish(lesson: SprikiLesson, score: number) {
    const timestamp = Date.now();
    const stored=loadResults(learnerScope);
    // Merge other lessons from the latest scoped record before writing.
    const latest={...results,...stored};
    const next = { ...latest, [lesson.id]: scheduleSprikiReview(latest[lesson.id], score, lesson.questions.length, timestamp) };
    setResults(next); setNow(timestamp);
    try { window.localStorage.setItem(sprikiReviewKey(learnerScope), JSON.stringify(next)); setStorageError(false);editedStudy(); }
    catch { setStorageError(true); }
  }
  function nextLesson() {
    const i = visible.findIndex(l => l.id === selected?.id);
    setSelectedId(i >= 0 ? visible[i + 1]?.id ?? null : dueOnly ? visible[0]?.id ?? null : null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return <section className="spriki-course" style={{ display: 'grid', gap: 14, minWidth: 0 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <button type="button" className="btn btn-secondary btn-sm" onClick={selected ? () => setSelectedId(null) : onBack}><ArrowLeft size={14}/> {selected ? 'К урокам' : 'К тренажёру'}</button>
      <span className="badge badge-accent tabular">Пройдено: {complete}/{lessons.length} · без ошибок: {perfect}</span>
    </div>
    {storageError && <p role="alert" className="card-subtle">Браузер не смог сохранить учебный прогресс. Не закрывайте страницу, пока не закончите работу.</p>}
    {selected ? <LessonView key={selected.id} lesson={selected} previous={results[selected.id]} onResult={onResult} onFinish={score=>finish(selected,score)} onNext={nextLesson} /> : <>
      <div className="card spriki-hero" style={{ display: 'grid', gap: 10 }}>
        <div className="icon-box icon-box-accent"><BookOpen size={22}/></div>
        <h2 className="page-title" style={{ margin: 0 }}>{AREA_LABELS[area]}: учебный курс</h2>
        <p className="page-subtitle" style={{ margin: 0 }}>Изучите правило, разберите пример, решите вопросы без подсказки и примените умение на новой задаче. Повторяйте материал по рекомендации системы.</p>
        <div className="progress-track tools-progress" aria-label="Доля завершённых уроков"><div className="tools-progress-fill" style={{ transform: `scaleX(${complete / Math.max(1, lessons.length)})`, background: 'var(--accent)' }}/></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn btn-primary" disabled={!recommended} onClick={()=>setSelectedId(recommended?.id??null)}><Target size={16}/> {complete===lessons.length ? 'Продолжить повторение' : complete ? 'Продолжить курс' : 'Начать курс'}</button>
          <button type="button" className={`btn ${dueOnly?'btn-primary':'btn-secondary'}`} aria-pressed={dueOnly} onClick={()=>setDueOnly(v=>!v)}><Clock3 size={15}/> К повторению: {due}</button>
        </div>
      </div>
      <label style={{ display: 'grid', gap: 5, maxWidth: 360 }}>Тема курса<select className="input" value={group} onChange={e=>setGroup(e.target.value)}><option value="all">Все темы</option>{groups.map(g=><option key={g} value={g}>{g}</option>)}</select></label>
      {visible.length === 0 && <p className="card-subtle" role="status">В этом разделе пока нет уроков к повторению.</p>}
      <div className="grid-2 spriki-lesson-list">
        {visible.map(lesson => <button key={lesson.id} type="button" className="card card-interactive spriki-lesson-card" style={{ display: 'grid', gap: 6, textAlign: 'left', minWidth: 0 }} onClick={()=>{setSelectedId(lesson.id);window.scrollTo({top:0,behavior:'instant'});}}>
          <span className="badge" style={{ justifySelf: 'start' }}>{lesson.group}</span>
          <strong style={{ fontSize: 15 }}>{lesson.title}</strong>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{lesson.goals.join(' · ')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: results[lesson.id] ? (results[lesson.id].score === lesson.questions.length ? 'var(--success)' : 'var(--warning)') : 'var(--accent)', fontSize: 12.5 }}>
            {results[lesson.id] ? <>{results[lesson.id].score === lesson.questions.length ? <CheckCircle2 size={14}/> : <RotateCcw size={14}/>} {results[lesson.id].score}/{results[lesson.id].possible} · {results[lesson.id].score < lesson.questions.length ? 'разобрать ошибки' : results[lesson.id].dueAt <= now ? 'к повторению' : 'проверка без ошибок'}</> : <>Открыть урок <ArrowRight size={14}/></>}
          </span>
        </button>)}
      </div>
      <details className="card-subtle"><summary>Методика и ориентиры курса</summary><p>Уроки и задачи написаны специально для Spriq. В основе — последовательность от правила и разобранного примера к самостоятельной практике и отложенному повторению.</p><ul style={{paddingLeft:20}}>{SOURCES[area].map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer" style={{color:'var(--accent)'}}>{label}</a></li>)}<li><a href="https://ies.ed.gov/ncee/wwc/PracticeGuide/1" target="_blank" rel="noreferrer" style={{color:'var(--accent)'}}>IES · руководство по эффективному обучению</a></li></ul></details>
    </>}
  </section>;
}
function shuffleOptions(lesson: SprikiLesson): number[][] {
  return lesson.questions.map(q=>{const order=q.options.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}return order;});
}
function LessonView({lesson,previous,onResult,onFinish,onNext}:{lesson:SprikiLesson;previous?:Result;onResult:(ok:boolean)=>void;onFinish:(score:number)=>void;onNext:()=>void}){
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const [optionOrder,setOptionOrder]=useState(()=>shuffleOptions(lesson));
  const [showExample,setShowExample]=useState(false);
  const [showTransfer,setShowTransfer]=useState(false);
  const [attemptedTransfer,setAttemptedTransfer]=useState(false);
  const [finished,setFinished]=useState(false);
  const completed = Object.keys(answers).length === lesson.questions.length;
  const score = lesson.questions.filter((q,i)=>answers[i]===q.correctIndex).length;
  return <div className="spriki-lesson-view" style={{display:'grid',gap:12,minWidth:0}}>
    <div className="card" style={{display:'grid',gap:10}}>
      <span className="badge badge-accent" style={{justifySelf:'start'}}>{lesson.group}</span>
      <h2 className="page-title" style={{margin:0}}>{lesson.title}</h2>
      <strong>После урока вы сможете:</strong>
      <ul style={{margin:'0 0 0 18px',padding:0}}>{lesson.goals.map(goal=><li key={goal}>{goal}</li>)}</ul>
      {previous && !finished && <div className="card-subtle">Прошлая проверка: {previous.score}/{previous.possible}. Сначала попробуйте самостоятельно вспомнить правило.</div>}
      <h3 className="section-title" style={{marginTop:8}}>Теория</h3>
      {lesson.theory.map((paragraph,i)=><p key={i} style={{margin:0,lineHeight:1.6}}>{paragraph}</p>)}
    </div>
    <div className="card" style={{display:'grid',gap:10}}>
      <h3 className="section-title" style={{margin:0}}>Разобранный пример</h3>
      <p style={{margin:0,fontWeight:600}}>{lesson.example}</p>
      <button type="button" className="btn btn-secondary btn-sm" aria-expanded={showExample} style={{justifySelf:'start'}} onClick={()=>setShowExample(v=>!v)}>{showExample?'Скрыть решение':'Сверить ход решения'}</button>
      {showExample&&<p className="card-subtle tools-reveal" style={{margin:0,lineHeight:1.65}}>{lesson.solution}</p>}
    </div>
    <div className="card" style={{display:'grid',gap:14}}>
      <h3 className="section-title" style={{margin:0}}>Самостоятельная практика</h3>
      {lesson.questions.map((q,qi)=><article className="spriki-question" key={qi} style={{display:'grid',gap:8}}>
        <strong>{qi+1}. {q.prompt}</strong>
        <div style={{display:'grid',gap:6}}>
          {optionOrder[qi].map(oi=><button key={oi} type="button" className="btn btn-secondary tools-answer-motion" data-answer-state={answers[qi]!==undefined?(answers[qi]===oi?(oi===q.correctIndex?'correct':'incorrect'):(oi===q.correctIndex?'reference':'idle')):'idle'} aria-pressed={answers[qi]===oi} disabled={answers[qi]!==undefined} style={{whiteSpace:'normal',height:'auto',textAlign:'left',justifyContent:'flex-start',background:answers[qi]!==undefined?(oi===q.correctIndex?'var(--success-soft)':answers[qi]===oi?'var(--danger-soft)':undefined):undefined}} onClick={()=>{setAnswers(prev=>({...prev,[qi]:oi}));onResult(oi===q.correctIndex);}}>
            {answers[qi]!==undefined && oi===q.correctIndex ? <CheckCircle2 className="tools-answer-icon" size={15}/> : answers[qi]===oi ? <XCircle className="tools-answer-icon" size={15}/> : null}{q.options[oi]}
          </button>)}
        </div>
        {answers[qi]!==undefined&&<p role="status" className="card-subtle tools-feedback" data-feedback={answers[qi]===q.correctIndex?'correct':'incorrect'} style={{margin:0}}>{answers[qi]===q.correctIndex?'Верно. ':'Пока неверно. '}{q.explanation}</p>}
      </article>)}
    </div>
    <div className="card" style={{display:'grid',gap:10}}>
      <h3 className="section-title" style={{margin:0}}>Перенос навыка</h3>
      <p style={{margin:0}}>{lesson.transfer.prompt}</p>
      <p style={{margin:0,fontSize:13,color:'var(--text-secondary)'}}>Решите в тетради или объясните вслух, затем сверяйтесь с образцом. Это самопроверка, а не автоматический балл.</p>
      <label style={{display:'flex',gap:8,alignItems:'flex-start'}}><input type="checkbox" checked={attemptedTransfer} onChange={e=>setAttemptedTransfer(e.target.checked)}/>Я самостоятельно попробовал(а) решить задачу</label>
      <button type="button" className="btn btn-secondary btn-sm" aria-expanded={showTransfer} style={{justifySelf:'start'}} onClick={()=>setShowTransfer(v=>!v)}>{showTransfer?'Скрыть образец':'Открыть образец'}</button>
      {showTransfer&&<p className="card-subtle tools-reveal" style={{margin:0}}>{lesson.transfer.solution}</p>}
      {!finished?<button type="button" className="btn btn-primary" disabled={!completed||!attemptedTransfer} onClick={()=>{onFinish(score);setFinished(true);}}>Завершить урок</button>:<>
        <div role="status" className="card-subtle tools-feedback" data-feedback={score===lesson.questions.length?'correct':'review'}><strong>Урок пройден · {score}/{lesson.questions.length}</strong><p style={{margin:'4px 0 0'}}>{score===lesson.questions.length?'Рекомендуется отложенное повторение, чтобы закрепить навык.':'Повторите правило и ошибки перед следующим занятием.'}</p></div>
        <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
          <button type="button" className="btn btn-primary" onClick={onNext}>Следующий урок <ArrowRight size={14}/></button>
          <button type="button" className="btn btn-secondary" onClick={()=>{setAnswers({});setOptionOrder(shuffleOptions(lesson));setFinished(false);setShowTransfer(false);setAttemptedTransfer(false);setShowExample(false);}}><RotateCcw size={14}/> Повторить урок</button>
        </div>
      </>}
    </div>
  </div>;
}
