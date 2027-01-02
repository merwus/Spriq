import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, ArrowUp, BookOpen, Check, ChevronDown, Compass, ListChecks, Search, Sparkles, Target } from 'lucide-react';
import type { InterviewTrack } from '../../data/interviewCatalog';
import type { AnalyzedVacancy } from '../../services/interviewAnalyzer';
import { buildInterviewRoadmap, matchPublishedInterviewCourses, readRoadmapProgress, saveRoadmapProgress, type InterviewCourseRecommendation, type InterviewCourseTarget } from '../../services/interviewRoadmap';
import { fetchCourses } from '../../services/customCoursesApi';
import './interviewRoadmap.css';

interface InterviewRoadmapProps {
  track: InterviewTrack;
  plan?: AnalyzedVacancy | null;
  learnerScope?: string;
  extra?:ReactNode;
  onGoToRound?:()=>void;
  onOpenCourse?: (target: InterviewCourseTarget) => void;
}

export function InterviewRoadmap({ track, plan, learnerScope='guest', onOpenCourse, extra, onGoToRound }: InterviewRoadmapProps) {
  // The key changes across role/vacancy/account; never reuse checks across scopes.
  const key=learnerScope+'|'+track.id;
  return <RoadmapBody key={key} track={track} plan={plan} learnerScope={learnerScope} onOpenCourse={onOpenCourse} extra={extra} onGoToRound={onGoToRound}/>;
}
function RoadmapBody({track,plan,learnerScope='guest',onOpenCourse,extra,onGoToRound}:InterviewRoadmapProps) {
  const stages=buildInterviewRoadmap(track,plan);
  const [done,setDone]=useState<string[]>(()=>readRoadmapProgress(learnerScope)[track.id]??[]);
  const [legacyCount]=useState(()=>readRoadmapProgress(learnerScope,true)[track.id]?.length??0);
  const [expanded,setExpanded]=useState(()=>stages.find(stage=>!done.includes(stage.id))?.id??stages[0]?.id);
  const [published,setPublished]=useState<InterviewCourseRecommendation[]>([]);
  const [lookup,setLookup]=useState<'idle'|'loading'|'ready'|'error'>('idle');
  const controller=useRef<AbortController|null>(null);
  const roadmapRef=useRef<HTMLElement|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const priority=new Map((plan?.aiRoadmap??[]).map((p,i)=>[p.stageId,{...p,rank:i+1}]));
  if(!stages.length)return null;
  const completed=stages.filter(s=>done.includes(s.id)).length;
  const tierLabel=(s:typeof stages[number])=>s.optionalInVacancy?'Необязательно по вакансии':s.tier==='role-specific'?(plan?'Указано в вакансии':'Если требует вакансия'):s.tier==='advanced'?'Углубление':'Основа';
  const core=stages.filter(s=>!s.tier||s.tier==='core');
  const coreDone=core.filter(s=>done.includes(s.id)).length;
  const nextStage=core.find(s=>!done.includes(s.id))??stages.find(s=>!done.includes(s.id));
  const hasExtras=core.length>0&&core.length<stages.length;
  const selected=stages.find(s=>s.id===expanded)?.id??stages[0].id;
  function mobileMap(){const el=roadmapRef.current;return !!el&&el.clientWidth-parseFloat(getComputedStyle(el).paddingLeft)-parseFloat(getComputedStyle(el).paddingRight)<=620;}
  function scrollTarget(target:HTMLElement|undefined|null){
    if(!target)return;
    const motion=document.documentElement.dataset.motion;
    const reduced=motion==='reduced'||(!motion&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    target.focus({preventScroll:true});target.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  function selectStage(id:string,focusNext=false){setExpanded(id);
    requestAnimationFrame(()=>{
      const node=roadmapRef.current?.querySelector<HTMLElement>(`[data-roadmap-stage="${CSS.escape(id)}"]`);
      if(mobileMap())scrollTarget(node?.querySelector<HTMLElement>('.interview-roadmap-detail-heading h3'));
      else if(focusNext)node?.querySelector<HTMLElement>('.interview-roadmap-expand')?.focus();
    });
  }
  function backToStage(id:string){scrollTarget(roadmapRef.current?.querySelector<HTMLElement>(`[data-roadmap-stage="${CSS.escape(id)}"] .interview-roadmap-expand`));}
  function toggle(id:string){
    const next=done.includes(id)?done.filter(s=>s!==id):[...done,id];
    setDone(next);saveRoadmapProgress(learnerScope,track.id,next);
  }
  async function findPublished(){
    controller.current?.abort();
    const op=new AbortController();controller.current=op;setLookup('loading');
    try{
      // Fetch only the public catalog, never private drafts or full vacancy text.
      const list=await fetchCourses('public',undefined,op.signal);
      if(op.signal.aborted||controller.current!==op)return;
      setPublished(matchPublishedInterviewCourses(list,stages));setLookup('ready');
    }catch{if(!op.signal.aborted&&controller.current===op)setLookup('error');}
    finally{if(controller.current===op)controller.current=null;}
  }
  function courseCard(r:InterviewCourseRecommendation,priorityCourse=false){
    return <li key={r.id} className="interview-roadmap-course">
      <div><strong>{r.title}</strong><small>{r.target.kind==='custom'?'Программа сообщества · ':''}{r.description}{priorityCourse?' · приоритет по вакансии':''}</small></div>
      {onOpenCourse&&<button type="button" className="btn btn-ghost btn-sm interview-roadmap-course-open" aria-label={'Открыть курс: '+r.title} data-testid="roadmap-open-course"
        data-target-kind={r.target.kind} data-course-id={r.target.kind==='custom'?r.target.courseId:r.target.topicId??r.target.csSection??r.target.digitalCourse??r.target.languageId}
        onClick={()=>onOpenCourse(r.target)}><span>Открыть</span> <ArrowUpRight size={14} aria-hidden="true"/></button>}
    </li>;
  }
  return <section ref={roadmapRef} className="interview-roadmap card" aria-label="Маршрут подготовки к интервью" data-testid="interview-roadmap">
    <div className="interview-roadmap-heading">
      <div className="interview-roadmap-title"><span className="interview-roadmap-symbol"><Compass size={27} strokeWidth={1.6} aria-hidden="true"/></span><div>
        <span className="tools-eyebrow">Дорожная карта подготовки</span><h2>{track.title}</h2>
      </div></div>
      <div className="interview-roadmap-meter">
        <span className="interview-roadmap-meter-label">{hasExtras?'Основа пройдена':'Ваш прогресс'} <strong aria-live="polite">{hasExtras?coreDone:completed}<small> / {hasExtras?core.length:stages.length}</small></strong></span>
        <progress className="interview-roadmap-progress" value={hasExtras?coreDone:completed} max={hasExtras?core.length:stages.length} aria-label={hasExtras?"Отмеченные базовые этапы":"Отмеченные этапы подготовки"}/>
      </div>
    </div>
    <div className="interview-roadmap-intro-row"><p className="interview-roadmap-intro">Идите от базовых навыков к рабочим задачам. Откройте этап, изучите темы и подтвердите знания практикой.</p>{onGoToRound&&<button type="button" className="interview-roadmap-jump" data-testid="roadmap-go-to-round" onClick={onGoToRound}>К настройке раунда <ArrowDown size={14} aria-hidden="true"/></button>}</div>
    {nextStage&&nextStage.id!==selected&&<button type="button" className="interview-roadmap-resume" onClick={()=>selectStage(nextStage.id,true)}><span><small>Продолжить подготовку</small><strong>{nextStage.title}</strong></span><ArrowRight size={17} aria-hidden="true"/></button>}
    {legacyCount>0&&<p className="interview-roadmap-intro">Маршрут расширен. Прежние отметки ({legacyCount}) остаются в резервной копии данных; новые темы нужно отметить отдельно.</p>}
    {hasExtras&&<div className="interview-roadmap-legend"><span><i/> Основа для роли</span>{stages.some(s=>s.tier==='role-specific')&&<span><i className="role-specific"/> По требованиям вакансии</span>}{stages.some(s=>s.tier==='advanced')&&<span><i className="advanced"/> Углубление</span>}</div>}
    {plan&&(priority.size>0||plan.aiRoadmapCoverage==='selected-source-excerpts')&&<div className="interview-roadmap-ai" data-testid="interview-roadmap-ai"><Sparkles size={16} aria-hidden="true"/><div><strong>{priority.size>0?(plan.aiRoadmapMethod==='evidence-linked'?'Qwen связал требования вакансии с учебным маршрутом':'Qwen выделил приоритеты по вакансии'):'Как уточнялся маршрут'}</strong>{priority.size>0&&<p>У выбранных этапов отмечены точные фрагменты вакансии и подходящие материалы. Базовые знания и порядок изучения сохранены.</p>}{plan.aiRoadmapCoverage==='selected-source-excerpts'&&<small>Qwen получил выбранные релевантные фрагменты; полное описание обработано локальными правилами.</small>}{!!plan.aiFocuses?.length&&<details className="interview-roadmap-ai-focus"><summary>Что выделил Qwen в требованиях ({plan.aiFocuses.length})</summary><ul>{plan.aiFocuses.map((f,i)=><li key={f.start+':'+i}><strong>{{knowledge:'Знания',practice:'Рабочая практика',experience:'Опыт',optional:'Дополнительный навык'}[f.kind]}</strong><p>{f.excerpt}</p></li>)}</ul><small>Это интерпретация описания моделью, а не требования, подтверждённые работодателем.</small></details>}</div></div>}
    <ol className="interview-roadmap-steps" role="list" style={{'--stage-count':stages.length} as CSSProperties}>
      {stages.map((s,i)=>{
        const isOpen=selected===s.id, p=priority.get(s.id), isDone=done.includes(s.id);
        return <li key={s.id} role="listitem" className={'interview-roadmap-step tier-'+(s.tier??'core')+(isDone?' is-done':'')+(isOpen?' is-active':'')} data-roadmap-stage={s.id} style={{'--stage-row':i+1} as CSSProperties}>
          <div className="interview-roadmap-step-head">
            <button type="button" className="interview-roadmap-expand" aria-expanded={isOpen} aria-controls={'roadmap-detail-'+i} onClick={()=>selectStage(s.id)}>
              <span className="interview-roadmap-node" aria-hidden="true">{isDone?<Check size={17} strokeWidth={2.5}/>:String(i+1).padStart(2,'0')}</span>
              <span className="interview-roadmap-step-name"><strong>{s.title}</strong><small>{isDone?'Выполнено':tierLabel(s)}{p?' · приоритет '+p.rank:''}</small><small className="interview-roadmap-step-summary">{s.tags.slice(0,3).join(' · ')}</small></span>
              <ArrowRight size={16} className="interview-roadmap-step-arrow" aria-hidden="true"/>
            </button>
          </div>
          {isOpen&&<div id={'roadmap-detail-'+i} className="interview-roadmap-stage-body" key={s.id}>
            <div className="interview-roadmap-detail-heading"><div><span className="tools-eyebrow">Этап {i+1} из {stages.length} · {tierLabel(s)}</span><h3 tabIndex={-1}>{s.title}</h3></div>{isDone&&<span className="interview-roadmap-complete"><Check size={14}/> Готово</span>}</div>
            <button type="button" className="interview-roadmap-back-map" onClick={()=>backToStage(s.id)}><ArrowUp size={14} aria-hidden="true"/> К карте этапов</button>
            {p&&<aside className="interview-roadmap-evidence"><strong>Почему важно для вакансии</strong><p>{p.excerpt}</p><small>{p.sourceLocation}</small></aside>}
            {s.outcome&&<p className="interview-roadmap-outcome"><strong>Результат:</strong> {s.outcome}</p>}
            <div className="interview-roadmap-learn"><h3><BookOpen size={16} aria-hidden="true"/> Что нужно знать</h3><ul>{s.knowledge.map((k,j)=><li key={j}>{k}</li>)}</ul></div>
            <div className="interview-roadmap-practice"><h3><ListChecks size={17} aria-hidden="true"/> Что сделать</h3><p>{s.practice}</p><div className="interview-roadmap-check"><Target size={17} aria-hidden="true"/><div><strong>Готов, если…</strong><p>{s.check}</p></div></div></div>
            {s.recommendations.length>0?<div><h3>Подходящие курсы SPRIQ</h3><ul className="interview-roadmap-courses">{s.recommendations.map((r,j)=>courseCard(r,p?.courseIndex===j+1))}</ul></div>:
              <p className="interview-roadmap-limit">Отдельного курса SPRIQ по этому этапу пока нет. Используйте темы выше и практику; для внешних инструментов может потребоваться их документация.</p>}
            {!!s.externalResources?.length&&<details className="interview-roadmap-materials interview-roadmap-external"><summary>Официальная документация и учебные материалы ({s.externalResources.length})</summary><ul>{s.externalResources.filter(r=>r.url.startsWith('https://')).map(r=><li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title} <ArrowUpRight size={13} aria-hidden="true"/></a></li>)}</ul><small>Внешние ресурсы, не курсы SPRIQ.</small></details>}
            {s.relatedQuestions.length>0&&<details className="interview-roadmap-materials">
              <summary>Вопросы из готового банка ({s.relatedQuestions.length})</summary>
              {s.relatedQuestions.map((q,j)=><div className="interview-roadmap-question" key={q.id}>
                {p?.questionIndex===j+1&&<span className="badge badge-accent">Приоритет по вакансии</span>}
                <strong>{q.prompt}</strong>
                <details><summary>Разобрать ответ</summary>
                  {q.type==='single'?<p>Верный ответ: {q.options[q.correctIndex]}</p>:q.type==='multi'?<p>Верные варианты: {q.correctIndices.map(k=>q.options[k]).join('; ')}</p>:q.type==='matching'?<ul>{q.pairs.map(row=><li key={row.left}>{row.left} → {row.right}</li>)}</ul>:q.type==='ordering'?<ol>{q.orderedItems.map(x=><li key={x}>{x}</li>)}</ol>:q.type==='open'?<><p>{q.modelAnswer}</p><ul>{q.rubric.map((r,k)=><li key={k}>{r}</li>)}</ul></>:<p>Подсказка: {q.hint}</p>}
                  <p>{q.explanation}</p>
                </details>
              </div>)}
            </details>}
            <div className="interview-roadmap-completion-row"><label className="interview-roadmap-done"><input type="checkbox" checked={isDone} aria-label={'Отметить этап: '+s.title} onChange={()=>toggle(s.id)}/><span>{isDone?'Этап выполнен':'Отметить этап выполненным'}</span></label>{isDone&&i+1<stages.length&&<button type="button" className="btn btn-ghost btn-sm interview-roadmap-next" onClick={()=>selectStage(stages[i+1].id,true)}>Следующий этап <ArrowRight size={14}/></button>}</div>
          </div>}
        </li>;
      })}
    </ol>
    <div className="interview-roadmap-extras">
      {extra}
      <details className="interview-roadmap-published">
        <summary><Search size={17} aria-hidden="true"/><span><strong>Найти больше учебных материалов</strong><small>Подходящие публичные курсы сообщества</small></span><ChevronDown size={16} aria-hidden="true"/></summary>
        <div className="interview-roadmap-published-body">
          <button type="button" className="btn btn-secondary btn-sm" disabled={lookup==='loading'} onClick={()=>void findPublished()}><Search size={14} aria-hidden="true"/>{lookup==='loading'?'Ищем…':'Найти программы'}</button>
          {lookup==='ready'&&<div className="interview-roadmap-published-result">{published.length>0?<ul className="interview-roadmap-courses">{published.map(r=>courseCard(r))}</ul>:<p role="status">Дополнительных подходящих публичных программ пока не найдено.</p>}</div>}
          {lookup==='error'&&<p role="status">Каталог сервера недоступен. Встроенные рекомендации выше работают без него.</p>}
        </div>
      </details>
      <p className="interview-roadmap-footnote">Отметки сохраняются на устройстве и отражают вашу самооценку, не экзаменационный балл.</p>
    </div>
  </section>;
}
