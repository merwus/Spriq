import { useState } from 'react';
import { CheckCircle2, Compass, X } from 'lucide-react';
import {
  evaluateDiagnosticLevel,
  PROG_DIAGNOSTICS,
} from '../../data/programmingDiagnostics';
import type { ProgLangId } from '../../data/programmingCurriculum';
import { useDialogFocus } from '../useDialogFocus';

interface CodeDiagnosticModalProps {
  langId: ProgLangId;
  langName: string;
  onClose: () => void;
  onApplySkip: (skipCount: number, levelLabel: string) => void;
}

export function CodeDiagnosticModal({
  langId,
  langName,
  onClose,
  onApplySkip,
}: CodeDiagnosticModalProps) {
  const questions = PROG_DIAGNOSTICS[langId] ?? [];
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);

  const current = questions[idx];
  const score = questions.reduce(
    (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
    0,
  );
  const verdict = evaluateDiagnosticLevel(score, questions.length);
  const panel = useDialogFocus(true,onClose);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Входная диагностика ${langName}`}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.56)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 1200,
      }}
      onClick={onClose}
    >
      <div
        className="card code-diagnostic-panel" ref={panel} tabIndex={-1}
        style={{ width: '100%', maxWidth: 600, maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Compass size={18} color="var(--accent)" />
            <strong style={{ fontSize: 16 }}>Входная диагностика • {langName}</strong>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        {!finished && current ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
              <span>Вопрос {idx + 1} из {questions.length}</span>
              <span className="badge mono">
                {current.tier === 'basic' ? 'База' : current.tier === 'mid' ? 'Практика' : 'Продвинутый'}
              </span>
            </div>

            <div className="learning-state-enter" key={current.id} style={{ fontSize: 15.5, fontWeight: 600, lineHeight: 1.5 }}>{current.prompt}</div>

            <div className="learning-state-enter" key={`${current.id}:options`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {current.options.map((opt, oi) => {
                const selected = answers[current.id] === oi;
                return (
                  <button
                    key={oi}
                    type="button"
                    className={`card card-interactive ${selected ? 'selected' : ''}`} aria-pressed={selected}
                    style={{
                      textAlign: 'left',
                      padding: '10px 14px',
                      borderColor: selected ? 'var(--accent)' : undefined,
                      background: selected ? 'var(--accent-soft)' : undefined,
                    }}
                    onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: oi }))}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={idx === 0}
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
              >
                Назад
              </button>
              {idx < questions.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={answers[current.id] === undefined}
                  onClick={() => setIdx((i) => i + 1)}
                >
                  Далее
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={answers[current.id] === undefined}
                  onClick={() => setFinished(true)}
                >
                  Показать результат
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="learning-state-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-subtle learning-success" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <CheckCircle2 size={28} color="var(--success)" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  Ваш стартовый уровень: {verdict.level} ({score} / {questions.length})
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {verdict.summary}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {questions.map((q) => {
                const ok = answers[q.id] === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    style={{
                      fontSize: 12.5,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: `1px solid ${ok ? 'var(--success-border)' : 'var(--border)'}`,
                      background: ok ? 'var(--success-soft)' : 'var(--surface-subtle)',
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>{ok ? '✓' : '×'} {q.prompt}</div>
                    <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>Ваш ответ: {q.options[answers[q.id]]??'Нет ответа'}. Правильный: {q.options[q.correctIndex]}. {q.explanation}</div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={()=>onApplySkip(0,verdict.level)}>
                Начать с первой темы
              </button>
              {verdict.skipCount > 0 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onApplySkip(verdict.skipCount, verdict.level)}
                >
                  Начать с темы {verdict.skipCount + 1}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
