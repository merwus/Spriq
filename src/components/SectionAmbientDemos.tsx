import { useEffect, useState } from 'react';

/**
 * Компактные минималистичные анимации для главных страниц разделов
 * (в едином спокойном стиле с визуализацией сортировки пузырьком в «Спринт-защите»).
 * Все анимации уважают системную настройку prefers-reduced-motion.
 */

/* -------------------------------------------------------------------------- */
/* 1. ОБЗОР — волна ритма обучения: Теория → Код → Практика → Защита          */
/* -------------------------------------------------------------------------- */

const OVERVIEW_STAGES = ['Теория', 'Код', 'Практика', 'Защита'];

export function OverviewPulseDemo() {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setStageIdx((i) => (i + 1) % OVERVIEW_STAGES.length);
    }, 1500);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{ maxWidth: 420, width: '100%', padding: '10px 14px' }}
    >
      <svg
        viewBox="0 0 360 36"
        width="100%"
        height="36"
        fill="none"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Базовая сетка траектории */}
        <line x1="20" y1="20" x2="340" y2="20" stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
        {/* Спокойная волна ритма */}
        <path
          className="ambient-wave-path"
          d="M20 20 C 62 6, 98 32, 128 20 C 158 8, 196 32, 234 20 C 268 8, 304 28, 340 16"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.34"
        />
        <path
          className="ambient-wave-runner"
          d="M20 20 C 62 6, 98 32, 128 20 C 158 8, 196 32, 234 20 C 268 8, 304 28, 340 16"
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* 4 узла цикла */}
        {[20, 128, 234, 340].map((cx, i) => {
          const cy = i === 3 ? 16 : 20;
          const active = i === stageIdx;
          const passed = i < stageIdx;
          return (
            <g key={cx}>
              {active && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="10"
                  fill="var(--accent)"
                  opacity="0.16"
                  className="ambient-dot-halo"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={active ? 5.2 : 3.8}
                fill={active || passed ? 'var(--accent)' : 'var(--surface)'}
                stroke="var(--accent)"
                strokeWidth="1.8"
                style={{ transition: 'all 320ms ease' }}
              />
            </g>
          );
        })}
      </svg>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 4,
          fontSize: 10.5,
          fontFamily: 'var(--font-mono)',
        }}
      >
        {OVERVIEW_STAGES.map((label, i) => (
          <span
            key={label}
            style={{
              color: i === stageIdx ? 'var(--accent)' : 'var(--text-muted)',
              fontWeight: i === stageIdx ? 700 : 500,
              transition: 'color 260ms ease',
            }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. ОБУЧЕНИЕ — живой маршрут освоения тем с бегущим импульсом               */
/* -------------------------------------------------------------------------- */

const LEARNING_FRAMES = [
  { tag: 'ЕГЭ', snippet: 'log₂(64) = 6  •  критерии ФИПИ', pct: 28 },
  { tag: 'ОГЭ', snippet: '2x² − 8 = 0  →  x = ±2', pct: 52 },
  { tag: 'Код', snippet: 'def solve(n): return n * (n + 1) // 2', pct: 76 },
  { tag: 'Языки', snippet: 'A0 → C2  •  SM-2 интервалы', pct: 100 },
];

export function LearningPathDemo() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setIdx((i) => (i + 1) % LEARNING_FRAMES.length);
    }, 2200);
    return () => window.clearInterval(t);
  }, []);

  const frame = LEARNING_FRAMES[idx];

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '12px 16px',
        marginBottom: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {LEARNING_FRAMES.map((item, i) => {
            const active = i === idx;
            const done = i < idx;
            return (
              <div key={item.tag} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: active ? 700 : 600,
                    padding: '2px 9px',
                    borderRadius: 999,
                    border: `1px solid ${active || done ? 'var(--accent-border)' : 'var(--border)'}`,
                    background: active ? 'var(--accent)' : done ? 'var(--accent-soft)' : 'var(--surface)',
                    color: active ? '#ffffff' : done ? 'var(--accent)' : 'var(--text-muted)',
                    transition: 'all 280ms ease',
                  }}
                >
                  {item.tag}
                </span>
                {i < LEARNING_FRAMES.length - 1 && (
                  <span
                    style={{
                      width: 14,
                      height: 1.5,
                      borderRadius: 2,
                      background: done ? 'var(--accent)' : 'var(--border-strong)',
                      transition: 'background-color 280ms ease',
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div
          key={frame.tag}
          className="mono ambient-fade-swap"
          style={{
            fontSize: 12,
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
          }}
        >
          {frame.snippet}
          <span className="typing-cursor">|</span>
        </div>
      </div>

      <div
        style={{
          height: 3,
          borderRadius: 999,
          background: 'var(--surface-subtle)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${frame.pct}%`,
            height: '100%',
            borderRadius: 999,
            background: 'linear-gradient(90deg, var(--accent), #0e7490)',
            transition: 'width 520ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. СПРИКИ — компактная волна, смена формул и импульс логической сетки      */
/* -------------------------------------------------------------------------- */

const SPRIKI_EQUATIONS = [
  { eq: '14 × 12 = 168', cat: 'Счёт' },
  { eq: 'lim sin(3x)/x = 3', cat: 'Анализ' },
  { eq: 'log₃(81) = 4', cat: 'Логарифмы' },
  { eq: 'det [[3,1],[2,4]] = 10', cat: 'Матрицы' },
];

const KNIGHT_PATH = [0, 6, 15, 9, 3, 5, 10, 12];

export function SprikiMathDemo() {
  const [eqIdx, setEqIdx] = useState(0);
  const [knightStep, setKnightStep] = useState(0);

  useEffect(() => {
    const tEq = window.setInterval(() => {
      setEqIdx((i) => (i + 1) % SPRIKI_EQUATIONS.length);
    }, 2100);
    const tKn = window.setInterval(() => {
      setKnightStep((s) => (s + 1) % KNIGHT_PATH.length);
    }, 780);
    return () => {
      window.clearInterval(tEq);
      window.clearInterval(tKn);
    };
  }, []);

  const cur = SPRIKI_EQUATIONS[eqIdx];
  const activeCell = KNIGHT_PATH[knightStep];
  const prevCell = KNIGHT_PATH[(knightStep - 1 + KNIGHT_PATH.length) % KNIGHT_PATH.length];

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        flexWrap: 'wrap',
        padding: '11px 16px',
        marginBottom: 16,
      }}
    >
      {/* Мини-график функции sin(x)/x */}
      <svg viewBox="0 0 116 32" width="116" height="32" fill="none" style={{ flexShrink: 0 }}>
        <line x1="2" y1="24" x2="114" y2="24" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="58" y1="2" x2="58" y2="30" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2 3" />
        <path
          className="ambient-wave-runner"
          d="M4 25 C 16 25, 22 19, 30 22 C 39 26, 46 6, 58 6 C 70 6, 77 26, 86 22 C 94 19, 100 25, 112 25"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="58" cy="6" r="3" fill="#f59e0b" className="ambient-dot-halo" />
      </svg>

      {/* Смена уравнений */}
      <div
        key={cur.eq}
        className="ambient-fade-swap"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flex: '1 1 200px',
          justifyContent: 'center',
        }}
      >
        <span className="badge badge-accent" style={{ fontSize: 10.5 }}>{cur.cat}</span>
        <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
          {cur.eq}
        </span>
      </div>

      {/* Мини-матрица 4×4 (ходы и судоку-импульс) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 8px)',
          gap: 2.5,
          flexShrink: 0,
        }}
      >
        {Array.from({ length: 16 }, (_, i) => {
          const isCur = i === activeCell;
          const isPrev = i === prevCell;
          return (
            <span
              key={i}
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: isCur
                  ? 'var(--accent)'
                  : isPrev
                    ? 'var(--accent-border)'
                    : 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                transform: isCur ? 'scale(1.18)' : 'scale(1)',
                transition: 'all 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ПОЛЬЗОВАТЕЛЬСКИЕ ПРОГРАММЫ — сборка модулей и прогресс каймы            */
/* -------------------------------------------------------------------------- */

const COURSE_BLOCKS = [
  { label: 'Теория', color: '#0b5d6b' },
  { label: 'Тест', color: '#1d4ed8' },
  { label: 'Код', color: '#15803d' },
  { label: 'Карточки', color: '#a21caf' },
  { label: 'Чек-лист', color: '#b45309' },
];

export function CoursesBuilderDemo() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setStep((s) => (s + 1) % (COURSE_BLOCKS.length + 2));
    }, 880);
    return () => window.clearInterval(t);
  }, []);

  const filledCount = Math.min(COURSE_BLOCKS.length, step);
  const progressPct = Math.round((filledCount / COURSE_BLOCKS.length) * 100);
  const topColor = progressPct === 0 ? '#8b95a5' : 'var(--accent)';

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{
        position: 'relative',
        overflow: 'hidden',
        padding: '10px 14px 9px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap',
      }}
    >
      {/* Фирменная верхняя кайма прогресса — серая на 0%, цветная при прохождении */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: '#8b95a5',
          opacity: progressPct === 0 ? 0.55 : 0.16,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: 3,
          width: `${progressPct}%`,
          background: topColor,
          transition: 'width 460ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {COURSE_BLOCKS.map((blk, i) => {
          const lit = i < filledCount;
          return (
            <span
              key={blk.label}
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: 6,
                border: `1px solid ${lit ? blk.color : 'var(--border)'}`,
                background: lit ? blk.color : 'var(--surface)',
                color: lit ? '#ffffff' : 'var(--text-muted)',
                transform: lit ? 'translateY(-1px)' : 'translateY(0)',
                opacity: lit ? 1 : 0.58,
                transition: 'all 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {blk.label}
            </span>
          );
        })}
      </div>

      <span
        className="mono tabular"
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: progressPct === 0 ? '#64748b' : 'var(--accent)',
          minWidth: 38,
          textAlign: 'right',
        }}
      >
        {progressPct}%
      </span>
    </div>
  );
}
