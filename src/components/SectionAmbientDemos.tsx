import { useEffect, useState } from 'react';

/**
 * Компактные минималистичные анимации для главных страниц разделов
 * (в едином спокойном стиле с визуализацией сортировки пузырьком в «Спринт-защите»).
 * Учитывают предпочтение уменьшенного движения и ограничивают частоту перерисовки.
 */

/* -------------------------------------------------------------------------- */
/* 1. ОБЗОР — живой недельный ритм Spriq (в духе сетки активности ниже)       */
/* -------------------------------------------------------------------------- */

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const OVERVIEW_FOCUS = [
  'ЕГЭ и ОГЭ',
  'Практика кода',
  'Сприки и логика',
  'Защита проектов',
];

export function OverviewPulseDemo() {
  const [clock, setClock] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const start = performance.now();
    let last = start;
    function frame(now: number) {
      if (now - last >= 33 && !document.hidden) { last = now; setClock(Math.max(0, (now - start) / 1000)); }
      raf = window.requestAnimationFrame(frame);
    }
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const safeClock = Math.max(0, clock);
  const focusPeriod = 3.2;
  const focusIdx = Math.floor(safeClock / focusPeriod) % OVERVIEW_FOCUS.length;
  const fPhase = (safeClock % focusPeriod) / focusPeriod;
  const fOpacity =
    fPhase < 0.14 ? fPhase / 0.14 : fPhase > 0.86 ? (1 - fPhase) / 0.14 : 1;
  const fShiftY =
    fPhase < 0.14 ? (1 - fPhase / 0.14) * 4 : fPhase > 0.86 ? -((fPhase - 0.86) / 0.14) * 4 : 0;

  return (
    <div
      className="ambient-strip"
      aria-hidden="true"
      style={{
        maxWidth: 440,
        width: '100%',
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      {/* 7-дневный дышащий ритм — рифмуется с сеткой посещаемости */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7, height: 36 }}>
        {WEEK_DAYS.map((day, i) => {
          const wave = 0.5 + 0.5 * Math.sin(clock * 2.2 - i * 0.62);
          const barH = 10 + wave * 18;
          const bg =
            wave > 0.72
              ? 'var(--accent)'
              : wave > 0.42
                ? 'rgba(11, 93, 107, 0.58)'
                : 'rgba(11, 93, 107, 0.24)';
          return (
            <div
              key={day}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
              }}
            >
              <span
                style={{
                  width: 11,
                  height: `${barH.toFixed(1)}px`,
                  borderRadius: 4,
                  background: bg,
                }}
              />
              <span
                className="mono"
                style={{
                  fontSize: 9,
                  lineHeight: 1,
                  color: wave > 0.72 ? 'var(--accent)' : 'var(--text-muted)',
                  fontWeight: wave > 0.72 ? 700 : 500,
                }}
              >
                {day}
              </span>
            </div>
          );
        })}
      </div>

      <div style={{ width: 1, height: 28, background: 'var(--border)' }} />

      {/* Плавная смена текущего направления в фокусе дня */}
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 10.5,
            color: 'var(--text-muted)',
            marginBottom: 2,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--accent)',
              transform: `scale(${(0.85 + 0.35 * (0.5 + 0.5 * Math.sin(clock * 4))).toFixed(2)})`,
            }}
          />
          <span>Фокус дня</span>
        </div>
        <div
          style={{
            fontSize: 13.5,
            fontWeight: 700,
            color: 'var(--text)',
            opacity: fOpacity,
            transform: `translateY(${fShiftY.toFixed(1)}px)`,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {OVERVIEW_FOCUS[focusIdx]}
        </div>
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
  const [clock, setClock] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const start = performance.now();
    let last = start;
    function frame(now: number) {
      if (now - last >= 33 && !document.hidden) { last = now; setClock(Math.max(0, (now - start) / 1000)); }
      raf = window.requestAnimationFrame(frame);
    }
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const safeClock = Math.max(0, clock);
  const sincCycle = (safeClock % 4.6) / 4.6;
  const u = 0.5 - 0.5 * Math.cos(sincCycle * Math.PI * 2);
  const tracer = sampleSincPoint(u);

  const eqPeriod = 2.6;
  const eqIdx = Math.floor(safeClock / eqPeriod) % SPRIKI_EQUATIONS.length;
  const eqPhase = (safeClock % eqPeriod) / eqPeriod;
  const eqOpacity =
    eqPhase < 0.14 ? eqPhase / 0.14 : eqPhase > 0.86 ? (1 - eqPhase) / 0.14 : 1;
  const eqShiftY =
    eqPhase < 0.14 ? (1 - eqPhase / 0.14) * 5 : eqPhase > 0.86 ? -((eqPhase - 0.86) / 0.14) * 5 : 0;
  const cur = SPRIKI_EQUATIONS[eqIdx] ?? SPRIKI_EQUATIONS[0];

  const knIdx = Math.floor(safeClock / 0.62) % KNIGHT_PATH.length;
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
        padding: '10px 16px',
        marginBottom: 14,
      }}
    >
      <svg viewBox="0 0 124 34" width="124" height="34" fill="none" style={{ flexShrink: 0, overflow: 'visible' }}>
        <line x1="2" y1="24" x2="122" y2="24" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="62" y1="2" x2="62" y2="32" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2 3" />
        <path d={SINC_PATH_D} stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" opacity="0.28" />
        <path
          d={SINC_PATH_D}
          pathLength={100}
          stroke="var(--accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="100"
          strokeDashoffset={(1 - u) * 100}
        />
        <circle cx={62} cy={6} r="2.6" fill="#f59e0b" opacity="0.85" />
        <circle cx={tracer.x} cy={tracer.y} r="6.5" fill="var(--accent)" opacity="0.18" />
        <circle cx={tracer.x} cy={tracer.y} r="3.1" fill="var(--accent)" />
      </svg>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flex: '1 1 200px',
          justifyContent: 'center',
          opacity: eqOpacity,
          transform: `translateY(${eqShiftY.toFixed(1)}px)`,
        }}
      >
        <span className="badge badge-accent" style={{ fontSize: 10.5 }}>{cur.cat}</span>
        <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
          {cur.eq}
        </span>
      </div>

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
                      ? 'rgba(11, 93, 107, 0.58)'
                      : level === 1
                        ? 'rgba(11, 93, 107, 0.24)'
                        : 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                transform: level === 3 ? 'scale(1.16)' : 'scale(1)',
                transition: 'background-color 320ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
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
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setStep((s) => (s + 1) % (COURSE_BLOCKS.length + 2));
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
