import { useState } from 'react';
import { CheckCircle2, Eye, HelpCircle, Play, RotateCcw, XCircle } from 'lucide-react';
import { CODE_TASKS } from '../data/codeTasks';

interface CodePageProps {
  solvedIds: string[];
  onSolve: (taskId: string) => void;
}

export function CodePage({ solvedIds, onSolve }: CodePageProps) {
  const [activeId, setActiveId] = useState(CODE_TASKS[0].id);
  const [code, setCode] = useState(CODE_TASKS[0].starterCode);
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  const task = CODE_TASKS.find((t) => t.id === activeId) ?? CODE_TASKS[0];

  function selectTask(taskId: string) {
    const next = CODE_TASKS.find((t) => t.id === taskId);
    if (!next) return;
    setActiveId(next.id);
    setCode(next.starterCode);
    setStatus('idle');
    setShowHint(false);
    setShowSolution(false);
  }

  function runCheck() {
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
            Принцип «минимум теории — сразу практика»: короткая карточка концепции и проверка
            запросов SQL и фрагментов Python.
          </p>
        </div>
        <span className="badge badge-accent tabular">
          Решено: {solvedIds.length} / {CODE_TASKS.length}
        </span>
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
            <button type="button" className="btn btn-primary" onClick={runCheck}>
              <Play size={14} /> Проверить решение
            </button>
          </div>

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
              <div>
                <strong>Пока не хватает ключевых конструкций.</strong> Проверьте условие задачи или
                откройте подсказку.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
