import './interviewVacancy.css';
import { useEffect, useRef, useState } from 'react';
import { Briefcase, CheckCircle2, Loader2, Pencil, Sparkles } from 'lucide-react';
import { InterviewRoadmap } from './InterviewRoadmap';
import type { InterviewCourseTarget } from '../../services/interviewRoadmap';
import { isAiRefusalError } from '../../services/aiRefusal';
import { analyzeCustomVacancy, type AnalyzedVacancy } from '../../services/interviewAnalyzer';

export interface VacancyScratch {title:string;description:string;result:AnalyzedVacancy|null}
export function InterviewVacancySetup({scratch,onConfigure,onToast,learnerScope,onOpenCourse,onGoToRound}:{scratch:{current:VacancyScratch};onConfigure:(plan:AnalyzedVacancy|null)=>void;onToast?:(message:string)=>void;learnerScope:string;onOpenCourse?:(target:InterviewCourseTarget)=>void;onGoToRound?:()=>void}) {
  const [jobTitle, setJobTitle] = useState(scratch.current.title);
  const [jobDesc, setJobDesc] = useState(scratch.current.description);
  const [analyzing, setAnalyzing] = useState(false);
  const [editing,setEditing]=useState(!scratch.current.result);
  const [analyzed, setAnalyzed] = useState<AnalyzedVacancy | null>(scratch.current.result);
  const [phase,setPhase]=useState<'prepare'|'model'|'validation'>('prepare');
  const [elapsed,setElapsed]=useState(0);
  const [failure,setFailure]=useState<{message:string;refused:boolean;fallback:AnalyzedVacancy|null}|null>(null);
  const [cancelled,setCancelled]=useState(false);
  const titleRef=useRef<HTMLInputElement>(null),statusRef=useRef<HTMLHeadingElement>(null),resultRef=useRef<HTMLHeadingElement>(null);
  const analyzeController=useRef<AbortController|null>(null);
  useEffect(()=>{scratch.current={title:jobTitle,description:jobDesc,result:analyzed};},[jobTitle,jobDesc,analyzed,scratch]);
  useEffect(()=>()=>{analyzeController.current?.abort();analyzeController.current=null;},[]);
  useEffect(()=>{
    if(!analyzing)return;
    const started=Date.now(); const timer=window.setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);
    return ()=>window.clearInterval(timer);
  },[analyzing]);
  function clearResult(){setAnalyzed(null);scratch.current={title:jobTitle,description:jobDesc,result:null};onConfigure(null);}
  function stopWaiting(){
    analyzeController.current?.abort();analyzeController.current=null;
    setAnalyzing(false);setEditing(true);setCancelled(true);setFailure(null);clearResult();
    requestAnimationFrame(()=>titleRef.current?.focus());
  }
  function changeVacancy(){
    analyzeController.current?.abort();analyzeController.current=null;setAnalyzing(false);
    clearResult();setFailure(null);setCancelled(false);
  }
  function showResult(result:AnalyzedVacancy){
    setFailure(null);setCancelled(false);setEditing(false);setAnalyzed(result);onConfigure(result);
    scratch.current={title:jobTitle,description:jobDesc,result};
    requestAnimationFrame(()=>resultRef.current?.focus());
  }
  async function handleAnalyze() {
    if(jobDesc.trim().length<10){onToast?.('Добавьте хотя бы пару строк описания вакансии');return;}
    if(analyzeController.current)return;
    const controller=new AbortController();analyzeController.current=controller;
    clearResult();setFailure(null);setCancelled(false);setElapsed(0);setPhase('prepare');setAnalyzing(true);setEditing(false);
    requestAnimationFrame(()=>statusRef.current?.focus());
    try {
      const res = await analyzeCustomVacancy(jobTitle,jobDesc,controller.signal,step=>{
        if(!controller.signal.aborted&&analyzeController.current===controller)setPhase(step);
      });
      if(controller.signal.aborted||analyzeController.current!==controller)return;
      if(res.aiEngine==='local-ai'&&res.aiRoadmap?.length){showResult(res);}
      else{
        setFailure({message:res.aiReason??'Не удалось получить подтверждённый план от Qwen.',refused:false,fallback:res.aiCanUseRuleFallback?res:null});setEditing(true);
      }
    } catch (error) {
      if(controller.signal.aborted||analyzeController.current!==controller)return;
      const refused=isAiRefusalError(error);
      setFailure({message:refused?error.message:'Не удалось получить ответ сервера. Повторите анализ.',refused,fallback:null});setEditing(true);
    } finally {
      if(analyzeController.current===controller){analyzeController.current=null;setAnalyzing(false);}
    }
  }

  return (
        <div className="ih-vacancy tools-panel-enter">
          {editing&&<div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Briefcase size={18} color="var(--accent)" />
              <strong style={{ fontSize: 16 }}>Подготовиться к своей вакансии</strong>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Название позиции
              <input
                className="input" maxLength={160} ref={titleRef}
                value={jobTitle} data-testid="interview-title"
                onChange={(e) => {changeVacancy();setJobTitle(e.target.value);}}
                placeholder="Например: Junior Python / FastAPI разработчик"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Требования, стек и обязанности
              <textarea
                className="textarea" maxLength={12000}
                style={{ minHeight: 150 }}
                value={jobDesc} data-testid="interview-description"
                onChange={(e) => {changeVacancy();setJobDesc(e.target.value);}}
                placeholder="Уверенный Python, PostgreSQL, SQL, Docker, REST API, опыт написания тестов, умение договариваться в команде..."
              />
            </label>

            <p className="learning-muted" style={{fontSize:12,margin:0}}>Уберите контакты и личные данные. Название, описание и отобранные учебные материалы передаются только серверу SPRIQ с локальной моделью Qwen; они не отправляются во внешние ИИ-сервисы. Оцениваемый набор остаётся из проверенного каталога.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end',gap:8,flexWrap:'wrap' }}>
              {(!failure||failure.refused)&&<button data-testid="interview-analyze"
                type="button"
                className="btn btn-primary"
                disabled={analyzing || jobDesc.trim().length < 10 || !!failure?.refused}
                onClick={() => void handleAnalyze()}
              >
                {analyzing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                Построить план с Qwen
              </button>}
            </div>
          </div>}

          {analyzing&&<section className="card ih-vacancy-pending" data-testid="interview-analysis-pending" aria-labelledby="interview-analysis-heading" aria-busy="true">
            <div className="ih-vacancy-status"><Loader2 className="spin" size={22} aria-hidden="true"/><div><h2 id="interview-analysis-heading" ref={statusRef} tabIndex={-1}>Qwen анализирует вакансию</h2><p aria-live="polite">{phase==='prepare'?'Подбираем материалы каталога для передачи модели.':phase==='model'?'Ждём ответ локальной модели: требования, приоритеты, подходящие уроки и задания.':'Проверяем ссылки на материалы и основания в тексте вакансии.'}</p></div></div>
            <ol className="ih-vacancy-progress"><li><span>{phase==='prepare'?'1':'✓'}</span> Подбор материалов</li><li aria-current={phase==='model'?'step':undefined}><span>{phase==='validation'?'✓':'2'}</span> Анализ Qwen</li><li aria-current={phase==='validation'?'step':undefined}><span>3</span> Проверка результата</li></ol>
            <p className="learning-muted">Время зависит от загрузки и мощности сервера. Потребуется до двух минут. <span aria-hidden="true">Прошло {elapsed} с.</span></p>
            <button type="button" className="btn btn-secondary btn-sm" data-testid="interview-analyze-cancel" onClick={stopWaiting}>Отменить ожидание</button>
          </section>}
          {cancelled&&<p className="learning-muted" role="status">Ожидание отменено. Описание осталось в форме. Серверный запрос, если уже начался, может завершиться самостоятельно.</p>}
          {failure&&<section className="card ih-vacancy-error" data-testid={failure.refused?'interview-ai-refused':'interview-analysis-error'} aria-label={failure.refused?'Запрос отклонён':'Qwen пока не подготовил план'}>
            <h2>{failure.refused?'Измените описание вакансии':'Qwen не подготовил подтверждённый план'}</h2><p role="alert" data-testid={failure.refused?undefined:'interview-ai-unavailable'}>{failure.message}</p>
            {failure.fallback&&<p>Альтернатива: готовый учебный маршрут по отбору из каталога, без анализа Qwen. Он не будет обозначен как ответ модели.</p>}
            {!failure.refused&&<div className="ih-actions"><button type="button" className="btn btn-primary" data-testid="interview-retry" onClick={()=>void handleAnalyze()}>Повторить анализ Qwen</button>{failure.fallback&&<button type="button" className="btn btn-secondary" data-testid="interview-rule-fallback" onClick={()=>showResult(failure.fallback!)}>Показать план без ИИ</button>}</div>}
          </section>}

          {analyzed && (
            <div className="ih-vacancy" data-testid="interview-analysis">
              {!editing&&<div className="card ih-vacancy-brief">
                <div><h2 ref={resultRef} tabIndex={-1}>{analyzed.aiRoadmap?.length?'План проверен · Qwen':'План без ИИ · правила каталога'}</h2><p>Грейд по описанию: <strong>{analyzed.seniority}</strong> · набор вопросов и оценка: локальные правила</p></div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={()=>setEditing(true)}><Pencil size={14} aria-hidden="true"/> Изменить описание</button>
              </div>}
              <InterviewRoadmap track={analyzed.assembledTrack} plan={analyzed} learnerScope={learnerScope} onOpenCourse={onOpenCourse} onGoToRound={onGoToRound}/>

              <details className="card ih-vacancy-insights">
                <summary>Навыки и дополнительные рекомендации</summary>
                <div style={{display:'grid',gap:12,paddingTop:12,minWidth:0}}>
              {Boolean(analyzed.matchedTracks?.length)&&<p className="learning-muted" style={{fontSize:13,margin:0}}><strong>Вопросы подобраны из направлений:</strong> {analyzed.matchedTracks?.join(', ')}.</p>}
              {analyzed.skills.length === 0 && <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>Не распознаны конкретные навыки. Добавьте инструменты или обязанности для более точного набора; пока предлагаются универсальные вопросы.</p>}
              {analyzed.skills.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {analyzed.skills.map((sk) => (
                    <span key={sk} className="badge badge-accent">{sk}{analyzed.optionalSkills?.includes(sk)?' · необязательно':''}</span>
                  ))}
                </div>
              )}

              <div>
                <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 6 }}>Чек-лист подготовки:</strong>
                <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {analyzed.checklist.map((item) => (
                    <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      <CheckCircle2 size={15} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {analyzed.aiEngine?(<section className="card-subtle" data-testid="interview-ai-advice" style={{display:'grid',gap:9,minWidth:0}}>
                <strong><Sparkles size={15} style={{verticalAlign:'middle',marginRight:5}}/> Дополнительная подготовка · локальный ИИ</strong>
                {analyzed.aiModel&&<span className="badge" data-testid="interview-ai-engine" style={{justifySelf:'start',overflowWrap:'anywhere'}}>{analyzed.aiModel}</span>}
                <p style={{fontSize:12.5,color:'var(--text-secondary)',margin:0}}>Это подсказки по фактическим фрагментам вакансии, не утверждение о вашем опыте. Открытые вопросы не входят в оцениваемый набор.</p>
                {Boolean(analyzed.aiRecommendations?.length)&&<ul style={{paddingLeft:20,margin:0,fontSize:13,lineHeight:1.55}}>{analyzed.aiRecommendations?.map((rec,i)=><li key={i}>{rec}</li>)}</ul>}
                {analyzed.aiSkills?.map((item,i)=><details key={'skill_'+i}><summary style={{cursor:'pointer',fontSize:13}}>{item.skill} · упомянуто в описании</summary><p style={{fontSize:12.5,margin:'5px 0',overflowWrap:'anywhere'}}>{item.excerpt} <small>({item.sourceLocation})</small></p></details>)}
                {analyzed.aiQuestions?.map((item,i)=><details key={'question_'+i} data-testid="interview-ai-question"><summary style={{cursor:'pointer',fontSize:13,fontWeight:650}}>{item.question}</summary><p style={{fontSize:12.5,margin:'5px 0',overflowWrap:'anywhere'}}>Основание в описании: {item.excerpt} <small>({item.sourceLocation})</small></p></details>)}
              </section>):<p className="learning-muted" data-testid="interview-ai-unavailable" style={{fontSize:12,margin:0}}>Этот маршрут открыт отдельно без анализа Qwen.</p>}
                </div>
              </details>
            </div>
          )}
        </div>
  );
}
