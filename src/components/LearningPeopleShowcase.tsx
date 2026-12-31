import { useEffect, useState } from 'react';

/**
 * Серия из 4 минималистичных 5-секундных сцен с людьми в анфас для вкладки «Обучение»:
 * 1. ОГЭ — задумчивый ученик с облачком мыслей и постепенным написанием школьных формул.
 * 2. ЕГЭ — ученица за партой пишет на листке.
 * 3. Программирование — парень сидит за ноутбуком и пишет код.
 * 4. Языки — женщина и мужчина общаются, из ртов вылетают слова на разных языках.
 */

type SceneId = 'oge' | 'ege' | 'code' | 'languages';

const SCENES: Array<{ id: SceneId; label: string }> = [
  { id: 'oge', label: 'ОГЭ' },
  { id: 'ege', label: 'ЕГЭ' },
  { id: 'code', label: 'Программирование' },
  { id: 'languages', label: 'Языки' },
];

const SCENE_DURATION_MS = 5000;

/* -------------------------------------------------------------------------- */
/* Сцена 1: ОГЭ — задумчивый ученик в анфас + облачко с формулами             */
/* -------------------------------------------------------------------------- */

const OGE_FORMULAS = ['a² + b² = c²', 'S = ½ · a · h', 'x = −b / 2a'];

function SceneOge({ t }: { t: number }) {
  // t ∈ [0..1] за ровно 5 секунд; делим на 3 формулы
  const slot = Math.min(2, Math.floor(t * 3));
  const localT = (t * 3) % 1;
  const formula = OGE_FORMULAS[slot];
  const typedLen = Math.min(
    formula.length,
    Math.ceil(Math.min(1, localT / 0.62) * formula.length),
  );
  const shown = formula.slice(0, typedLen);
  const cloudBob = Math.sin(t * Math.PI * 2) * 2.4;
  const headTilt = Math.sin(t * Math.PI * 2) * 1.5;

  return (
    <svg viewBox="0 0 420 140" width="100%" height="140" fill="none" role="img" aria-label="ОГЭ: задумчивый ученик и формулы в облачке мыслей">
      <g transform="translate(-42, 0)">
      {/* Лёгкий фон-подложка */}
      <circle cx="170" cy="84" r="48" fill="var(--accent-soft)" opacity="0.65" />

      {/* Ученик в анфас */}
      <g transform={`translate(170, 82)`}>
        {/* Плечи / кофта */}
        <path
          d="M-36 58 C-34 32, -18 22, 0 22 C18 22, 34 32, 36 58 Z"
          fill="#0b5d6b"
        />
        <path d="M-9 22 L0 31 L9 22" fill="#e0f1f4" />

        {/* Шея */}
        <rect x="-7" y="10" width="14" height="14" rx="5" fill="#f2c9a8" />

        {/* Голова с лёгким задумчивым наклоном */}
        <g transform={`rotate(${headTilt.toFixed(2)})`}>
          {/* Уши */}
          <circle cx="-19" cy="-4" r="4.5" fill="#eab994" />
          <circle cx="19" cy="-4" r="4.5" fill="#eab994" />
          {/* Лицо */}
          <ellipse cx="0" cy="-4" rx="19" ry="22" fill="#f5d1b4" />
          {/* Волосы */}
          <path
            d="M-20 -8 C-21 -26, -8 -31, 3 -30 C15 -29, 21 -20, 20 -8 C16 -17, 7 -19, -2 -17 C-10 -15, -16 -13, -20 -8 Z"
            fill="#1e293b"
          />
          {/* Брови (одна слегка приподнята — задумчивый вид) */}
          <path d="M-11 -10 Q-7 -12.5 -3 -11" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M4 -12.5 Q8 -15 12 -11.5" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" />
          {/* Глаза смотрят чуть вверх к облачку */}
          <circle cx="-7" cy="-5.5" r="2" fill="#0f172a" />
          <circle cx="8" cy="-5.5" r="2" fill="#0f172a" />
          <circle cx="-6.3" cy="-6.2" r="0.65" fill="#ffffff" />
          <circle cx="8.7" cy="-6.2" r="0.65" fill="#ffffff" />
          {/* Рот — спокойная задумчивая линия */}
          <path d="M-4 6 Q1 5 5 7" stroke="#9a5c44" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Рука у подбородка (чёткий согнутый рукав, манжета и кисть) */}
        <path
          d="M28 58 L20 35 L11 19"
          stroke="#084854"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="15" y1="26" x2="9" y2="29" stroke="#e0f1f4" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="6.5" cy="17.5" rx="6.5" ry="5" transform="rotate(-24 6.5 17.5)" fill="#f5d1b4" stroke="#e3b692" strokeWidth="0.9" />
        <circle cx="1.8" cy="14" r="2.3" fill="#f5d1b4" />
      </g>

      {/* Пузырьки мысли, идущие из головы */}
      <circle cx="206" cy={56 + cloudBob * 0.3} r="4.2" fill="var(--surface)" stroke="var(--accent-border)" strokeWidth="1.6" />
      <circle cx="222" cy={45 + cloudBob * 0.55} r="6.8" fill="var(--surface)" stroke="var(--accent-border)" strokeWidth="1.6" />

      {/* Облачко с мыслями */}
      <g transform={`translate(0, ${cloudBob.toFixed(1)})`}>
        <rect
          x="236"
          y="14"
          width="160"
          height="66"
          rx="33"
          fill="var(--surface)"
          stroke="var(--accent-border)"
          strokeWidth="1.8"
        />
        <text
          x="316"
          y="41"
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--accent)"
          fontSize="15.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {shown}
          <tspan opacity={Math.sin(t * Math.PI * 16) > 0 ? 1 : 0.15}>|</tspan>
        </text>
        {/* Малые точки-индикаторы смены формул с запасом воздуха */}
        {OGE_FORMULAS.map((_, i) => (
          <circle
            key={i}
            cx={304 + i * 12}
            cy={66}
            r={i === slot ? 2.6 : 1.9}
            fill={i === slot ? 'var(--accent)' : 'var(--border-strong)'}
          />
        ))}
      </g>
      </g>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Сцена 2: ЕГЭ — ученица в анфас пишет за партой на листке                   */
/* -------------------------------------------------------------------------- */

function SceneEge({ t }: { t: number }) {
  // 4 постепенно дописывающиеся строки ответа за 5 секунд
  const totalLines = 4;
  const lineProg = t * totalLines;
  const curLine = Math.min(totalLines - 1, Math.floor(lineProg));
  const curFrac = Math.min(1, lineProg - curLine);
  const penX = 188 + curFrac * 44;
  const penY = 104 + curLine * 5.2;
  const headNod = Math.sin(t * Math.PI * 8) * 1.1;

  return (
    <svg viewBox="0 0 420 140" width="100%" height="140" fill="none" role="img" aria-label="ЕГЭ: ученица пишет за партой на листке">
      <circle cx="210" cy="76" r="52" fill="var(--accent-soft)" opacity="0.55" />

      {/* Ученица в анфас */}
      <g transform="translate(210, 62)">
        {/* Волосы сзади */}
        <path
          d="M-24 -6 C-26 -30, -14 -34, 0 -34 C14 -34, 26 -30, 24 -6 L26 18 C16 24, -16 24, -26 18 Z"
          fill="#4b2e26"
        />
        {/* Плечи */}
        <path d="M-38 44 C-34 22, -18 14, 0 14 C18 14, 34 22, 38 44 Z" fill="#1e40af" />
        <path d="M-10 14 Q0 23 10 14" stroke="#ffffff" strokeWidth="2.4" fill="none" strokeLinecap="round" />

        {/* Шея */}
        <rect x="-6" y="4" width="12" height="12" rx="4" fill="#f2c9a8" />

        {/* Голова с лёгким наклоном к листку */}
        <g transform={`translate(0, ${headNod.toFixed(2)})`}>
          <ellipse cx="0" cy="-9" rx="18" ry="20" fill="#f6d5ba" />
          {/* Чёлка */}
          <path
            d="M-18 -13 C-16 -28, -4 -31, 0 -31 C10 -31, 18 -24, 18 -12 C12 -20, 2 -21, -6 -19 C-12 -18, -15 -16, -18 -13 Z"
            fill="#4b2e26"
          />
          {/* Глаза опущены на листок */}
          <path d="M-9 -6 Q-6 -4.2 -3 -6" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M3 -6 Q6 -4.2 9 -6" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" />
          {/* Улыбка сосредоточенности */}
          <path d="M-3.5 2 Q0 4 3.5 2" stroke="#a6644c" strokeWidth="1.5" strokeLinecap="round" />
          {/* Румянец */}
          <circle cx="-11" cy="-2" r="2.8" fill="#f472b6" opacity="0.22" />
          <circle cx="11" cy="-2" r="2.8" fill="#f472b6" opacity="0.22" />
        </g>
      </g>

      {/* Парта */}
      <rect x="116" y="96" width="188" height="10" rx="5" fill="var(--surface-subtle)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <rect x="128" y="106" width="164" height="32" rx="4" fill="var(--surface-subtle)" opacity="0.55" />

      {/* Листок экзаменационной работы */}
      <rect
        x="176"
        y="99"
        width="68"
        height="32"
        rx="3"
        fill="#ffffff"
        stroke="var(--border-strong)"
        strokeWidth="1.3"
      />
      {/* Написанные строки (постепенно появляются) */}
      {[0, 1, 2, 3].map((row) => {
        const frac = row < curLine ? 1 : row === curLine ? curFrac : 0;
        if (frac <= 0) return null;
        return (
          <line
            key={row}
            x1="186"
            y1={105 + row * 5.4}
            x2={186 + frac * (row === 3 ? 34 : 46)}
            y2={105 + row * 5.4}
            stroke="#0b5d6b"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        );
      })}

      {/* Левая рука придерживает листок */}
      <circle cx="174" cy="112" r="5.5" fill="#f6d5ba" />

      {/* Правая рука с ручкой, бегущей по строкам */}
      <g transform={`translate(${penX.toFixed(1)}, ${penY.toFixed(1)})`}>
        <line x1="0" y1="0" x2="10" y2="-16" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="0" y1="0" x2="2" y2="-3.2" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="7.5" cy="-6" r="5.2" fill="#f6d5ba" />
      </g>

      {/* Спокойный бейдж справа (подчеркивает формат бланка) */}
      <g transform="translate(274, 34)">
        <rect width="74" height="30" rx="8" fill="var(--surface)" stroke="var(--accent-border)" strokeWidth="1.4" />
        <text x="37" y="16" textAnchor="middle" dominantBaseline="central" fill="var(--accent)" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {Math.min(100, Math.round(t * 100))}%
        </text>
      </g>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Сцена 3: Программирование — парень за ноутбуком в анфас пишет код          */
/* -------------------------------------------------------------------------- */

const CODE_LINES = [
  'def solve(n):',
  '  ans = n * (n + 1)',
  '  return ans // 2',
];

function SceneCode({ t }: { t: number }) {
  const totalChars = CODE_LINES.reduce((s, l) => s + l.length, 0);
  const typedTotal = Math.min(totalChars, Math.floor(t * (totalChars + 8)));
  let left = typedTotal;
  const shownLines = CODE_LINES.map((line) => {
    if (left <= 0) return '';
    const slice = line.slice(0, left);
    left -= line.length;
    return slice;
  });

  const fingerTap = Math.sin(t * Math.PI * 22) * 1.4;

  return (
    <svg viewBox="0 0 420 140" width="100%" height="140" fill="none" role="img" aria-label="Программирование: парень сидит за ноутбуком и пишет код">
      <circle cx="152" cy="76" r="46" fill="var(--accent-soft)" opacity="0.6" />

      {/* Парень в анфас */}
      <g transform="translate(152, 66)">
        {/* Худи */}
        <path d="M-38 56 C-34 26, -18 16, 0 16 C18 16, 34 26, 38 56 Z" fill="#0f766e" />
        {/* Шея */}
        <rect x="-7" y="4" width="14" height="14" rx="5" fill="#f2c9a8" />
        {/* Уши */}
        <circle cx="-19" cy="-8" r="4.2" fill="#eab994" />
        <circle cx="19" cy="-8" r="4.2" fill="#eab994" />
        {/* Лицо */}
        <ellipse cx="0" cy="-8" rx="19" ry="21" fill="#f5d1b4" />
        {/* Волосы */}
        <path
          d="M-20 -12 C-21 -28, -9 -32, 2 -31 C14 -30, 21 -22, 20 -11 C15 -20, 6 -22, -4 -20 C-11 -18, -16 -16, -20 -12 Z"
          fill="#0f172a"
        />
        {/* Лёгкие очки (тонкий интеллектуальный акцент) */}
        <rect x="-13" y="-12" width="10.5" height="7.5" rx="3" stroke="#334155" strokeWidth="1.6" fill="rgba(94,234,212,0.12)" />
        <rect x="2.5" y="-12" width="10.5" height="7.5" rx="3" stroke="#334155" strokeWidth="1.6" fill="rgba(94,234,212,0.12)" />
        <line x1="-2.5" y1="-8.5" x2="2.5" y2="-8.5" stroke="#334155" strokeWidth="1.5" />
        {/* Глаза */}
        <circle cx="-7.7" cy="-8.2" r="1.7" fill="#0f172a" />
        <circle cx="7.7" cy="-8.2" r="1.7" fill="#0f172a" />
        {/* Спокойная полуулыбка */}
        <path d="M-3.5 3 Q0 5 3.5 3" stroke="#9a5c44" strokeWidth="1.5" strokeLinecap="round" />
      </g>

      {/* Пальцы слегка постукивают по клавиатуре */}
      <circle cx="122" cy={112 + fingerTap} r="4.6" fill="#f5d1b4" />
      <circle cx="182" cy={112 - fingerTap} r="4.6" fill="#f5d1b4" />

      {/* Ноутбук спереди */}
      <rect x="108" y="88" width="88" height="40" rx="6" fill="#1e293b" stroke="#475569" strokeWidth="1.6" />
      <rect x="96" y="126" width="112" height="6" rx="3" fill="#334155" />
      {/* Фирменный мини-значок S на крышке */}
      <path
        d="M157 102 H148 C145.5 102 144 103.5 144 105 C144 106.5 145.5 107.4 148 107.8"
        stroke="#5eead4"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M147 114 H156 C158.5 114 160 112.5 160 111 C160 109.5 158.5 108.6 156 108.2"
        stroke="#bae6fd"
        strokeWidth="2.3"
        strokeLinecap="round"
      />

      {/* Компактное окно кода справа, показывающее что он пишет */}
      <g transform="translate(226, 28)">
        <rect width="170" height="82" rx="10" fill="#0f172a" stroke="#334155" strokeWidth="1.4" />
        <circle cx="14" cy="14" r="2.6" fill="#f87171" />
        <circle cx="24" cy="14" r="2.6" fill="#fbbf24" />
        <circle cx="34" cy="14" r="2.6" fill="#34d399" />
        <line x1="0" y1="24" x2="170" y2="24" stroke="#1e293b" strokeWidth="1" />
        {shownLines.map((ln, idx) => (
          <text
            key={idx}
            x="12"
            y={42 + idx * 16}
            fill={idx === 0 ? '#c4b5fd' : idx === 2 ? '#5eead4' : '#e2e8f0'}
            fontSize="11.2"
            fontFamily="JetBrains Mono, monospace"
          >
            {ln}
            {idx === shownLines.findLastIndex((x) => x.length > 0) && Math.sin(t * Math.PI * 14) > 0 && (
              <tspan fill="#5eead4">|</tspan>
            )}
          </text>
        ))}
      </g>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Сцена 4: Языки — женщина и мужчина в анфас, слова на разных языках         */
/* -------------------------------------------------------------------------- */

const WOMAN_WORDS = ['Hello!', 'Bonjour!', 'Ciao!'];
const MAN_WORDS = ['Привет!', '¡Hola!', 'Danke!'];

function FloatingWord({
  word,
  x,
  baseY,
  progress,
  accent,
}: {
  word: string;
  x: number;
  baseY: number;
  progress: number; // 0..1
  accent: string;
}) {
  if (progress <= 0 || progress >= 1) return null;
  const y = baseY - progress * 34;
  const opacity = progress < 0.2 ? progress / 0.2 : progress > 0.72 ? (1 - progress) / 0.28 : 1;
  const scale = 0.88 + Math.sin(Math.min(1, progress * 2) * Math.PI * 0.5) * 0.12;
  const w = Math.max(54, word.length * 8.4 + 18);

  return (
    <g
      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(2)})`}
      opacity={opacity.toFixed(2)}
    >
      <rect
        x={-w / 2}
        y={-12}
        width={w}
        height="24"
        rx="12"
        fill="var(--surface)"
        stroke={accent}
        strokeWidth="1.5"
      />
      <text
        x="0"
        y="0.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill={accent}
        fontSize="11.5"
        fontWeight="700"
        fontFamily="Inter, system-ui, sans-serif"
      >
        {word}
      </text>
    </g>
  );
}

function SceneLanguages({ t }: { t: number }) {
  // 3 реплики от женщины и 3 от мужчины с плавным чередованием за 5 секунд
  const wSlot = Math.floor(t * 3) % WOMAN_WORDS.length;
  const wProg = (t * 3) % 1;
  const mPhase = t * 3 - 0.48;
  const mSlot = Math.max(0, Math.floor(mPhase)) % MAN_WORDS.length;
  const mProg = mPhase >= 0 ? mPhase % 1 : 0;

  const wSpeaking = wProg > 0.04 && wProg < 0.42;
  const mSpeaking = mProg > 0.04 && mProg < 0.42;

  return (
    <svg viewBox="0 0 420 140" width="100%" height="140" fill="none" role="img" aria-label="Языки: женщина и мужчина общаются на разных языках">
      <circle cx="136" cy="84" r="42" fill="#e0f1f4" opacity="0.7" />
      <circle cx="284" cy="84" r="42" fill="#dbeafe" opacity="0.7" />

      {/* Женщина слева (анфас) */}
      <g transform={`translate(136, 84) translate(0, ${wSpeaking ? -1.4 : 0})`}>
        {/* Волосы каре */}
        <path
          d="M-22 -4 C-24 -27, -12 -32, 0 -32 C12 -32, 24 -27, 22 -4 L24 18 C14 23, -14 23, -24 18 Z"
          fill="#6b3410"
        />
        {/* Плечи */}
        <path d="M-32 56 C-30 30, -16 20, 0 20 C16 20, 30 30, 32 56 Z" fill="#0b5d6b" />
        <rect x="-6" y="10" width="12" height="12" rx="4" fill="#f6d5ba" />
        <ellipse cx="0" cy="-4" rx="17" ry="19" fill="#f8dbc4" />
        <path
          d="M-17 -9 C-14 -24, -4 -26, 2 -26 C11 -26, 17 -19, 17 -8 C11 -16, 1 -17, -7 -15 C-12 -14, -15 -12, -17 -9 Z"
          fill="#6b3410"
        />
        <circle cx="-6" cy="-4" r="1.8" fill="#0f172a" />
        <circle cx="6" cy="-4" r="1.8" fill="#0f172a" />
        <circle cx="-10" cy="0" r="2.6" fill="#f472b6" opacity="0.24" />
        <circle cx="10" cy="0" r="2.6" fill="#f472b6" opacity="0.24" />
        {/* Рот (открывается при реплике) */}
        {wSpeaking ? (
          <ellipse cx="0" cy="6.5" rx="3.8" ry="2.8" fill="#a6523c" />
        ) : (
          <path d="M-4 6 Q0 8.5 4 6" stroke="#a6523c" strokeWidth="1.6" strokeLinecap="round" />
        )}
      </g>

      {/* Мужчина справа (анфас) */}
      <g transform={`translate(284, 84) translate(0, ${mSpeaking ? -1.4 : 0})`}>
        {/* Плечи */}
        <path d="M-34 56 C-32 30, -16 20, 0 20 C16 20, 32 30, 34 56 Z" fill="#1d4ed8" />
        <rect x="-6.5" y="10" width="13" height="12" rx="4" fill="#eec3a0" />
        <circle cx="-17.5" cy="-4" r="3.8" fill="#e6b691" />
        <circle cx="17.5" cy="-4" r="3.8" fill="#e6b691" />
        <ellipse cx="0" cy="-4" rx="17.5" ry="20" fill="#f2cba9" />
        <path
          d="M-18 -8 C-19 -25, -8 -29, 2 -28 C12 -27, 19 -19, 18 -8 C14 -17, 5 -18, -3 -16 C-10 -15, -14 -13, -18 -8 Z"
          fill="#1e293b"
        />
        <circle cx="-6" cy="-4" r="1.8" fill="#0f172a" />
        <circle cx="6" cy="-4" r="1.8" fill="#0f172a" />
        {mSpeaking ? (
          <ellipse cx="0" cy="6.5" rx="3.8" ry="2.6" fill="#8f4c36" />
        ) : (
          <path d="M-4 6 Q0 8.2 4 6" stroke="#8f4c36" strokeWidth="1.6" strokeLinecap="round" />
        )}
      </g>

      {/* Вылетающие слова из ртов на разных языках (разведены с запасом, без перекрытий) */}
      <FloatingWord
        word={WOMAN_WORDS[wSlot]}
        x={136 + wProg * 14}
        baseY={60}
        progress={wProg}
        accent="#0b5d6b"
      />
      <FloatingWord
        word={MAN_WORDS[mSlot]}
        x={284 - mProg * 14}
        baseY={60}
        progress={mProg}
        accent="#1d4ed8"
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Общий контейнер с порядком сцен (ровно по 5 секунд на каждую)              */
/* -------------------------------------------------------------------------- */

export function LearningPeopleShowcase() {
  const [elapsedTotal, setElapsedTotal] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (paused) return;
    let raf = 0;
    let last = performance.now();
    function tick(now: number) {
      if (now - last >= 33) {
        const delta = Math.min(now - last, 100);
        last = now;
        if (!document.hidden) setElapsedTotal((prev) => prev + delta);
      }
      raf = window.requestAnimationFrame(tick);
    }
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [paused]);

  const totalCycle = SCENE_DURATION_MS * SCENES.length;
  const cyclePos = elapsedTotal % totalCycle;
  const sceneIdx = Math.floor(cyclePos / SCENE_DURATION_MS) % SCENES.length;
  const t = (cyclePos % SCENE_DURATION_MS) / SCENE_DURATION_MS;

  function jumpToScene(idx: number) {
    setElapsedTotal(idx * SCENE_DURATION_MS + (paused ? SCENE_DURATION_MS * 0.4 : 0));
  }

  return (
    <div
      className="card"
      style={{
        padding: '8px 14px 10px',
        marginBottom: 14,
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>Предпросмотр учебных разделов</span><button type="button" className="btn btn-ghost btn-sm" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? 'Воспроизвести' : 'Пауза'}</button></div>
      {/* Все 4 сцены смонтированы одновременно — плавный перекрёстный fade + glide без рывков */}
      <div
        style={{
          position: 'relative',
          height: 126,
          width: '100%',
        }}
      >
        {SCENES.map((sc, i) => {
          const isCur = i === sceneIdx;
          const sceneT = isCur ? t : i === (sceneIdx - 1 + SCENES.length) % SCENES.length ? 1 : 0;
          return (
            <div
              key={sc.id}
              aria-hidden={!isCur}
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                opacity: isCur ? 1 : 0,
                transform: isCur ? 'translateY(0) scale(1)' : 'translateY(8px) scale(0.985)',
                transition: 'opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
                pointerEvents: 'none',
              }}
            >
              {sc.id === 'oge' && <SceneOge t={sceneT} />}
              {sc.id === 'ege' && <SceneEge t={sceneT} />}
              {sc.id === 'code' && <SceneCode t={sceneT} />}
              {sc.id === 'languages' && <SceneLanguages t={sceneT} />}
            </div>
          );
        })}
      </div>

      {/* Подписи по порядку с плавным 5-секундным индикатором */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '0.72fr 0.72fr 1.66fr 0.9fr',
          gap: 6,
          marginTop: 6,
          paddingTop: 8,
          borderTop: '1px solid var(--border)',
        }}
      >
        {SCENES.map((sc, i) => {
          const isCur = i === sceneIdx;
          return (
            <button
              key={sc.id}
              type="button"
              aria-label={`Предпросмотр: ${sc.label}`}
              aria-pressed={isCur}
              onClick={() => jumpToScene(i)}
              style={{
                border: 'none',
                background: 'transparent',
                padding: '2px 0 0',
                cursor: 'pointer',
                textAlign: 'center',
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontSize: 'clamp(10px, 2.7vw, 12px)',
                  fontWeight: isCur ? 700 : 500,
                  color: isCur ? 'var(--accent)' : 'var(--text-muted)',
                  marginBottom: 5,
                  whiteSpace: 'nowrap',
                  transition: 'color 260ms ease',
                }}
              >
                {sc.label}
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
                    height: '100%',
                    borderRadius: 999,
                    background: 'var(--accent)',
                    width: isCur ? `${(t * 100).toFixed(1)}%` : i < sceneIdx ? '100%' : '0%',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
