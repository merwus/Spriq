import { useState } from 'react';
import { BookOpen, CheckCircle2, Eye, EyeOff, Volume2, XCircle } from 'lucide-react';
import type { WorldReadingPassage } from '../../data/languages/types';
import { speakLangText } from '../../services/multiLangSpeech';

interface LanguageReadingLabProps {
  passages: WorldReadingPassage[];
  accentCode: string;
  showReading: boolean;
  completedIds: string[];
  accentColor: string;
  onComplete: (id: string) => void;
}

export function LanguageReadingLab({
  passages,
  accentCode,
  showReading,
  completedIds,
  accentColor,
  onComplete,
}: LanguageReadingLabProps) {
  const [selectedId, setSelectedId] = useState(passages[0]?.id ?? '');
  const [showTranslation, setShowTranslation] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const passage = passages.find((p) => p.id === selectedId) ?? passages[0];
  if (!passage) {
    return <div className="card-subtle">Тексты для чтения готовятся.</div>;
  }

  const allAnswered = passage.questions.every((_, qi) => answers[`${passage.id}_${qi}`] !== undefined);
  const allCorrect =
    allAnswered &&
    passage.questions.every((q, qi) => answers[`${passage.id}_${qi}`] === q.correctIndex);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Компактный выбор текста */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {passages.map((p) => {
          const active = p.id === passage.id;
          const done = completedIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
              style={{whiteSpace: 'normal', maxWidth: '100%', height: 'auto', textAlign: 'left', ...(active ? {background: accentColor, borderColor: accentColor} : {})}}
              onClick={() => {
                setSelectedId(p.id);
                setShowTranslation(false);
              }}
            >
              <span className="mono" style={{ opacity: 0.8 }}>{p.level}</span> {p.title} {done ? '✓' : ''}
            </button>
          );
        })}
      </div>

      {/* Карточка текста */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="badge mono" style={{ background: accentColor, color: '#fff', borderColor: 'transparent' }}>
                {passage.level}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{passage.genre}</span>
            </div>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>{passage.title}</h3>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => speakLangText(passage.text, accentCode, 0.92)}
            >
              <Volume2 size={14} /> Озвучить
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowTranslation((v) => !v)}
            >
              {showTranslation ? <EyeOff size={14} /> : <Eye size={14} />}
              {showTranslation ? 'Скрыть перевод' : 'Перевод'}
            </button>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.75, color: 'var(--text)' }}>
          {passage.text}
        </p>

        {showReading && passage.reading && (
          <div className="mono" style={{ fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            {passage.reading}
          </div>
        )}

        {showTranslation && (
          <div className="card-subtle" style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {passage.translationRu}
          </div>
        )}

        {/* Мини-глоссарий */}
        {passage.glossary.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
            {passage.glossary.map((g) => (
              <span key={g.term} className="badge" style={{ fontSize: 12 }}>
                <strong>{g.term}</strong> — {g.ru}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Проверка понимания */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14.5 }}>
          <BookOpen size={15} color={accentColor} /> Проверка понимания
        </div>

        {passage.questions.map((q, qi) => {
          const key = `${passage.id}_${qi}`;
          const picked = answers[key];
          const ok = picked === q.correctIndex;
          return (
            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 14.5, fontWeight: 600 }}>{qi + 1}. {q.prompt}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                {q.options.map((opt, oi) => {
                  const isPicked = picked === oi;
                  const isRight = oi === q.correctIndex;
                  let border = 'var(--border)';
                  let bg = 'var(--surface)';
                  if (picked !== undefined) {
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
                      key={oi}
                      type="button"
                      onClick={() => {
                        const next = { ...answers, [key]: oi };
                        setAnswers(next);
                        const doneAll = passage.questions.every(
                          (qq, qii) => next[`${passage.id}_${qii}`] === qq.correctIndex,
                        );
                        if (doneAll && !completedIds.includes(passage.id)) onComplete(passage.id);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: `1.5px solid ${border}`,
                        background: bg,
                        cursor: 'pointer',
                        fontSize: 13.5,
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {picked !== undefined && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: ok ? 'var(--success)' : 'var(--danger)' }}>
                  {ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                  <span>{q.explanation}</span>
                </div>
              )}
            </div>
          );
        })}

        {allCorrect && (
          <div className="badge badge-success" style={{ width: 'fit-content' }}>
            Текст прочитан и понят полностью!
          </div>
        )}
      </div>
    </div>
  );
}
