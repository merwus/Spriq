import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { EGE_BANK } from '../data/egeBank';
import type { EgeSubject } from '../types';

interface EgePageProps {
  totalSolved: number;
  totalCorrect: number;
  onAnswer: (correct: boolean) => void;
}

export function EgePage({ totalSolved, totalCorrect, onAnswer }: EgePageProps) {
  const [subject, setSubject] = useState<'all' | EgeSubject>('all');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const items = useMemo(
    () => (subject === 'all' ? EGE_BANK : EGE_BANK.filter((q) => q.subject === subject)),
    [subject],
  );

  const safeIndex = index % items.length;
  const current = items[safeIndex];
  const answered = selected !== null;
  const isCorrect = selected === current.correctIndex;

  function changeSubject(next: 'all' | EgeSubject) {
    setSubject(next);
    setIndex(0);
    setSelected(null);
  }

  function handleSelect(optIndex: number) {
    if (answered) return;
    setSelected(optIndex);
    onAnswer(optIndex === current.correctIndex);
  }

  function handleNext() {
    setSelected(null);
    setIndex((i) => (i + 1) % items.length);
  }

  const acc = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;

  return (
    <div style={{ maxWidth: 740 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Экспресс-ЕГЭ</h1>
          <p className="page-subtitle">
            Короткие задания первой части с разбором правил: ударения, паронимы, орфография,
            проценты, вероятности и производные.
          </p>
        </div>
        <span className="badge tabular">
          Пройдено: {totalSolved} • Точность: {acc}%
        </span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
        <div className="segmented">
          {([
            ['all', `Все (${EGE_BANK.length})`],
            ['russian', 'Русский язык'],
            ['math', 'Математика'],
          ] as Array<['all' | EgeSubject, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`segmented-btn ${subject === id ? 'active' : ''}`}
              onClick={() => changeSubject(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="badge mono tabular">
          {safeIndex + 1} / {items.length}
        </span>
      </div>

      <div className="progress-track" style={{ marginBottom: 16 }}>
        <div
          className="progress-fill"
          style={{ width: `${Math.round(((safeIndex + (answered ? 1 : 0)) / items.length) * 100)}%` }}
        />
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <span className="badge badge-info">
            {current.subject === 'russian' ? 'Русский язык' : 'Математика'}
          </span>
          <span className="badge">{current.topic}</span>
        </div>

        <h2 style={{ fontSize: 19, fontWeight: 600, margin: '0 0 18px', lineHeight: 1.45 }}>
          {current.prompt}
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {current.options.map((opt, idx) => {
            let borderColor = 'var(--border)';
            let bg = 'var(--surface)';
            if (answered) {
              if (idx === current.correctIndex) {
                borderColor = 'var(--success)';
                bg = 'var(--success-soft)';
              } else if (idx === selected) {
                borderColor = 'var(--danger)';
                bg = 'var(--danger-soft)';
              }
            }

            return (
              <button
                key={`${current.id}_${idx}`}
                type="button"
                onClick={() => handleSelect(idx)}
                disabled={answered}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  padding: '13px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: `1.5px solid ${borderColor}`,
                  background: bg,
                  fontSize: 15,
                  cursor: answered ? 'default' : 'pointer',
                  gap: 12,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {idx + 1}.
                  </span>
                  <span>{opt}</span>
                </span>
                {answered && idx === current.correctIndex && (
                  <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0 }} />
                )}
                {answered && idx === selected && idx !== current.correctIndex && (
                  <XCircle size={18} color="var(--danger)" style={{ flexShrink: 0 }} />
                )}
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            style={{
              marginTop: 18,
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: isCorrect ? 'var(--success-soft)' : 'var(--danger-soft)',
              border: `1px solid ${isCorrect ? 'var(--success-border)' : 'var(--danger-border)'}`,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 14, color: isCorrect ? 'var(--success)' : 'var(--danger)', marginBottom: 4 }}>
              {isCorrect ? 'Верно' : 'Ошибка — разберём правило'}
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 12 }}>
              {current.explanation}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ink btn-sm" onClick={handleNext}>
                {safeIndex + 1 === items.length ? (
                  <>
                    <RotateCcw size={14} /> Пройти заново
                  </>
                ) : (
                  <>
                    Следующее задание <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
