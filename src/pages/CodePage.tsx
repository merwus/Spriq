import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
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

export function CodePage({ solvedIds, onSolve }: CodePageProps) {
  const [langId, setLangId] = useState<ProgLangId>('python');
  const language = useMemo(
    () => PROGRAMMING_LANGUAGES.find((l) => l.id === langId) ?? PROGRAMMING_LANGUAGES[0],
    [langId],
  );

  const [topicId, setTopicId] = useState<string>(PROGRAMMING_LANGUAGES[0].topics[0].id);
  const topic = useMemo(
    () => language.topics.find((t) => t.id === topicId) ?? language.topics[0],
    [language, topicId],
  );

  const [code, setCode] = useState<string>(topic.starterCode);
  const [taskPrompt, setTaskPrompt] = useState<string>(topic.taskPrompt);
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [feedback, setFeedback] = useState<string>('');
  const [sqlResult, setSqlResult] = useState<SqlRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Пошаговая подсказка ИИ
  const [hintStep, setHintStep] = useState(0);
  const [hintTotal, setHintTotal] = useState<number | null>(null);
  const [hintNote, setHintNote] = useState<string>('');
  const [hintLoading, setHintLoading] = useState(false);

  const totalTopicsAll = useMemo(
    () => PROGRAMMING_LANGUAGES.reduce((acc, l) => acc + l.topics.length, 0),
    [],
  );

  function loadTopic(nextLangId: ProgLangId, nextTopicId: string) {
    const langObj =
      PROGRAMMING_LANGUAGES.find((l) => l.id === nextLangId) ?? PROGRAMMING_LANGUAGES[0];
    const tObj = langObj.topics.find((t) => t.id === nextTopicId) ?? langObj.topics[0];
    setLangId(langObj.id);
    setTopicId(tObj.id);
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
    setGenerating(true);
    const res = await requestGeneratedTask(language.name, topic);
    setTaskPrompt(res.prompt);
    setGenerating(false);
  }

  async function handleIncrementalHint() {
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Программирование</h1>
          <p className="page-subtitle">
            7 современных языков на базе открытых официальных курсов: теория, сразу практика,
            проверка ИИ и пошаговые подсказки прямо в редакторе до полного решения.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {language.id === 'sql' && (
            <span className="badge badge-info">
              <Database size={12} /> SQLite WASM
            </span>
          )}
          <span className="badge badge-accent tabular">
            Всего тем: {solvedIds.length} / {totalTopicsAll}
          </span>
        </div>
      </div>

      {/* Выбор языка (7 языков) */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {PROGRAMMING_LANGUAGES.map((lang) => {
          const done = lang.topics.filter((t) => solvedIds.includes(t.id)).length;
          const active = lang.id === language.id;
          return (
            <button
              key={lang.id}
              type="button"
              className={`btn btn-sm ${active ? 'btn-ink' : 'btn-secondary'}`}
              onClick={() => loadTopic(lang.id, lang.topics[0].id)}
            >
              {lang.shortName}
              <span className="mono" style={{ fontSize: 11, opacity: 0.75 }}>
                {done}/{lang.topics.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Открытый курс по выбранному языку */}
      <div className="card-subtle" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
          <div>
            <strong style={{ fontSize: 14.5 }}>{language.name}</strong>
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

      {/* Список тем курса */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {language.topics.map((t, idx) => {
          const isSolved = solvedIds.includes(t.id);
          const isActive = t.id === topic.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => loadTopic(language.id, t.id)}
            >
              <span className="mono" style={{ fontSize: 11 }}>
                {idx + 1}.
              </span>
              {t.title}
              {isSolved && (
                <CheckCircle2 size={13} color={isActive ? '#ffffff' : 'var(--success)'} />
              )}
            </button>
          );
        })}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Левая колонка: Теория */}
        <div className="card">
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="badge badge-accent">{language.name}</span>
            <span className="badge">{topic.level}</span>
            {solvedIds.includes(topic.id) && (
              <span className="badge badge-success">Пройдено</span>
            )}
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 10px' }}>{topic.title}</h2>

          <div className="card-subtle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 14 }}>
            <strong style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
              Теория
            </strong>
            {topic.theory}
          </div>

          <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
            Пример кода
          </div>
          <pre
            className="card-subtle mono"
            style={{
              fontSize: 12.5,
              lineHeight: 1.6,
              overflowX: 'auto',
              margin: '0 0 16px',
            }}
          >
            {topic.example}
          </pre>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Практическое задание</strong>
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
            <p style={{ fontSize: 14, lineHeight: 1.55, margin: 0 }}>{taskPrompt}</p>
          </div>
        </div>

        {/* Правая колонка: Редактор + Подсказки + Проверка */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
              solution.{language.fileExt}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => loadTopic(language.id, topic.id)}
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
              minHeight: 230,
              fontSize: 13,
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

          {/* Реальная таблица результата для SQL */}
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
                alignItems: 'flex-start',
                gap: 8,
                fontSize: 13.5,
              }}
            >
              <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0, marginTop: 1 }} />
              <div>{feedback}</div>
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
      </div>
    </div>
  );
}
