import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Database,
  ExternalLink,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  PROGRAMMING_LANGUAGES,
  TOTAL_PROG_TOPICS,
  type ProgLangId,
} from '../data/programmingCurriculum';
import {
  checkCodeWithAi,
  requestGeneratedTask,
  requestIncrementalHint,
} from '../services/codeApi';
import { runSqlTask, type SqlRunResult } from '../services/sqlRunner';

interface CodePageProps {
  solvedIds: string[];
  onSolve: (taskId: string) => void;
}

type TopicTab = 'theory' | 'practice';

export function CodePage({ solvedIds, onSolve }: CodePageProps) {
  const [langId, setLangId] = useState<ProgLangId>('python');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [topicTab, setTopicTab] = useState<TopicTab>('theory');
  const [search, setSearch] = useState('');

  const language = useMemo(
    () => PROGRAMMING_LANGUAGES.find((l) => l.id === langId) ?? PROGRAMMING_LANGUAGES[0],
    [langId],
  );

  const topic = useMemo(
    () => language.topics.find((t) => t.id === selectedTopicId) ?? null,
    [language, selectedTopicId],
  );

  const [code, setCode] = useState('');
  const [taskPrompt, setTaskPrompt] = useState('');
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [feedback, setFeedback] = useState('');
  const [sqlResult, setSqlResult] = useState<SqlRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Пошаговая подсказка ИИ
  const [hintStep, setHintStep] = useState(0);
  const [hintTotal, setHintTotal] = useState<number | null>(null);
  const [hintNote, setHintNote] = useState('');
  const [hintLoading, setHintLoading] = useState(false);

  const filteredTopics = useMemo(() => {
    if (!search.trim()) return language.topics;
    const q = search.trim().toLowerCase();
    return language.topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) || t.level.toLowerCase().includes(q),
    );
  }, [language.topics, search]);

  function openLanguage(nextLangId: ProgLangId) {
    setLangId(nextLangId);
    setSelectedTopicId(null);
    setSearch('');
    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
  }

  function openTopic(topicId: string) {
    const tObj = language.topics.find((t) => t.id === topicId);
    if (!tObj) return;
    setSelectedTopicId(tObj.id);
    setTopicTab('theory');
    setCode(tObj.starterCode);
    setTaskPrompt(tObj.taskPrompt);
    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
    setHintStep(0);
    setHintTotal(null);
    setHintNote('');
  }

  async function handleGenerateTask() {
    if (!topic) return;
    setGenerating(true);
    const res = await requestGeneratedTask(language.name, topic);
    setTaskPrompt(res.prompt);
    setGenerating(false);
  }

  async function handleIncrementalHint() {
    if (!topic) return;
    setHintLoading(true);
    const res = await requestIncrementalHint(language.name, code, topic, hintStep);
    setCode(res.nextCode);
    setHintStep(res.step);
    setHintTotal(res.totalSteps);
    setHintNote(res.note);
    setStatus('idle');
    setHintLoading(false);
  }

  async function handleCheck() {
    if (!topic) return;
    setRunning(true);
    setSqlResult(null);

    if (language.id === 'sql') {
      const sqlRes = await runSqlTask(code, topic.solutionCode);
      setSqlResult(sqlRes);
      setRunning(false);
      const passed = Boolean(sqlRes.ok && sqlRes.matchesExpected);
      setStatus(passed ? 'pass' : 'fail');
      setFeedback(
        passed
          ? `Отлично! SQL-запрос вернул верную таблицу. ${topic.expectedSummary}`
          : sqlRes.ok
            ? 'Запрос выполнился, но строки не совпадают с эталонным результатом. Нажмите «Подсказка» для следующего шага.'
            : `Ошибка SQL: ${sqlRes.error}`,
      );
      if (passed) onSolve(topic.id);
      return;
    }

    const res = await checkCodeWithAi(language.name, code, topic);
    setRunning(false);
    setStatus(res.passed ? 'pass' : 'fail');
    setFeedback(res.feedback);
    if (res.passed) onSolve(topic.id);
  }

  const solvedInLang = language.topics.filter((t) => solvedIds.includes(t.id)).length;
  const topicIndex = topic ? language.topics.findIndex((t) => t.id === topic.id) : -1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Программирование</h1>
          <p className="page-subtitle">
            7 современных языков на базе открытых курсов ({TOTAL_PROG_TOPICS} тем). Выберите язык,
            затем тему из списка и переключитесь между теорией и практикой.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {language.id === 'sql' && (
            <span className="badge badge-info">
              <Database size={12} /> SQLite WASM
            </span>
          )}
          <span className="badge badge-accent tabular">
            Пройдено: {solvedIds.length} / {TOTAL_PROG_TOPICS}
          </span>
        </div>
      </div>

      {/* Шаг 1: Выбор языка */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {PROGRAMMING_LANGUAGES.map((lang) => {
          const done = lang.topics.filter((t) => solvedIds.includes(t.id)).length;
          const active = lang.id === language.id;
          return (
            <button
              key={lang.id}
              type="button"
              className={`btn btn-sm ${active ? 'btn-ink' : 'btn-secondary'}`}
              onClick={() => openLanguage(lang.id)}
            >
              {lang.shortName}
              <span className="mono" style={{ fontSize: 11, opacity: 0.75 }}>
                {done}/{lang.topics.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Информация об открытом курсе */}
      <div className="card-subtle" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
          <div>
            <strong style={{ fontSize: 14.5 }}>
              {language.name} — {language.topics.length} тем
            </strong>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginLeft: 8 }}>
              {language.tagline}
            </span>
          </div>
          <a
            href={language.courseUrl}
            target="_blank"
            rel="noreferrer"
            className="badge badge-info"
            style={{ textDecoration: 'none' }}
          >
            <BookOpen size={11} /> {language.courseTitle} <ExternalLink size={10} />
          </a>
        </div>
        <div className="progress-track" style={{ marginTop: 8 }}>
          <div
            className="progress-fill"
            style={{
              width: `${Math.round((solvedInLang / language.topics.length) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Шаг 2: Выбор темы по списку */}
      {!topic && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              Список тем курса ({filteredTopics.length})
            </h2>
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="Поиск темы или уровня…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredTopics.map((t) => {
              const globalIdx = language.topics.findIndex((x) => x.id === t.id) + 1;
              const isSolved = solvedIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTopic(t.id)}
                  className="card-interactive"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '13px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${isSolved ? 'var(--success-border)' : 'var(--border)'}`,
                    background: isSolved ? 'var(--success-soft)' : 'var(--surface)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <span
                      className="mono"
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'var(--surface-subtle)',
                        fontSize: 12,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {globalIdx}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--text)' }}>
                        {t.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Теория + практика • {t.level}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {isSolved ? (
                      <span className="badge badge-success">
                        <CheckCircle2 size={12} /> Пройдено
                      </span>
                    ) : (
                      <span className="badge">{t.level}</span>
                    )}
                    <ArrowRight size={16} color="var(--text-muted)" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Шаг 3: Внутри выбранной темы — переключатель Теория / Практика */}
      {topic && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedTopicId(null)}
            >
              <ArrowLeft size={14} /> К списку тем
            </button>

            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'theory' ? 'active' : ''}`}
                onClick={() => setTopicTab('theory')}
              >
                <BookOpen size={14} /> Теория
              </button>
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'practice' ? 'active' : ''}`}
                onClick={() => setTopicTab('practice')}
              >
                <Code2 size={14} /> Практика
              </button>
            </div>
          </div>

          {topicTab === 'theory' && (
            <div className="card" style={{ maxWidth: 820 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span className="badge badge-accent mono">
                  Тема {topicIndex + 1} / {language.topics.length}
                </span>
                <span className="badge">{language.name}</span>
                <span className="badge">{topic.level}</span>
                {solvedIds.includes(topic.id) && (
                  <span className="badge badge-success">Пройдено</span>
                )}
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 14px' }}>{topic.title}</h2>

              <p style={{ fontSize: 15, lineHeight: 1.7, color: 'var(--text)', margin: '0 0 18px' }}>
                {topic.theory}
              </p>

              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
                Пример кода
              </div>
              <pre
                className="mono"
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  overflowX: 'auto',
                  margin: '0 0 22px',
                  padding: '16px 18px',
                  borderRadius: 'var(--radius-md)',
                  background: '#111315',
                  color: '#f3f4f6',
                }}
              >
                {topic.example}
              </pre>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <a
                  href={language.courseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Подробнее в курсе <ExternalLink size={13} />
                </a>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setTopicTab('practice')}
                >
                  Перейти к практике <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {topicTab === 'practice' && (
            <div className="card" style={{ maxWidth: 860 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="badge badge-accent">{language.name}</span>
                  <strong>{topic.title}</strong>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleGenerateTask()}
                  disabled={generating}
                >
                  {generating ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                  Новое задание
                </button>
              </div>

              <div className="card-subtle" style={{ fontSize: 14.5, lineHeight: 1.55, marginBottom: 14 }}>
                <strong>Задание:</strong> {taskPrompt}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                  solution.{language.fileExt}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCode(topic.starterCode);
                    setStatus('idle');
                    setFeedback('');
                    setSqlResult(null);
                    setHintStep(0);
                    setHintTotal(null);
                    setHintNote('');
                  }}
                >
                  <RotateCcw size={13} /> Сбросить
                </button>
              </div>

              <textarea
                className="textarea mono"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (status !== 'idle') setStatus('idle');
                }}
                spellCheck={false}
                style={{
                  minHeight: 240,
                  fontSize: 13.5,
                  lineHeight: 1.6,
                  background: '#111315',
                  color: '#f3f4f6',
                  borderColor: '#252a32',
                }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleIncrementalHint()}
                  disabled={hintLoading || status === 'pass'}
                >
                  {hintLoading ? <Loader2 size={14} className="spin" /> : <Lightbulb size={14} />}
                  Подсказка{hintTotal ? ` (${hintStep}/${hintTotal})` : ''}
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleCheck()}
                  disabled={running}
                >
                  {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  Проверить
                </button>
              </div>

              {hintNote && (
                <div
                  className="card-subtle"
                  style={{
                    marginTop: 12,
                    fontSize: 13,
                    borderColor: 'var(--warning-border)',
                    background: 'var(--warning-soft)',
                  }}
                >
                  <strong>Шаг {hintStep}:</strong> {hintNote}
                </div>
              )}

              {sqlResult && sqlResult.ok && sqlResult.columns.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
                    Результат SQLite ({sqlResult.rows.length} строк)
                  </div>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }} className="mono">
                      <thead>
                        <tr style={{ background: 'var(--surface-subtle)' }}>
                          {sqlResult.columns.map((col) => (
                            <th key={col} style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--border)' }}>
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlResult.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} style={{ padding: '7px 10px', borderBottom: rIdx === sqlResult.rows.length - 1 ? 'none' : '1px solid var(--border)' }}>
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {status === 'pass' && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--success-soft)',
                    border: '1px solid var(--success-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: 13.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={18} color="var(--success)" />
                    <span>{feedback}</span>
                  </div>
                  {topicIndex + 1 < language.topics.length && (
                    <button
                      type="button"
                      className="btn btn-ink btn-sm"
                      onClick={() => openTopic(language.topics[topicIndex + 1].id)}
                    >
                      Следующая тема <ArrowRight size={14} />
                    </button>
                  )}
                </div>
              )}

              {status === 'fail' && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--danger-soft)',
                    border: '1px solid var(--danger-border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    fontSize: 13.5,
                  }}
                >
                  <XCircle size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>{feedback}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
