import { ArrowRight } from 'lucide-react';
import { WORLD_LANGS_META, type WorldLangId } from '../../data/languages/types';

interface LanguageHubProps {
  onSelect: (langId: WorldLangId) => void;
  enLessonsDone: number;
  enLessonsTotal: number;
  otherStats: Record<Exclude<WorldLangId, 'en'>, { done: number; total: number }>;
}

export function LanguageHub({
  onSelect,
  enLessonsDone,
  enLessonsTotal,
  otherStats,
}: LanguageHubProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 className="page-title" style={{ marginBottom: 4 }}>Иностранные языки</h1>
        <p className="page-subtitle" style={{ margin: 0 }}>
          Пять языков: интерактивные уроки, интервальный словарь, чтение, письмо, диалоги и произношение.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
          gap: 14,
        }}
      >
        {WORLD_LANGS_META.map((lang) => {
          const stats =
            lang.id === 'en'
              ? { done: enLessonsDone, total: enLessonsTotal }
              : otherStats[lang.id];
          const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

          return (
            <button
              key={lang.id}
              type="button"
              className="card card-interactive"
              onClick={() => onSelect(lang.id)}
              style={{
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: '18px 20px',
                borderTop: `3px solid ${lang.accentColor}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  className="mono"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: lang.softBg,
                    border: `1px solid ${lang.border}`,
                    color: lang.accentColor,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13.5,
                    fontWeight: 800,
                  }}
                >
                  {lang.codeBadge}
                </span>
                <span className="badge mono" style={{ fontSize: 11 }}>{lang.frameworkLabel}</span>
              </div>

              <div>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{lang.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 1 }}>{lang.nativeName}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.48 }}>
                  {lang.tagline}
                </div>
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="progress-track" style={{ height: 5 }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: 999,
                      width: `${pct}%`,
                      background: lang.accentColor,
                      transition: 'width 240ms ease',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span className="tabular">
                    {stats.done > 0 ? `${stats.done} / ${stats.total} уроков` : 'Готов к старту'}
                  </span>
                  <span style={{ color: lang.accentColor, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    {stats.done > 0 ? 'Продолжить' : 'Начать'} <ArrowRight size={13} />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
