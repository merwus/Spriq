import '../learningTools.css';
import './interviewHub.css';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock3, Headphones, History, ListChecks, RotateCcw } from 'lucide-react';
import { InterviewSessionRunner } from '../components/interview/InterviewSessionRunner';
import { InterviewRoadmap } from '../components/interview/InterviewRoadmap';
import type { AnalyzedVacancy } from '../services/interviewAnalyzer';
import type { InterviewCourseTarget } from '../services/interviewRoadmap';
import { InterviewVacancySetup, type VacancyScratch } from '../components/interview/InterviewVacancySetup';
import { InterviewPrepGuide } from '../components/interview/InterviewPrepGuide';
import { INTERVIEW_TRACKS, IT_INTERVIEW_SPECIALIZATIONS, type InterviewTrack } from '../data/interviewCatalog';
import { clearInterviewDraft, type InterviewSessionSummary } from '../services/interviewSession';
import { consumeInterviewReturn, readInterviewReturn, stashInterviewReturn } from '../services/interviewReturn';
import { composeRound, DEFAULT_ROUND, describeRound, estimateRound, FORMAT_LABELS, levelPool, loadHubPreferences, saveHubPreferences, loadActiveRound, loadAttempts, questionCount, restoreRound, storeActiveRound, storeAttempt, type InterviewLevel, type InterviewTaskKind, type RoundAttempt, type RoundMode, type RoundPlan, type RoundPointer } from '../services/interviewPlanner';

interface InterviewPageProps {
  onComplete: (scorePct:number|null, trackTitle:string)=>void;
  onToast?: (message:string)=>void;
  learnerScope?:string;
  initialSpecialization?:string|null;
  onOpenRecommendedCourse?:(target:InterviewCourseTarget)=>void;
  onConsumeSpecialization?:()=>void;
}
const CATALOG=[...INTERVIEW_TRACKS,...IT_INTERVIEW_SPECIALIZATIONS];
const IT=INTERVIEW_TRACKS.find(t=>t.id==='it_backend')??INTERVIEW_TRACKS[0];
const DEFAULT_SPECIALIZATION='it_backend';
const LEVELS:InterviewLevel[]=['any','Junior','Middle','Senior'];
const levelNames:Record<InterviewLevel,string>={any:'Все уровни',Junior:'Junior',Middle:'Middle',Senior:'Senior'};
const TASK_KINDS: Array<[InterviewTaskKind,string]>=[['all','Все форматы'],['code','Лайвкодинг'],['workspace','Мини-IDE · несколько файлов'],['open','Развёрнутые ответы']];
const date=(v:number)=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(v);
const unique=(values:string[])=>[...new Set(values)];
type Session={pointer:RoundPointer;track:InterviewTrack};

/** A keyed boundary unmounts answers, vacancy text and old drafts on account switches, before rendering the new learner. */
export function InterviewPage(props:InterviewPageProps) {return <InterviewHub key={props.learnerScope??'guest'} {...props} />;}
function InterviewHub({learnerScope='guest',initialSpecialization,onConsumeSpecialization,onComplete,onToast,onOpenRecommendedCourse}:InterviewPageProps) {
  const [returned]=useState(()=>readInterviewReturn(learnerScope));
  useEffect(()=>{consumeInterviewReturn(learnerScope);},[learnerScope]);
  const [initial]=useState(()=>loadHubPreferences(learnerScope,CATALOG,INTERVIEW_TRACKS,IT.id));
  const [tab,setTab]=useState<'tracks'|'vacancy'>(returned?.tab??'tracks');
  const [roleId,setRoleId]=useState(returned?.roleId??initial.roleId);
  const [specialization,setSpecialization]=useState(()=>IT_INTERVIEW_SPECIALIZATIONS.some(t=>t.id===initialSpecialization)?initialSpecialization!:returned?.specialization??initial.specialization);
  // Vacancy input survives switching panels but is not written to local storage.
  const vacancyScratch=useRef<VacancyScratch>(returned?.scratch??{title:'',description:'',result:null});
  const [custom,setCustom]=useState<AnalyzedVacancy|null>(returned?.custom??null);
  const customIdentity=useRef<string|null>(custom?.assembledTrack.id??null);
  const [plan,setPlan]=useState<RoundPlan>(returned?.plan??initial.plan);
  const [mode,setMode]=useState<RoundMode>(returned?.mode??initial.mode);const [limit,setLimit]=useState(returned?.limit??initial.limit);
  const [active,setActive]=useState<Session|null>(null);
  const [pending,setPending]=useState<Session|null>(null);
  const [saved,setSaved]=useState(()=>loadActiveRound(learnerScope));
  const [history,setHistory]=useState(()=>loadAttempts(learnerScope));
  const [storageMsg,setStorageMsg]=useState('');
  const startRef=useRef<HTMLButtonElement>(null),discardCancel=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null),roundHeading=useRef<HTMLHeadingElement>(null);
  const requests=useRef<string|null>(null);
  const role=INTERVIEW_TRACKS.find(t=>t.id===roleId)??IT;
  const track=(tab==='vacancy'?custom?.assembledTrack:null)??(role.id===IT.id?IT_INTERVIEW_SPECIALIZATIONS.find(t=>t.id===specialization)??IT:role);
  const pool=levelPool(track,plan.level,plan.kind);const skills=unique(pool.map(q=>q.competency));
  const seen=new Set(history.filter(h=>h.trackId===track.id).flatMap(h=>h.questionIds));
  const round=composeRound(track,plan,seen);const competencies=unique(round.map(q=>q.competency));
  const savedTrack=saved?restoreRound(saved,CATALOG):null;
  const restoreFocus=(ref:{current:HTMLElement|null})=>requestAnimationFrame(()=>ref.current?.focus());

  useEffect(()=>{if(tab==='tracks')saveHubPreferences(learnerScope,{roleId,specialization,plan,mode,limit});},[tab,learnerScope,roleId,specialization,plan,mode,limit]);
  // Consume navigation as a one-shot intent, never as an instruction to start a timed test.
  useEffect(()=>{
    if(!initialSpecialization){requests.current=null;return;}
    if(requests.current===initialSpecialization)return;
    requests.current=initialSpecialization;
    if(initialSpecialization===IT.id||IT_INTERVIEW_SPECIALIZATIONS.some(t=>t.id===initialSpecialization)){
      setRoleId(IT.id);setSpecialization(initialSpecialization);setForm(null);setPlan({...DEFAULT_ROUND});setTab('tracks');setActive(null);setPending(null);requestAnimationFrame(()=>heading.current?.focus());
    }
    onConsumeSpecialization?.();
  },[initialSpecialization,onConsumeSpecialization]);
  useEffect(()=>{if(pending)discardCancel.current?.focus();},[pending]);
  function pickRole(value:string){setForm(null);setRoleId(value);setPlan(p=>({...p,level:'any',competency:'',kind:'all'}));}
  const openRecommendation=onOpenRecommendedCourse?(target:InterviewCourseTarget)=>{
    if(custom||tab==='vacancy')stashInterviewReturn(learnerScope,{tab,custom,roleId,specialization,plan,mode,limit,scratch:vacancyScratch.current});
    onOpenRecommendedCourse(target);
  }:undefined;
  function setForm(vacancy:AnalyzedVacancy|null){
    if(vacancy&&customIdentity.current!==vacancy.assembledTrack.id)setPlan({level:'any',competency:'',size:'all',kind:'all'});
    customIdentity.current=vacancy?.assembledTrack.id??null;setCustom(vacancy);
  }
  function changeTab(next:'tracks'|'vacancy'){
    if(tab===next)return;
    if(next==='vacancy')setForm(vacancyScratch.current.result);
    else {
      const preferences=loadHubPreferences(learnerScope,CATALOG,INTERVIEW_TRACKS,IT.id);
      setForm(null);setPlan(preferences.plan);setMode(preferences.mode);setLimit(preferences.limit);
    }
    setTab(next);
  }
  function revealRound(){
    const target=roundHeading.current;if(!target)return;
    const motion=document.documentElement.dataset.motion;
    const reduced=motion==='reduced'||(!motion&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    target.focus({preventScroll:true});target.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  function storageWarning(){setStorageMsg('Браузер не разрешил сохранение. Можно заниматься, но после закрытия вкладки прогресс может пропасть.');}
  function launch(session:Session){
    const previous=loadActiveRound(learnerScope)??saved;
    if(previous&&previous.sessionId!==session.pointer.sessionId)clearInterviewDraft(learnerScope,previous.sessionId);
    if(!storeActiveRound(learnerScope,session.pointer))storageWarning();
    setSaved(session.pointer);setActive(session);setPending(null);
  }
  function requestStart(t:InterviewTrack,m:RoundMode=mode,minutes=limit){
    if(!t.questions.length)return;
    const session={track:t,pointer:describeRound(t,m,minutes)};
    if(loadActiveRound(learnerScope)||saved){setPending(session);return;}launch(session);
  }
  function closeRunner(){setActive(null);if(!storageMsg)setSaved(loadActiveRound(learnerScope));restoreFocus(startRef);}
  function finish(scorePct:number|null,title:string,summary?:InterviewSessionSummary){
    if(!active)return;
    const {pointer:p}=active;
    const item:RoundAttempt={sessionId:p.sessionId,trackId:p.trackId,trackTitle:title,mode:p.mode,questionIds:p.questionIds,startedAt:p.startedAt,limitMinutes:p.limitMinutes,finishedAt:summary?.completedAt??Date.now(),correct:summary?.correct??0,checked:summary?.checked??0,manual:summary?.manual??0,skipped:summary?.skipped??0,unavailable:summary?.unavailable??0,scorePct,missedIds:summary?.missedQuestionIds??[]};
    if(!storeAttempt(learnerScope,item))storageWarning();
    setHistory(old=>[item,...old.filter(h=>h.sessionId!==p.sessionId)].slice(0,20));
    const current=loadActiveRound(learnerScope);
    if(!current||current.sessionId===p.sessionId){if(!storeActiveRound(learnerScope,null))storageWarning();setSaved(null);}else setSaved(current);
    onComplete(scorePct,title);
  }
  function retry(h:RoundAttempt,missed:boolean){const base=CATALOG.find(t=>t.id===h.trackId);if(!base)return;
    const ids=missed?h.missedIds:h.questionIds;const qs=ids.flatMap(id=>base.questions.find(q=>q.id===id)??[]);if(qs.length)requestStart({...base,questions:qs},'practice',0);
  }
  const replacement=pending&&<section className="card ih-notice" role="region" aria-label="Замена незавершённого раунда" data-testid="interview-replace">
    <div><h2>Заменить незавершённый раунд?</h2><p>Его черновик будет удалён. Завершённые попытки останутся в истории.</p></div>
    <div className="ih-actions"><button ref={discardCancel} className="btn btn-secondary" type="button" onClick={()=>{setPending(null);restoreFocus(startRef);}}>Оставить черновик</button>
      <button className="btn btn-primary" type="button" onClick={()=>launch(pending)}>Заменить и начать</button></div>
  </section>;

  if(active)return <><InterviewSessionRunner key={active.pointer.sessionId} track={active.track} mode={active.pointer.mode} sessionId={active.pointer.sessionId} learnerScope={learnerScope} timeLimitMinutes={active.pointer.limitMinutes||undefined} onExit={closeRunner} onFinish={finish}/>{storageMsg&&<p role="status">{storageMsg}</p>}</>;
  return <section className="tools-page interview-page ih-page" aria-labelledby="interview-hub-title">
    <header className="ih-header"><span className="tools-eyebrow">Карьерная практика</span><h1 ref={heading} tabIndex={-1} id="interview-hub-title" className="page-title">Тренажёр собеседований</h1><p className="page-subtitle">Сначала разберитесь, что нужно знать. Затем проверьте себя в пробном собеседовании.</p></header>
    {storageMsg&&<p className="ih-notice" role="status">{storageMsg}</p>}
    {replacement??(saved&&<section className="card ih-resume" data-testid="interview-resume-panel"><div><span className="tools-eyebrow">Незавершённый раунд</span><h2>{saved.trackTitle}</h2><p>{saved.mode==='practice'?'Практика':'Репетиция'} · {questionCount(saved.questionIds.length)}{saved.limitMinutes>0?' · таймер продолжает идти':''}</p></div>
      {savedTrack?<button className="btn btn-primary" data-testid="interview-resume" type="button" onClick={()=>setActive({pointer:saved,track:savedTrack})}>Продолжить <ArrowRight size={16}/></button>:<p>Состав каталога изменился. Выберите новый раунд ниже.</p>}</section>)}
    <div className="segmented ih-tabs" aria-label="Источник вопросов"><button type="button" className={'segmented-btn '+(tab==='tracks'?'active':'')} aria-pressed={tab==='tracks'} onClick={()=>changeTab('tracks')}>По направлению</button><button type="button" className={'segmented-btn '+(tab==='vacancy'?'active':'')} aria-pressed={tab==='vacancy'} onClick={()=>changeTab('vacancy')}>Своя вакансия</button></div>
    {tab==='tracks'&&<div className="card ih-selection">
      <div className="ih-fields"><label>Отрасль<select className="input" data-testid="interview-role" value={role.id} onChange={e=>pickRole(e.target.value)}>{INTERVIEW_TRACKS.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
        {role.id===IT.id&&<label>Язык или специализация<select className="input" data-testid="interview-specialization" value={specialization} onChange={e=>{setSpecialization(e.target.value);setPlan(p=>({...p,level:'any',competency:'',kind:'all'}));}}><option value={DEFAULT_SPECIALIZATION}>Общая IT-подготовка</option>{IT_INTERVIEW_SPECIALIZATIONS.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}</div>
    </div>}
    {tab==='tracks'?<InterviewRoadmap track={track} learnerScope={learnerScope} onOpenCourse={openRecommendation} onGoToRound={revealRound} extra={<InterviewPrepGuide key={track.id} role={role} track={track}/>}/>:
      <InterviewVacancySetup scratch={vacancyScratch} onConfigure={setForm} onToast={onToast} learnerScope={learnerScope} onOpenCourse={openRecommendation} onGoToRound={revealRound}/>}
    {(tab==='tracks'||custom)&&<section className="ih-practice-section tools-panel-enter" aria-labelledby="interview-practice-title">
      <div className="ih-practice-heading"><span className="ih-icon"><ListChecks size={19}/></span><div><h2 ref={roundHeading} tabIndex={-1} id="interview-practice-title">Пробное собеседование</h2><p>Когда будете готовы, выберите режим. Можно начать с любого этапа подготовки.</p></div></div>
      <div className="ih-studio" data-testid="interview-setup" data-specialization={track.id}>
      <div className="card ih-controls">
        <h3>Настройка раунда</h3>
        <fieldset className="ih-modes"><legend>Формат раунда</legend>{(['practice','mock'] as const).map(m=><label key={m} className={m===mode?'selected':''}><input type="radio" name="interview-mode" value={m} checked={mode===m} onChange={()=>setMode(m)}/><span><b>{m==='practice'?'Практика':'Репетиция'}</b><small>{m==='practice'?'Разбор после ответа':'Разбор только в конце'}</small></span></label>)}</fieldset>
        <label className="ih-timer">Тип заданий<select className="input" data-testid="interview-task-kind" value={plan.kind??'all'} onChange={e=>{const kind=e.target.value as InterviewTaskKind;setPlan(p=>({...p,kind,competency:'',level:levelPool(track,p.level,kind).length?p.level:'any'}));}}>{TASK_KINDS.filter(([kind])=>levelPool(track,'any',kind).length>0).map(([kind,label])=><option key={kind} value={kind}>{kind==='code'&&!track.questions.some(q=>q.type==='code')?'Лайвкодинг · ручная проверка':label}</option>)}</select></label>
        <details className="ih-config"><summary>Уровень, длина и тема</summary><div className="ih-fields"><label>Уровень<select className="input" data-testid="interview-level" value={plan.level} onChange={e=>setPlan(p=>({...p,level:e.target.value as InterviewLevel,competency:''}))}>{LEVELS.filter(l=>l==='any'||levelPool(track,l,plan.kind).length>0).map(l=><option key={l} value={l}>{levelNames[l]}</option>)}</select></label>
        <label>Длина раунда<select className="input" data-testid="interview-length" value={plan.size} onChange={e=>setPlan(p=>({...p,size:e.target.value==='all'?'all':Number(e.target.value) as 3|6|10}))}><option value={3}>До 3 вопросов</option><option value={6}>До 6 вопросов</option><option value={10}>До 10 вопросов</option><option value="all">Все подходящие</option></select></label>
        <label className="ih-wide">Тема<select className="input" data-testid="interview-competency" value={plan.competency} onChange={e=>setPlan(p=>({...p,competency:e.target.value}))}><option value="">Разные навыки</option>{skills.map(s=><option key={s}>{s}</option>)}</select></label></div></details>
        {mode==='mock'&&<label className="ih-timer">Ограничение времени<select className="input" data-testid="interview-timer" value={limit} onChange={e=>setLimit(Number(e.target.value))}><option value={0}>Без таймера</option>{[10,25,45].map(n=><option value={n} key={n}>{n} мин · завершить автоматически</option>)}</select>{limit>0&&<small>Таймер идёт и при выходе. После истечения времени учитываются только отправленные ответы.</small>}</label>}
      </div>
      <aside className="card ih-preview" aria-label="Предпросмотр раунда"><span className="tools-eyebrow">Ваш раунд</span><div aria-live="polite" aria-atomic="true" data-testid="interview-preview"><h2>{track.title}</h2><p>{track.subtitle}</p>{!round.length&&<p role="status">Для выбранных фильтров нет вопросов. Измените тип задания, тему или уровень.</p>}<div className="ih-metrics"><span><ListChecks size={15}/>{questionCount(round.length)}</span><span><Clock3 size={15}/>{mode==='mock'&&limit?`Лимит ${limit} мин`:`Около ${estimateRound(round)} мин`}</span></div></div>
        <div className="ih-preview-bottom"><button ref={startRef} type="button" data-testid="interview-start" className={'btn '+(saved?'btn-secondary':'btn-primary')} disabled={!round.length||!!pending} onClick={()=>requestStart({...track,questions:round})}>{mode==='practice'?'Начать практику':'Начать репетицию'} <ArrowRight size={16}/></button>
        <details className="ih-coverage"><summary>Что будет в раунде</summary><p><b>Навыки:</b> {competencies.join('; ')}.</p><p><b>Задания:</b> {unique(round.map(q=>q.type==='open'&&q.manualCode?'код · ручная проверка':q.type==='code'&&q.workspace?'код в мини-IDE':FORMAT_LABELS[q.type])).join(', ')}.</p><p>В этом направлении {questionCount(track.questions.length)}. Набор учитывает выбранные фильтры и предыдущие раунды.</p></details></div>
      </aside>
    </div></section>}
    {history.length>0&&<details className="card ih-history" data-testid="interview-history"><summary><History size={17}/> Недавние раунды <span>{history.length}</span></summary><p>Последние 20 завершённых раундов этого профиля на устройстве. Процент относится только к проверенным автоматически ответам.</p><ol>{history.map(h=><li key={h.sessionId}><div><strong>{h.trackTitle}</strong><small>{date(h.finishedAt)} · {h.mode==='practice'?'Практика':'Репетиция'}</small><p>{h.checked?`Верно ${h.correct} из ${h.checked} проверенных`:'Нет автоматически проверенных ответов'}{h.manual?` · Самопроверка: ${h.manual}`:''}{h.skipped?` · Пропущено: ${h.skipped}`:''}{h.unavailable?` · Не проверено: ${h.unavailable}`:''}</p></div>{CATALOG.some(t=>t.id===h.trackId)&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>retry(h,h.missedIds.length>0)}><RotateCcw size={14}/>{h.missedIds.length?'Отработать ошибки':'Повторить раунд'}</button>}</li>)}</ol></details>}
    <p className="ih-footnote"><Headphones size={14}/> Отвечайте вслух или письменно. Микрофон не нужен. Черновики и история сохраняются на этом устройстве.</p>
  </section>;
}
