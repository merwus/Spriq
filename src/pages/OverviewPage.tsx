import { useMemo } from 'react';
import { ArrowRight, Flame, Play } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { getLastLearningSpot, type LastLearningSpot } from '../services/resumeTracker';
import { computeStreak, todayKey } from '../services/store';
import type { AppDataState, RouteId } from '../types';

interface OverviewPageProps {
  data: AppDataState;
  onNavigate: (route: RouteId) => void;
  onResumeLearning: (spot: LastLearningSpot | null) => void;
}

export function OverviewPage({
  data,
  onNavigate,
  onResumeLearning,
}: OverviewPageProps) {
  const streak = computeStreak(data.activityByDay);
  const lastSpot = useMemo(() => getLastLearningSpot(), []);

  // Сетка посещаемости и успехов в стиле GitHub: 20 недель × 7 дней = 140 дней
  const weeks = useMemo(() => {
    const today = new Date();
    const cells: Array<{ key: string; count: number; label: string }> = [];
    const totalDays = 20 * 7;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = todayKey(d);
      cells.push({
        key,
        count: data.activityByDay[key] ?? 0,
        label: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }),
      });
    }
    const cols: Array<typeof cells> = [];
    for (let w = 0; w < 20; w++) {
      cols.push(cells.slice(w * 7, w * 7 + 7));
    }
    return cols;
  }, [data.activityByDay]);

  const totalActionsInWindow = useMemo(
    () => weeks.flat().reduce((sum, d) => sum + d.count, 0),
    [weeks],
  );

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
        gap: 32,
        paddingTop: 28,
        paddingBottom: 24,
      }}
    >
      {/* Минималистичный Hero с акцентом на логотип и название Spriq */}
      <section style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 16,
          }}
        >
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

        {/* Крупная кнопка «Продолжить обучение» */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 6 }}>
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
        </div>
      </section>

      {/* Небольшая наглядная сетка посещаемости и успехов (как на GitHub) */}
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
              {totalActionsInWindow} действий за последние 20 недель
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="badge badge-warning tabular">
              <Flame size={12} /> Серия: {streak} дн.
            </span>
          </div>
        </div>

        <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
          <div style={{ display: 'flex', gap: 4, width: 'max-content', margin: '0 auto' }}>
            {weeks.map((col, wIdx) => (
              <div key={wIdx} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {col.map((cell) => (
                  <div
                    key={cell.key}
                    title={`${cell.label}: ${cell.count}`}
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      background: cellColor(cell.count),
                      border: '1px solid var(--border)',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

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

      {/* Компактные переходы по основным разделам */}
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
