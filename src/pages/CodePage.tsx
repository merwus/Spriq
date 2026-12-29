import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Eye,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { CODE_TASKS } from '../data/codeTasks';
import { runSqlTask, type SqlRunResult } from '../services/sqlRunner';

interface CodePageProps {
  solvedIds: string[];
  onSolve: (taskId: string) => void;
}

export function CodePage({ solvedIds, onSolve }: CodePageProps) {
  const [activeId, setActiveId] = useState(CODE_TASKS[0].id);
  const [code, setCode] = useState(CODE_TASKS[0].starterCode);
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [running, setRunning] = useState(false);
  const [sqlResult, setSqlResult] = useState<SqlRunResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  const task = CODE_TASKS.find((t) => t.id === activeId) ?? CODE_TASKS[0];

  function selectTask(taskId: string) {
    const next = CODE_TASKS.find((t) => t.id === taskId);
    if (!next) return;
    setActiveId(next.id);
    setCode(next.starterCode);
    setStatus('idle');
    setSqlResult(null);
    setShowHint(false);
    setShowSolution(false);
  }

  async function runCheck() {
    if (task.lang === 'sql') {
      setRunning(true);
      setSqlResult(null);
      const res = await runSqlTask(code, task.solution);
      setSqlResult(res);
      setRunning(false);
      const passed = Boolean(res.ok && res.matchesExpected);
      setStatus(passed ? 'pass' : 'fail');
      if (passed) onSolve(task.id);
      return;
    }

    const passed = task.requiredPatterns.every((rx) => rx.test(code));
    setStatus(passed ? 'pass' : 'fail');
    if (passed) onSolve(task.id);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Микропрактика кода</h1>
          <p className="page-subtitle">
            SQL-запросы выполняются прямо в браузере на настоящем SQLite (<span className="mono">sql.js</span> WebAssembly).
            Python проверяется по структуре решения.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-info">
            <Database size={12} /> SQLite WASM
          </span>
          <span className="badge badge-accent tabular">
            Решено: {solvedIds.length} / {CODE_TASKS.length}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {CODE_TASKS.map((t) => {
          const isSolved = solvedIds.includes(t.id);
          const isActive = t.id === activeId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTask(t.id)}
              className={`btn btn-sm ${isActive ? 'btn-ink' : 'btn-secondary'}`}
            >
              <span className="mono" style={{ fontSize: 11, opacity: 0.75 }}>
                {t.lang.toUpperCase()}
              </span>
              {t.title.split('(')[0].trim()}
              {isSolved && <CheckCircle2 size={13} color={isActive ? '#34d399' : 'var(--success)'} />}
            </button>
          );
        })}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <span className="badge badge-info mono">{task.lang.toUpperCase()}</span>
              <span className="badge">{task.level}</span>
              {solvedIds.includes(task.id) && (
                <span className="badge badge-success">Выполнено</span>
              )}
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px' }}>{task.title}</h2>
            <div className="card-subtle" style={{ fontSize: 13.5, lineHeight: 1.55, marginBottom: 14 }}>
              <strong style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                Короткая теория
              </strong>
              {task.theory}
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.55 }}>
              <strong>Задача:</strong> {task.prompt}
            </div>
            {task.lang === 'sql' && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
                Тестовая таблица <span className="mono">attempts(id, user_id, module, score)</span> — 11 строк
                (пользователи 101, 102, 103).
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowHint((v) => !v)}
            >
              <HelpCircle size={14} /> {showHint ? 'Скрыть подсказку' : 'Подсказка'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowSolution((v) => !v)}
            >
              <Eye size={14} /> {showSolution ? 'Скрыть решение' : 'Показать решение'}
            </button>
          </div>

          {showHint && (
            <div className="card-subtle" style={{ fontSize: 13 }}>
              {task.hint}
            </div>
          )}

          {showSolution && (
            <pre
              className="card-subtle mono"
              style={{
                fontSize: 12.5,
                overflowX: 'auto',
                margin: 0,
                lineHeight: 1.6,
              }}
            >
              {task.solution}
            </pre>
          )}
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
              editor.{task.lang === 'sql' ? 'sql' : 'py'}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setCode(task.starterCode);
                setStatus('idle');
                setSqlResult(null);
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
              minHeight: 220,
              fontSize: 13,
              lineHeight: 1.6,
              background: '#111315',
              color: '#f3f4f6',
              borderColor: '#252a32',
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={runCheck}
              disabled={running}
            >
              {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
              {task.lang === 'sql' ? 'Выполнить SQL' : 'Проверить решение'}
            </button>
          </div>

          {/* Реальная таблица результата SQLite */}
          {sqlResult && sqlResult.ok && sqlResult.columns.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
                Результат запроса ({sqlResult.rows.length} строк)
              </div>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }} className="mono">
                  <thead>
                    <tr style={{ background: 'var(--surface-subtle)' }}>
                      {sqlResult.columns.map((col) => (
                        <th
                          key={col}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderBottom: '1px solid var(--border)',
                            fontWeight: 600,
                          }}
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sqlResult.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            style={{
                              padding: '7px 10px',
                              borderBottom: rIdx === sqlResult.rows.length - 1 ? 'none' : '1px solid var(--border)',
                            }}
                          >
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

          {sqlResult && !sqlResult.ok && (
            <div
              style={{
                marginTop: 14,
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
                fontSize: 13,
              }}
              className="mono"
            >
              SQL Error: {sqlResult.error}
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
              <div>
                <strong>Принято!</strong> {task.expectedSummary}
              </div>
            </div>
          )}

          {status === 'fail' && (!sqlResult || sqlResult.ok) && (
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
              <div>
                <strong>
                  {task.lang === 'sql'
                    ? 'Запрос выполнился, но результат не совпадает с эталонным.'
                    : 'Пока не хватает ключевых конструкций.'}
                </strong>{' '}
                Проверьте условие задачи или откройте подсказку.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
