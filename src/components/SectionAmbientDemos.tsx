import { useEffect, useState } from 'react';

/**
 * Компактные минималистичные анимации для главных страниц разделов
 * (в едином спокойном стиле с визуализацией сортировки пузырьком в «Спринт-защите»).
 * Все плавные переходы синхронизированы через requestAnimationFrame (60 FPS)
 * и уважают системную настройку prefers-reduced-motion.
 */

/* -------------------------------------------------------------------------- */
/* 1. ОБЗОР — синхронная 60fps волна ритма: Теория → Код → Практика → Защита  */
/* -------------------------------------------------------------------------- */

const OVERVIEW_STAGES = [
  { label: 'Теория', t: 0.0, cx: 20, cy: 20 },
  { label: 'Код', t: 0.33, cx: 128, cy: 20 },
  { label: 'Практика', t: 0.66, cx: 234, cy: 20 },
  { label: 'Защита', t: 1.0, cx: 340, cy: 16 },
];

const OVERVIEW_CYCLE_MS = 6400;

function sampleOverviewWave(u: number): { x: number; y: number } {
  const x = 20 + u * 320;
  // Мягкая гармоническая волна, точно проходящая через узлы (20,20), (128,20), (234,20), (340,16)
  const base = 20 - Math.pow(u, 3) * 4;
  const ripple = Math.sin(u * Math.PI * 3) * 7.5 * (1 - u * 0.2);
  return { x, y: base - ripple };
}

function buildOverviewPath(): string {
  const pts: string[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const p = sampleOverviewWave(i / steps);
    pts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return pts.join(' ');
}

const OVERVIEW_PATH_D = buildOverviewPath();

export function OverviewPulseDemo() {
  const [progress, setProgress] = useState(0); // 0..1 плавно, 60 FPS

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setProgress(0.66);
      return;
    }
    let raf = 0;
    const start = performance.now();
    function frame(now: number) {
      if (document.visibilityState === 'visible') {
        const raw = ((now - start) % OVERVIEW_CYCLE_MS) / OVERVIEW_CYCLE_MS;
        // 0..0.82 — плавный проход от Теории к Защите, 0.82..1.0 — спокойная пауза
        const p = raw <= 0.82 ? raw / 0.82 : 1;
        setProgress(p);
      }
      raf = window.requestAnimationFrame(frame);
    }
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const head = sampleOverviewWave(progress);

  // Определяем текущий подсвеченный этап строго синхронно с волной
  let activeStage = 0;
  for (let i = 0; i < OVERVIEW_STAGES.length; i++) {
    if (progress + 0.03 >= OVERVIEW_STAGES[i].t) activeStage = i;
  }

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{ maxWidth: 420, width: '100%', padding: '12px 16px 10px' }}
    >
      <svg
        viewBox="0 0 360 36"
        width="100%"
        height="36"
        fill="none"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Ось и бледная полная траектория */}
        <line x1="20" y1="20" x2="340" y2="20" stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
        <path
          d={OVERVIEW_PATH_D}
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.22"
        />
        {/* Синхронно заполняющаяся активная линия */}
        <path
          d={OVERVIEW_PATH_D}
          pathLength={100}
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="100"
          strokeDashoffset={(1 - progress) * 100}
        />
        {/* Плавный светящийся бегунок строго по траектории */}
        <circle cx={head.x} cy={head.y} r="7.5" fill="var(--accent)" opacity="0.16" />
        <circle cx={head.x} cy={head.y} r="3.4" fill="var(--accent)" />

        {/* 4 узла цикла */}
        {OVERVIEW_STAGES.map((st, i) => {
          const isReached = progress + 0.02 >= st.t;
          const isActive = i === activeStage;
          return (
            <g key={st.label}>
              <circle
                cx={st.cx}
                cy={st.cy}
                r={isActive ? 9.5 : 0}
                fill="var(--accent)"
                opacity={isActive ? 0.14 : 0}
                style={{ transition: 'r 340ms ease, opacity 340ms ease' }}
              />
              <circle
                cx={st.cx}
                cy={st.cy}
                r={isActive ? 4.8 : 3.6}
                fill={isReached ? 'var(--accent)' : 'var(--surface)'}
                stroke="var(--accent)"
                strokeWidth="1.8"
                style={{ transition: 'r 280ms ease, fill 280ms ease' }}
              />
            </g>
          );
        })}
      </svg>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 5,
          fontSize: 10.5,
          fontFamily: 'var(--font-mono)',
        }}
      >
        {OVERVIEW_STAGES.map((st, i) => (
          <span
            key={st.label}
            style={{
              color: i === activeStage ? 'var(--accent)' : i < activeStage ? 'var(--text-secondary)' : 'var(--text-muted)',
              fontWeight: i === activeStage ? 700 : 500,
              transition: 'color 260ms ease',
            }}
          >
            {st.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. СПРИКИ — полная кривая sin(x)/x с бегунком, плавная смена формул и сетка */
/* -------------------------------------------------------------------------- */

const SPRIKI_EQUATIONS = [
  { eq: '14 × 12 = 168', cat: 'Счёт' },
  { eq: 'lim sin(3x)/x = 3', cat: 'Анализ' },
  { eq: 'log₃(81) = 4', cat: 'Логарифмы' },
  { eq: 'det [[3,1],[2,4]] = 10', cat: 'Матрицы' },
];

// Правильный маршрут хода коня по полю 4×4
const KNIGHT_PATH = [0, 6, 15, 9, 3, 5, 11, 14, 8, 2, 4, 10, 12, 6];

function sampleSincPoint(u: number): { x: number; y: number } {
  const x = 4 + u * 116;
  const t = (u - 0.5) * Math.PI * 4.2;
  const sinc = Math.abs(t) < 0.001 ? 1 : Math.sin(t) / t;
  const y = 24 - sinc * 18;
  return { x, y };
}

function buildSincPath(): string {
  const pts: string[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const p = sampleSincPoint(i / steps);
    pts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return pts.join(' ');
}

const SINC_PATH_D = buildSincPath();

export function SprikiMathDemo() {
  const [clock, setClock] = useState(0); // непрерывные секунды

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setClock(2.5);
      return;
    }
    let raf = 0;
    const start = performance.now();
    function frame(now: number) {
      if (document.visibilityState === 'visible') {
        setClock((now - start) / 1000);
      }
      raf = window.requestAnimationFrame(frame);
    }
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Плавный бегунок туда-обратно по кривой sin(x)/x (sinusoidal ease, 0 резких скачков!)
  const sincCycle = (clock % 5.0) / 5.0;
  const u = 0.5 - 0.5 * Math.cos(sincCycle * Math.PI * 2);
  const tracer = sampleSincPoint(u);

  // Плавная смена уравнений (2.8с на формулу с мягким fade+slide в начале и конце)
  const eqPeriod = 2.8;
  const eqIdx = Math.floor(clock / eqPeriod) % SPRIKI_EQUATIONS.length;
  const eqPhase = (clock % eqPeriod) / eqPeriod;
  const eqOpacity =
    eqPhase < 0.14 ? eqPhase / 0.14 : eqPhase > 0.86 ? (1 - eqPhase) / 0.14 : 1;
  const eqShiftY =
    eqPhase < 0.14 ? (1 - eqPhase / 0.14) * 5 : eqPhase > 0.86 ? -((eqPhase - 0.86) / 0.14) * 5 : 0;
  const cur = SPRIKI_EQUATIONS[eqIdx];

  // Плавный след коня (3-шаговый градиентный хвост)
  const knIdx = Math.floor(clock / 0.65) % KNIGHT_PATH.length;
  const k0 = KNIGHT_PATH[knIdx];
  const k1 = KNIGHT_PATH[(knIdx - 1 + KNIGHT_PATH.length) % KNIGHT_PATH.length];
  const k2 = KNIGHT_PATH[(knIdx - 2 + KNIGHT_PATH.length) % KNIGHT_PATH.length];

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
        padding: '12px 16px',
        marginBottom: 16,
      }}
    >
      {/* Полная гладкая кривая sin(x)/x + плавный бегунок и точка максимума */}
      <svg viewBox="0 0 124 34" width="124" height="34" fill="none" style={{ flexShrink: 0, overflow: 'visible' }}>
        <line x1="2" y1="24" x2="122" y2="24" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="62" y1="2" x2="62" y2="32" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2 3" />
        <path
          d={SINC_PATH_D}
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.28"
        />
        <path
          d={SINC_PATH_D}
          pathLength={100}
          stroke="var(--accent)"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeDasharray="100"
          strokeDashoffset={(1 - u) * 100}
        />
        <circle cx={62} cy={6} r="2.6" fill="#f59e0b" opacity="0.85" />
        <circle cx={tracer.x} cy={tracer.y} r="6.5" fill="var(--accent)" opacity="0.18" />
        <circle cx={tracer.x} cy={tracer.y} r="3.1" fill="var(--accent)" />
      </svg>

      {/* Мягко сменяющиеся уравнения без резких рывков */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flex: '1 1 200px',
          justifyContent: 'center',
          opacity: eqOpacity,
          transform: `translateY(${eqShiftY.toFixed(1)}px)`,
          willChange: 'opacity, transform',
        }}
      >
        <span className="badge badge-accent" style={{ fontSize: 10.5 }}>{cur.cat}</span>
        <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
          {cur.eq}
        </span>
      </div>

      {/* Плавная логическая сетка 4×4 с мягким 3-шаговым следом коня */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 8px)',
          gap: 2.5,
          flexShrink: 0,
        }}
      >
        {Array.from({ length: 16 }, (_, i) => {
          const level = i === k0 ? 3 : i === k1 ? 2 : i === k2 ? 1 : 0;
          return (
            <span
              key={i}
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background:
                  level === 3
                    ? 'var(--accent)'
                    : level === 2
                      ? 'rgba(11, 93, 107, 0.55)'
                      : level === 1
                        ? 'rgba(11, 93, 107, 0.24)'
                        : 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                transform: level === 3 ? 'scale(1.16)' : 'scale(1)',
                transition: 'background-color 360ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. ПОЛЬЗОВАТЕЛЬСКИЕ ПРОГРАММЫ — сборка модулей и прогресс каймы            */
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
