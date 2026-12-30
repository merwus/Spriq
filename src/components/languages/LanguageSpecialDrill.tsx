import { useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2, XCircle } from 'lucide-react';
import type { WorldSpecialDrillItem } from '../../data/languages/types';
import { speakLangText } from '../../services/multiLangSpeech';

interface LanguageSpecialDrillProps {
  title: string;
  description: string;
  items: WorldSpecialDrillItem[];
  accentCode: string;
  accentColor: string;
  showReading: boolean;
}

export function LanguageSpecialDrill({
  title,
  description,
  items,
  accentCode,
  accentColor,
  showReading,
}: LanguageSpecialDrillProps) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [doneCount, setDoneCount] = useState(0);

  if (items.length === 0) return null;
  const item = items[idx % items.length];

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 640, margin: '0 auto', width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <strong style={{ fontSize: 16 }}>{title}</strong>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{description}</div>
        </div>
        <span className="badge mono tabular">
          {doneCount > 0 ? `${score}/${doneCount}` : `${idx + 1}/${items.length}`}
        </span>
      </div>

      <div
        className="card-subtle"
        style={{ textAlign: 'center', padding: '24px 18px', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}
      >
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.prompt}</div>
        <div style={{ fontSize: 30, fontWeight: 800, color: item.badgeColor ?? 'var(--text)' }}>{item.word}</div>
        {showReading && item.reading && (
          <div className="mono" style={{ fontSize: 14, color: 'var(--text-muted)' }}>{item.reading}</div>
        )}
        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{item.ru}</div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ marginTop: 4 }}
          onClick={() => speakLangText(item.word, accentCode, 0.9)}
        >
          <Volume2 size={14} /> Прослушать
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(item.options.length, 4)}, minmax(0, 1fr))`, gap: 8 }}>
        {item.options.map((opt, oi) => {
          const isRight = oi === item.correctIndex;
          const isPicked = picked === oi;
          let border = 'var(--border)';
          let bg = 'var(--surface)';
          if (picked !== null) {
            if (isRight) {
              border = 'var(--success-border)';
              bg = 'var(--success-soft)';
            } else if (isPicked) {
              border = 'var(--danger-border)';
              bg = 'var(--danger-soft)';
            }
          }
          return (
            <button
              key={opt}
              type="button"
              disabled={picked !== null}
              onClick={() => {
                setPicked(oi);
                setDoneCount((c) => c + 1);
                if (oi === item.correctIndex) setScore((s) => s + 1);
              }}
              style={{
                padding: '12px 10px',
                borderRadius: 'var(--radius-md)',
                border: `1.5px solid ${border}`,
                background: bg,
                fontWeight: 700,
                fontSize: 14.5,
                cursor: picked === null ? 'pointer' : 'default',
              }}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 13.5,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: picked === item.correctIndex ? 'var(--success-soft)' : 'var(--danger-soft)',
            border: `1px solid ${picked === item.correctIndex ? 'var(--success-border)' : 'var(--danger-border)'}`,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
            {picked === item.correctIndex ? <CheckCircle2 size={15} color="var(--success)" /> : <XCircle size={15} color="var(--danger)" />}
            {item.explanation}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ background: accentColor, borderColor: accentColor }}
            onClick={() => {
              setPicked(null);
              setIdx((i) => (i + 1) % items.length);
            }}
          >
            Следующее
          </button>
        </div>
      )}

      {doneCount >= items.length && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            setIdx(0);
            setPicked(null);
            setScore(0);
            setDoneCount(0);
          }}
        >
          <RotateCcw size={13} /> Пройти заново
        </button>
      )}
    </div>
  );
}
