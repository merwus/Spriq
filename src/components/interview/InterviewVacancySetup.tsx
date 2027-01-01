import { useEffect, useRef, useState } from 'react';
import { Briefcase, CheckCircle2, Loader2, Pencil, Sparkles } from 'lucide-react';
import { InterviewRoadmap } from './InterviewRoadmap';
import type { InterviewCourseTarget } from '../../services/interviewRoadmap';
import { analyzeCustomVacancy, buildVacancyPlan, type AnalyzedVacancy } from '../../services/interviewAnalyzer';

export interface VacancyScratch {title:string;description:string;result:AnalyzedVacancy|null}
export function InterviewVacancySetup({scratch,onConfigure,onToast,learnerScope,onOpenCourse,onGoToRound}:{scratch:{current:VacancyScratch};onConfigure:(plan:AnalyzedVacancy|null)=>void;onToast?:(message:string)=>void;learnerScope:string;onOpenCourse?:(target:InterviewCourseTarget)=>void;onGoToRound?:()=>void}) {
  // Своя вакансия
  const [jobTitle, setJobTitle] = useState(scratch.current.title);
  const [jobDesc, setJobDesc] = useState(scratch.current.description);
  const [analyzing, setAnalyzing] = useState(false);
  const [editing,setEditing]=useState(!scratch.current.result);
  const [analyzed, setAnalyzed] = useState<AnalyzedVacancy | null>(scratch.current.result);
  useEffect(()=>{scratch.current={title:jobTitle,description:jobDesc,result:analyzed};},[jobTitle,jobDesc,analyzed,scratch]);
  const analyzeController=useRef<AbortController|null>(null);
  useEffect(()=>()=>{analyzeController.current?.abort();analyzeController.current=null;},[]);
  function cancelAnalyze(){
    analyzeController.current?.abort();analyzeController.current=null;
    setAnalyzing(false);
  }
  function changeVacancy(){
    cancelAnalyze();
    setAnalyzed(null);onConfigure(null);
  }

  async function handleAnalyze() {
    if (jobDesc.trim().length < 10) {
      onToast?.('Добавьте хотя бы пару строк описания вакансии');
      return;
    }
    if(analyzeController.current)return;
    const controller=new AbortController();analyzeController.current=controller;
    setAnalyzing(true);setEditing(false);
    const local=buildVacancyPlan(jobTitle,jobDesc);setAnalyzed(local);onConfigure(local);
    try {
      const res = await analyzeCustomVacancy(jobTitle, jobDesc, controller.signal);
      if(controller.signal.aborted||analyzeController.current!==controller)return;
      setAnalyzed(res);onConfigure(res);
      onToast?.('Выделено навыков: '+res.skills.length);
    } catch (err) {
      if(!controller.signal.aborted&&analyzeController.current===controller)onToast?.(err instanceof Error ? err.message : 'Не удалось разобрать вакансию. Повторите попытку.');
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
                className="input" maxLength={160}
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

            <p className="learning-muted" style={{fontSize:12,margin:0}}>Уберите контакты и личные данные. На сервер SPRIQ отправятся только название и описание. Оцениваемый набор выбирается из готового каталога; дополнительные вопросы ИИ не влияют на баллы.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end',gap:8,flexWrap:'wrap' }}>
              {analyzing&&<button type="button" className="btn btn-ghost" onClick={cancelAnalyze}>Не ждать подсказок</button>}
              <button data-testid="interview-analyze"
                type="button"
                className="btn btn-primary"
                disabled={analyzing || jobDesc.trim().length < 10}
                onClick={() => void handleAnalyze()}
              >
                {analyzing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                {analyzing?'Уточняем подсказки…':'Составить маршрут'}
              </button>
            </div>
          </div>}

          {analyzed && (
            <div className="ih-vacancy" data-testid="interview-analysis">
              {!editing&&<div className="card ih-vacancy-brief">
                <div><h2>Ваша вакансия</h2><p>Грейд по описанию: <strong>{analyzed.seniority}</strong> · набор вопросов и оценка: локальные правила</p></div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={()=>setEditing(true)}><Pencil size={14} aria-hidden="true"/> Изменить описание</button>
              </div>}
              <InterviewRoadmap track={analyzed.assembledTrack} plan={analyzed} learnerScope={learnerScope} onOpenCourse={onOpenCourse} onGoToRound={onGoToRound}/>
              {analyzing&&<div className="ih-vacancy-status" role="status"><Loader2 size={16} className="spin" aria-hidden="true"/><span>Маршрут готов. Qwen уточняет приоритеты, можно уже изучать темы.</span><button type="button" className="btn btn-ghost btn-sm" onClick={cancelAnalyze}>Не ждать подсказок</button></div>}
              <details className="card ih-vacancy-insights">
                <summary>Навыки и дополнительные рекомендации</summary>
                <div style={{display:'grid',gap:12,paddingTop:12,minWidth:0}}>
              {Boolean(analyzed.matchedTracks?.length)&&<p className="learning-muted" style={{fontSize:13,margin:0}}><strong>Вопросы подобраны из направлений:</strong> {analyzed.matchedTracks?.join(', ')}.</p>}
              {analyzed.skills.length === 0 && <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>Не распознаны конкретные навыки. Добавьте инструменты или обязанности для более точного набора; пока предлагаются универсальные вопросы.</p>}
              {analyzed.skills.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {analyzed.skills.map((sk) => (
                    <span key={sk} className="badge badge-accent">{sk}</span>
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
              </section>):analyzing?<p className="learning-muted" role="status">План готов. Можно начинать, пока локальный помощник ищет дополнительные примеры.</p>:<p className="learning-muted" data-testid="interview-ai-unavailable" style={{fontSize:12,margin:0}}>Дополнительные советы ИИ не получены. Готовый набор собеседования и чек-лист доступны по локальным правилам.{analyzed.aiReason?' '+analyzed.aiReason:''}</p>}
                </div>
              </details>
            </div>
          )}
        </div>
  );
}
