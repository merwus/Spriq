import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, Flame, Play } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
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
  foreign_lang: 'Иностранные языки',
  custom: 'Пользовательские курсы',
  defense: 'Спринт-защита',
  notes: 'Конспекты',
  interview: 'Собеседования',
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
  const calendarRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const today = todayKey(new Date(now));
  const [focusedDay, setFocusedDay] = useState(today);
  const todayActions = data.activityByDay[today] ?? 0;
  const recentActions = Array.from({ length: 7 }, (_, i) => { const day = new Date(now); day.setDate(day.getDate() - i); return data.activityByDay[todayKey(day)] ?? 0; }).reduce((sum, n) => sum + n, 0);
  useEffect(() => {
    const node = calendarRef.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, []);

  // Сетка посещаемости и успехов в стиле GitHub: 20 недель × 7 дней = 140 дней
  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date(now);
    const cells: Array<{ key: string; count: number; label: string; month: string }> = [];
    const totalDays = 20 * 7;
    const weekday = (today.getDay() + 6) % 7;
    for (let i = totalDays - 7 + weekday; i >= weekday - 6; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = todayKey(d);
      cells.push({
        key,
        count: d > today ? 0 : data.activityByDay[key] ?? 0,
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
  }, [data.activityByDay, now]);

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
        gap: 18,
        paddingTop: 8,
        paddingBottom: 8,
      }}
    >
      {/* Минималистичный Hero с акцентом на логотип и название Spriq */}
      <section style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
          <BrandMark size={48} />
          <h1
            style={{
              fontSize: 'clamp(36px, 8vw, 48px)',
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
            fontSize: 15,
            color: 'var(--text-secondary)',
            maxWidth: 460,
            lineHeight: 1.48,
          }}
        >
          Спокойное пространство для системного обучения, практики кода и уверенной защиты проектов.
        </p>

        <div className="overview-metrics" aria-label="Учебная активность"><div><strong>{todayActions}</strong><span>Сегодня</span></div><div><strong>{recentActions}</strong><span>За 7 дней</span></div><div><strong>{dueReviews}</strong><span>К повторению</span></div></div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => onResumeLearning(lastSpot)}
            style={{
              width: 'min(100%, 300px)',
              padding: '13px 26px',
              fontSize: 15.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-md)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <Play size={18} fill="currentColor" />
            {lastSpot ? 'Продолжить обучение' : 'Начать обучение'}
          </button>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            {lastSpot
              ? `Вы остановились: ${lastSpot.label} — ${lastSpot.subtitle}`
              : 'Выберите экзамен, программирование или иностранный язык. Spriq сохранит место, на котором вы остановитесь.'}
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
              За 20 недель: {totalActionsInWindow} • выберите день для подробностей
            </div>
          </div>
          <span className="badge badge-warning tabular">
            <Flame size={12} /> Серия: {streak} дн.
          </span>
        </div>

        <div ref={calendarRef} style={{ overflowX: 'auto', paddingBottom: 4 }} aria-label="Календарь активности; стрелки перемещают между днями" onKeyDown={(e) => {
          const offsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
          const offset = offsets[e.key];
          if (offset === undefined) return;
          const cells = [...(calendarRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
          const index = cells.indexOf(e.target as HTMLButtonElement);
          if (index >= 0) { e.preventDefault(); cells[Math.max(0, Math.min(cells.length - 1, index + offset))]?.focus(); }
        }}>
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
                          disabled={cell.key > today}
                          tabIndex={cell.key === focusedDay ? 0 : -1}
                          onFocus={() => setFocusedDay(cell.key)}
                          aria-current={cell.key === today ? 'date' : undefined}
                          aria-pressed={active}
                          style={{
                            width: 14,
                            height: 14,
                            padding: 0,
                            borderRadius: 3,
                            background: cellColor(cell.count),
                            border: active || cell.key === today ? '2px solid var(--accent)' : '1px solid var(--border)',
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
              <strong>{selectedCell.label}</strong> — учебных действий: {selectedCell.count}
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

      <section aria-label="Быстрый доступ" className="overview-links">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('learning')}>
          <span><strong>Обучение</strong><small>Экзамены, код и языки</small></span><ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('study_assistant')}>
          <span><strong>Помощник в учёбе</strong><small>Защита, конспекты и интервью</small></span><ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('spriki')}>
          <span><strong>Сприки и мини-игры</strong><small>Математика, логика и практика</small></span><ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('custom_courses')}>
          <span><strong>Свои программы</strong><small>Создайте учебный маршрут</small></span><ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}
