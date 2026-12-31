import '../learningTools.css';
import { StudyPlaybook } from '../components/StudyPlaybook';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { InterviewSessionRunner } from '../components/interview/InterviewSessionRunner';
import { INTERVIEW_TRACKS, type InterviewTrack } from '../data/interviewCatalog';
import {
  analyzeCustomVacancy,
  type AnalyzedVacancy,
} from '../services/interviewAnalyzer';

interface InterviewPageProps {
  onComplete: (scorePct: number, trackTitle: string) => void;
  onToast?: (msg: string) => void;
}

interface HistoryEntry {
  id: string;
  trackTitle: string;
  scorePct: number;
  date: string;
}

const HISTORY_KEY = 'spriq_interview_history_v1';

function loadHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((row): row is HistoryEntry => Boolean(row && typeof row.id === 'string' && typeof row.trackTitle === 'string' && typeof row.scorePct === 'number' && typeof row.date === 'string')) : [];
  } catch {
    return [];
  }
}

export function InterviewPage({ onComplete, onToast }: InterviewPageProps) {
  const [tab, setTab] = useState<'tracks' | 'custom'>('tracks');
  const [guide, setGuide] = useState<InterviewTrack | null>(null);
  const [activeTrack, setActiveTrack] = useState<InterviewTrack | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  // Своя вакансия
  const [jobTitle, setJobTitle] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState<AnalyzedVacancy | null>(null);
  const analyzeController=useRef<AbortController|null>(null);
  useEffect(()=>()=>{analyzeController.current?.abort();analyzeController.current=null;},[]);
  function cancelAnalyze(){
    analyzeController.current?.abort();analyzeController.current=null;
    setAnalyzing(false);
  }
  function changeVacancy(){
    cancelAnalyze();
    setAnalyzed(null);
  }

  if (activeTrack) {
    return (
      <InterviewSessionRunner
        track={activeTrack}
        onExit={() => { setActiveTrack(null); setGuide(null); }}
        onFinish={(scorePct, trackTitle) => {
          const entry: HistoryEntry = {
            id: `ih_${Date.now()}`,
            trackTitle,
            scorePct,
            date: new Date().toLocaleDateString('ru-RU'),
          };
          const next = [entry, ...history].slice(0, 12);
          setHistory(next);
          try {
            window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          onComplete(scorePct, trackTitle);
        }}
      />
    );
  }

  if (guide) {
    return <div className="tools-page interview-guide" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGuide(null)}>← К отраслям</button>
        <button type="button" className="btn btn-primary btn-sm" aria-label={'Начать тренировку: ' + guide.title} onClick={() => setActiveTrack(guide)}>Перейти к тренировке</button>
      </div>
      <StudyPlaybook courseId={guide.id} standalone />
    </div>;
  }

  async function handleAnalyze() {
    if (jobDesc.trim().length < 10) {
      onToast?.('Добавьте хотя бы пару строк описания вакансии');
      return;
    }
    if(analyzeController.current)return;
    const controller=new AbortController();analyzeController.current=controller;
    setAnalyzing(true);setAnalyzed(null);
    try {
      const res = await analyzeCustomVacancy(jobTitle, jobDesc, controller.signal);
      if(controller.signal.aborted||analyzeController.current!==controller)return;
      setAnalyzed(res);
      onToast?.('Выделено навыков: '+res.skills.length);
    } catch (err) {
      if(!controller.signal.aborted&&analyzeController.current===controller)onToast?.(err instanceof Error ? err.message : 'Не удалось разобрать вакансию. Повторите попытку.');
    } finally {
      if(analyzeController.current===controller){analyzeController.current=null;setAnalyzing(false);}
    }
  }

  return (
    <div className="tools-page interview-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="tools-eyebrow">Подготовка к карьере</span>
          <h1 className="page-title">Тренажёр собеседований</h1>
          <p className="page-subtitle">
            Шесть отраслей с тестами, сопоставлением, очерёдностью, STAR-кейсами и живыми задачами с кодом — плюс разбор любой своей вакансии.
          </p>
        </div>
        {history.length > 0 && (
          <span className="badge badge-accent tabular">
            Пройдено: {history.length} • последний: {history[0].scorePct}%
          </span>
        )}
      </div>

      <div className="segmented" style={{ width: 'fit-content' }}>
        <button type="button" className={`segmented-btn ${tab === 'tracks' ? 'active' : ''}`} aria-pressed={tab === 'tracks'} onClick={() => {cancelAnalyze();setTab('tracks');}}>
          Отрасли ({INTERVIEW_TRACKS.length})
        </button>
        <button type="button" className={`segmented-btn ${tab === 'custom' ? 'active' : ''}`} aria-pressed={tab === 'custom'} onClick={() => setTab('custom')}>
          Своя вакансия
        </button>
      </div>

      {tab === 'tracks' ? (
        <div className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 14 }}>
            {INTERVIEW_TRACKS.map((tr) => {
              const hasCode = tr.questions.some((q) => q.type === 'code');
              return (
                <div className="study-track-actions" key={tr.id}>
                <button
                  type="button"
                  className="card card-interactive tools-entry-card interview-track-card"
                  onClick={() => setActiveTrack(tr)}
                  style={{
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    borderTop: `1px solid var(--border)`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="badge mono" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}>
                      {tr.questions.length} заданий
                    </span>
                    {hasCode && <span className="badge badge-info">Live Code</span>}
                  </div>
                  <div>
                    <div style={{ fontSize: 17.5, fontWeight: 700 }}>{tr.title}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                      {tr.subtitle}
                    </div>
                  </div>
                  <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', fontSize: 13, fontWeight: 600, color: 'var(--accent)', alignItems: 'center', gap: 4 }}>
                    Начать тренировку <ArrowRight size={14} />
                  </div>
                </button>
                <button type="button" className="btn btn-secondary btn-sm" aria-label={'Учебный маршрут: ' + tr.title} onClick={() => setGuide(tr)}>Учебный маршрут · 4 урока</button>
                </div>
              );
            })}
          </div>

          {history.length > 0 && (
            <div className="card">
              <div className="section-title" style={{ marginBottom: 10 }}>Недавние попытки</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {history.slice(0, 6).map((h) => (
                  <span key={h.id} className="badge mono">
                    {h.trackTitle}: {h.scorePct}% ({h.date})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 780 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Briefcase size={18} color="var(--accent)" />
              <strong style={{ fontSize: 16 }}>Опишите интересующую вакансию</strong>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Название позиции
              <input
                className="input"
                value={jobTitle} data-testid="interview-title"
                onChange={(e) => {changeVacancy();setJobTitle(e.target.value);}}
                placeholder="Например: Junior Python / FastAPI разработчик"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Требования, стек и обязанности (можно вставить текст вакансии целиком)
              <textarea
                className="textarea"
                style={{ minHeight: 150 }}
                value={jobDesc} data-testid="interview-description"
                onChange={(e) => {changeVacancy();setJobDesc(e.target.value);}}
                placeholder="Уверенный Python, PostgreSQL, SQL, Docker, REST API, опыт написания тестов, умение договариваться в команде..."
              />
            </label>

            <p className="learning-muted" style={{fontSize:12,margin:0}}>Для разбора на локальный сервер SPRIQ отправляются только название и текст вакансии. Оцениваемый набор выбирается из готового каталога; дополнительные вопросы ИИ не влияют на баллы.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end',gap:8,flexWrap:'wrap' }}>
              {analyzing&&<button type="button" className="btn btn-ghost" onClick={cancelAnalyze}>Отменить анализ</button>}
              <button data-testid="interview-analyze"
                type="button"
                className="btn btn-primary"
                disabled={analyzing || jobDesc.trim().length < 10}
                onClick={() => void handleAnalyze()}
              >
                {analyzing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                {analyzing?'Анализируем описание…':'Составить план и вопросы'}
              </button>
            </div>
          </div>

          {analyzed && (
            <div className="card tools-reveal" data-testid="interview-analysis" style={{ display: 'flex', flexDirection: 'column', gap: 14, borderColor: 'var(--accent-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800 }}>{analyzed.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Грейд по описанию: <strong>{analyzed.seniority}</strong> • набор вопросов и оценка: локальные правила
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setActiveTrack(analyzed.assembledTrack)}
                >
                  Запустить собеседование ({analyzed.assembledTrack.questions.length}) <ArrowRight size={15} />
                </button>
              </div>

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
              </section>):<p className="learning-muted" data-testid="interview-ai-unavailable" style={{fontSize:12,margin:0}}>Дополнительные советы ИИ не получены. Готовый набор собеседования и чек-лист доступны по локальным правилам.{analyzed.aiReason?' '+analyzed.aiReason:''}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
