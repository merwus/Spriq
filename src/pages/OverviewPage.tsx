import { useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, Flame, Play } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { OverviewPulseDemo } from '../components/SectionAmbientDemos';
import { getLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';
import { isDueForReview } from '../services/srs';
import { computeStreak, todayKey } from '../services/store';
import type { ActivityCategory, AppDataState, RouteId } from '../types';

interface OverviewPageProps {
  data: AppDataState;
  onNavigate: (route: RouteId) => void;
  onResumeLearning: (spot: LastLearningSpot | null) => void;
}

const CAT_LABELS: Record<ActivityCategory, string> = {
  ege: 'ЕГЭ',
  oge: 'ОГЭ',
  lang: 'Языки кода',
  cs: 'CS и принципы',
  foreign_lang: 'Языки (англ.)',
  custom: 'Пользовательские курсы',
  defense: 'Спринт-защита',
  spriki: 'Сприки',
  games: 'Мини-игры',
};

const WEEKDAY_LABELS = ['Пн', '', 'Ср', '', 'Пт', '', ''];

export function OverviewPage({
  data,
  onNavigate,
  onResumeLearning,
}: OverviewPageProps) {
  const streak = computeStreak(data.activityByDay);
  const lastSpot = useMemo(() => getLastLearningSpot(), []);
  const dueReviews = data.hardQuestions.filter(isDueForReview).length;
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Сетка посещаемости и успехов в стиле GitHub: 20 недель × 7 дней = 140 дней
  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date();
    const cells: Array<{ key: string; count: number; label: string; month: string }> = [];
    const totalDays = 20 * 7;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = todayKey(d);
      cells.push({
        key,
        count: data.activityByDay[key] ?? 0,
        label: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
        month: d.toLocaleDateString('ru-RU', { month: 'short' }),
      });
    }
    const cols: Array<typeof cells> = [];
    const mLabels: string[] = [];
    let prevMonth = '';
    for (let w = 0; w < 20; w++) {
      const col = cells.slice(w * 7, w * 7 + 7);
      cols.push(col);
      const m = col[0].month;
      mLabels.push(m !== prevMonth ? m : '');
      prevMonth = m;
    }
    return { weeks: cols, monthLabels: mLabels };
  }, [data.activityByDay]);

  const totalActionsInWindow = useMemo(
    () => weeks.flat().reduce((sum, d) => sum + d.count, 0),
    [weeks],
  );

  const selectedCell = selectedDayKey
    ? weeks.flat().find((c) => c.key === selectedDayKey) ?? null
    : null;
  const selectedBreakdown = selectedDayKey ? data.activityDetailsByDay[selectedDayKey] : undefined;

  function cellColor(count: number): string {
    if (count === 0) return 'var(--surface-subtle)';
    if (count <= 2) return 'rgba(15, 118, 110, 0.30)';
    if (count <= 5) return 'rgba(15, 118, 110, 0.62)';
    return 'var(--accent)';
  }

  return (
    <div
      style={{
        maxWidth: 780,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 30,
        paddingTop: 24,
        paddingBottom: 24,
      }}
    >
      {/* Минималистичный Hero с акцентом на логотип и название Spriq */}
      <section style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
          <BrandMark size={64} />
          <h1
            style={{
              fontSize: 54,
              fontWeight: 800,
              letterSpacing: '-0.045em',
              lineHeight: 1,
              margin: 0,
            }}
          >
            Spriq
          </h1>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 16,
            color: 'var(--text-secondary)',
            maxWidth: 460,
            lineHeight: 1.55,
          }}
        >
          Спокойное пространство для системного обучения, практики кода и уверенной защиты проектов.
        </p>

        <OverviewPulseDemo />

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => onResumeLearning(lastSpot)}
            style={{
              minWidth: 290,
              padding: '16px 30px',
              fontSize: 16.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-md)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <Play size={18} fill="currentColor" />
            Продолжить обучение
          </button>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            {lastSpot
              ? `Вы остановились: ${lastSpot.label} — ${lastSpot.subtitle}`
              : 'Выберите ЕГЭ, ОГЭ или курс программирования, чтобы сохранить точку прогресса'}
          </div>

          {dueReviews > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('profile')}
              style={{ color: 'var(--warning)', fontSize: 12.5 }}
            >
              <CalendarClock size={14} /> К повторению сегодня (SM-2): {dueReviews}
            </button>
          )}
        </div>
      </section>

      {/* Интерактивная сетка посещаемости и успехов (как на GitHub) */}
      <section className="card" style={{ padding: '20px 22px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div>
            <strong style={{ fontSize: 14.5 }}>Посещаемость и успехи</strong>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {totalActionsInWindow} действий за 20 недель • нажмите на день для подробностей
            </div>
          </div>
          <span className="badge badge-warning tabular">
            <Flame size={12} /> Серия: {streak} дн.
          </span>
        </div>

        <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
          <div style={{ width: 'max-content', margin: '0 auto' }}>
            {/* Подписи месяцев */}
            <div style={{ display: 'flex', gap: 4, marginLeft: 24, marginBottom: 4, fontSize: 10, color: 'var(--text-muted)' }}>
              {monthLabels.map((m, idx) => (
                <div key={idx} style={{ width: 14, overflow: 'visible', whiteSpace: 'nowrap' }}>
                  {m}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
              {/* Подписи дней недели */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 9.5, color: 'var(--text-muted)', width: 18 }}>
                {WEEKDAY_LABELS.map((wd, i) => (
                  <div key={i} style={{ height: 14, lineHeight: '14px' }}>{wd}</div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                {weeks.map((col, wIdx) => (
                  <div key={wIdx} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {col.map((cell) => {
                      const active = selectedDayKey === cell.key;
                      return (
                        <button
                          key={cell.key}
                          type="button"
                          onClick={() => setSelectedDayKey((prev) => (prev === cell.key ? null : cell.key))}
                          title={`${cell.label}: ${cell.count}`}
                          aria-label={`${cell.label}: ${cell.count}`}
                          style={{
                            width: 14,
                            height: 14,
                            padding: 0,
                            borderRadius: 3,
                            background: cellColor(cell.count),
                            border: active ? '2px solid var(--text)' : '1px solid var(--border)',
                            cursor: 'pointer',
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Расшифровка выбранного дня */}
        {selectedCell && (
          <div className="card-subtle" style={{ marginTop: 12, fontSize: 12.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <strong>{selectedCell.label}</strong> — {selectedCell.count} действий
              {selectedBreakdown && Object.keys(selectedBreakdown).length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {(Object.entries(selectedBreakdown) as Array<[ActivityCategory, number]>).map(([k, v]) => (
                    <span key={k} className="badge badge-accent tabular">
                      {CAT_LABELS[k] ?? k}: {v}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedDayKey(null)}>
              Скрыть
            </button>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 5,
            marginTop: 10,
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <span>Меньше</span>
          {[0, 1, 4, 8].map((n) => (
            <span
              key={n}
              style={{
                width: 11,
                height: 11,
                borderRadius: 2,
                background: cellColor(n),
                border: '1px solid var(--border)',
                display: 'inline-block',
              }}
            />
          ))}
          <span>Больше</span>
        </div>
      </section>

      <section style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('learning')}>
          Обучение <ArrowRight size={13} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('defense')}>
          Спринт-защита <ArrowRight size={13} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('spriki')}>
          Сприки и мини-игры <ArrowRight size={13} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('custom_courses')}>
          Пользовательские программы <ArrowRight size={13} />
        </button>
      </section>
    </div>
  );
}
