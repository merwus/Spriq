import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Sparkles, TrendingUp } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';

export interface ServerDemandPayload {
  days: number;
  cutoff: string;
  demandByCategory: Record<string, number>;
  coursesByCategory: Record<string, number>;
  demandByKeyword: Record<string, number>;
}

interface CourseCloudMapProps {
  courses: CustomCourse[];
  matchingCourses: CustomCourse[];
  serverDemand: ServerDemandPayload | null;
  searchQuery: string;
  selectedCategory: string;
  selectedSubId: string | null;
  selectedKeyword: string | null;
  selectedLevel: string;
  selectedStepType: CustomStepType | 'ALL';
  onSelectCategory: (category: string) => void;
  onSelectSubDomain: (category: string, sub: CloudSubDomain | null) => void;
  onSelectKeyword: (keyword: string | null) => void;
  onResetFilters: () => void;
}

interface ScallopedShape {
  id: string;
  /** Внешний контур плоского снизу, пышного сверху облака. */
  path: string;
  /** Деликатные внутренние дуги-складки между клубами (как на эскизе). */
  creases: string[];
  labelX: number;
  labelY: number;
}

interface SubWingShape extends ScallopedShape {
  subId: string;
  label: string;
  demand3m: number;
  keywords: string[];
  /** Оттенок крыла (чуть темнее/насыщеннее родителя, в той же гамме). */
  fillLight: string;
  fillDark: string;
  textDarkBg: boolean;
  /** Спереди или позади основного тела облака. */
  layer: 'behind' | 'front';
  fontSize: number;
}

interface IllustratedCloud {
  category: string;
  shortLabel: string;
  demand3m: number;
  body: ScallopedShape;
  bodyFillLightTop: string;
  bodyFillLightBottom: string;
  bodyFillDarkTop: string;
  bodyFillDarkBottom: string;
  strokeLight: string;
  strokeDark: string;
  accent: string;
  titleSize: number;
  wings: SubWingShape[];
  /** Порядок глубины по умолчанию (меньше = сзади). */
  zBase: number;
}

/**
 * Генерирует аккуратное облако с ровным скруглённым основанием и 3 пышными дугами сверху.
 */
function makeCloud(
  x: number,
  yBottom: number,
  w: number,
  h: number,
  tallSide: 'left' | 'right' | 'center' = 'right',
): { path: string; creases: string[] } {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const r = Math.min(28, h * 0.24);

  const hL = tallSide === 'left' ? h * 0.86 : tallSide === 'center' ? h * 0.56 : h * 0.54;
  const hM = tallSide === 'center' ? h : h * 0.78;
  const hR = tallSide === 'right' ? h : tallSide === 'center' ? h * 0.58 : h * 0.58;

  const p1x = x0 + w * 0.23;
  const p1y = yBottom - hL * 0.80;
  const p2x = x0 + w * 0.52;
  const p2y = yBottom - Math.max(hL, hM) * 0.90;
  const p3x = x0 + w * 0.80;

  const path = [
    `M ${x0 + r} ${yBottom}`,
    `Q ${x0 - w * 0.04} ${yBottom} ${x0 + w * 0.01} ${yBottom - hL * 0.42}`,
    `C ${x0 - w * 0.03} ${yBottom - hL * 0.92} ${x0 + w * 0.14} ${yBottom - hL * 1.06} ${p1x} ${p1y}`,
    `C ${p1x + w * 0.01} ${yBottom - Math.max(hL, hM) * 1.08} ${p2x - w * 0.06} ${yBottom - Math.max(hL, hM) * 1.12} ${p2x} ${p2y}`,
    `C ${p2x + w * 0.04} ${yBottom - hR * 1.18} ${x1 - w * 0.05} ${yBottom - hR * 1.16} ${x1 - w * 0.04} ${yBottom - hR * 0.52}`,
    `C ${x1 + w * 0.04} ${yBottom - hR * 0.28} ${x1 + w * 0.02} ${yBottom} ${x1 - r} ${yBottom}`,
    `Z`,
  ].join(' ');

  // Короткие дуги-складки между клубами — фирменный штрих рисованного облака
  const creases = [
    `M ${p1x} ${p1y} Q ${p1x + w * 0.09} ${p1y + h * 0.04} ${p1x + w * 0.13} ${p1y + h * 0.18}`,
    `M ${p2x} ${p2y} Q ${p2x - w * 0.02} ${p2y + h * 0.16} ${p2x + w * 0.04} ${p2y + h * 0.25}`,
    `M ${p3x - w * 0.01} ${yBottom - hR * 0.62} Q ${p3x + w * 0.02} ${yBottom - hR * 0.42} ${p3x - w * 0.04} ${yBottom - hR * 0.28}`,
  ];
  return { path, creases };
}

/**
 * Генерирует боковое крыло-отросток (как «Python» на эскизе),
 * плотно примыкающее к правому или левому борту родительского облака.
 */
function makeWing(
  side: 'left' | 'right',
  anchorX: number,
  yBottom: number,
  w: number,
  h: number,
): { path: string; creases: string[] } {
  const dir = side === 'right' ? 1 : -1;
  const xOuter = anchorX + dir * w;
  const xMid = anchorX + dir * w * 0.58;
  const yTop = yBottom - h;
  const path = [
    `M ${anchorX - dir * 18} ${yBottom}`,
    `L ${anchorX - dir * 18} ${yBottom - h * 0.90}`,
    `C ${anchorX + dir * w * 0.24} ${yTop - h * 0.20} ${xMid + dir * w * 0.20} ${yTop + h * 0.02} ${xMid + dir * w * 0.06} ${yBottom - h * 0.50}`,
    `C ${xOuter + dir * w * 0.08} ${yBottom - h * 0.56} ${xOuter + dir * w * 0.12} ${yBottom - h * 0.06} ${xOuter - dir * 14} ${yBottom}`,
    `Z`,
  ].join(' ');

  const creases = [
    `M ${xMid + dir * w * 0.06} ${yBottom - h * 0.50} Q ${xMid - dir * w * 0.07} ${yBottom - h * 0.44} ${xMid - dir * w * 0.13} ${yBottom - h * 0.26}`,
  ];
  return { path, creases };
}

/**
 * Небольшая верхняя лопасть-корона, выглядывающая из-за плеча родительского облака.
 */
function makeCrownWing(
  x: number,
  yBase: number,
  w: number,
  h: number,
): { path: string; creases: string[] } {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const path = [
    `M ${x0} ${yBase}`,
    `C ${x0 - w * 0.08} ${yBase - h * 0.72} ${x0 + w * 0.22} ${yBase - h * 1.15} ${x} ${yBase - h * 0.88}`,
    `C ${x + w * 0.22} ${yBase - h * 1.18} ${x1 + w * 0.08} ${yBase - h * 0.68} ${x1} ${yBase}`,
    `Z`,
  ].join(' ');
  const creases = [
    `M ${x} ${yBase - h * 0.88} Q ${x - w * 0.04} ${yBase - h * 0.62} ${x + w * 0.03} ${yBase - h * 0.46}`,
  ];
  return { path, creases };
}

function buildCloudScene(): IllustratedCloud[] {
  const byCat = new Map(CLOUD_DOMAINS.map((d) => [d.category, d]));
  const kwOf = (cat: string, subId: string) =>
    byCat.get(cat)?.subdomains.find((s) => s.id === subId)?.keywords ?? [];
  const dOf = (cat: string, subId: string) =>
    byCat.get(cat)?.subdomains.find((s) => s.id === subId)?.demand3m ?? 0;

  // 1. ЦЕНТР-ГЕРОЙ: ПРОГРАММИРОВАНИЕ (вдохновлено эскизом: лаймовое тело + тёмно-зелёный Python справа!)
  const progBody = makeCloud(556, 404, 380, 198, 'right');
  const progPy = makeWing('right', 716, 404, 152, 162);
  const progJs = makeWing('left', 392, 404, 134, 144);
  const progSql = makeCrownWing(444, 272, 138, 66);
  const progGo = makeCrownWing(678, 252, 126, 58);

  // 2. ЯЗЫКИ (слева, вплотную к Программированию)
  const langBody = makeCloud(190, 316, 210, 114, 'right');
  const langSrs = makeWing('left', 106, 316, 76, 86);
  const langEn = makeCrownWing(244, 232, 118, 52);

  // 3. БИЗНЕС И ФИНАНСЫ (справа, вплотную к крылу Python!)
  const finBody = makeCloud(996, 314, 212, 112, 'left');
  const finInv = makeWing('right', 1076, 314, 80, 84);
  const finBud = makeCrownWing(938, 230, 116, 50);

  // 4. ПРОДУКТИВНОСТЬ (верх-лево, выглядывает из-за центрального облака)
  const prodBody = makeCloud(416, 196, 174, 88, 'center');
  const prodHab = makeCrownWing(416, 126, 98, 38);

  // 5. ИСТОРИЯ И ГУМ. (верх-право, выглядывает из-за центрального облака)
  const histBody = makeCloud(766, 200, 196, 98, 'right');
  const histLit = makeWing('right', 844, 200, 74, 72);

  // 6. МАТЕМАТИКА И НАУКА (нижний-левый горизонт)
  const mathBody = makeCloud(336, 520, 216, 110, 'right');
  const mathSci = makeWing('left', 246, 520, 82, 82);

  // 7. ЭКЗАМЕНЫ (нижний-правый горизонт)
  const examBody = makeCloud(846, 520, 208, 108, 'left');
  const examOge = makeWing('right', 930, 520, 74, 78);

  // 8. ДИЗАЙН (дальний левый край)
  const desBody = makeCloud(136, 466, 146, 82, 'center');

  // 9. ЗДОРОВЬЕ (дальний правый край)
  const healthBody = makeCloud(1046, 466, 146, 80, 'center');

  return [
    {
      category: 'Личная эффективность',
      shortLabel: 'Продуктивность',
      demand3m: byCat.get('Личная эффективность')?.demand3m ?? 1460,
      zBase: 1,
      body: { id: 'prod_body', ...prodBody, labelX: 416, labelY: 162 },
      bodyFillLightTop: '#e3e9f4',
      bodyFillLightBottom: '#cbd5e6',
      bodyFillDarkTop: '#3a465e',
      bodyFillDarkBottom: '#283144',
      strokeLight: '#283344',
      strokeDark: '#94a3b8',
      accent: '#475569',
      titleSize: 12.5,
      wings: [
        {
          id: 'prod_hab',
          subId: 'sub_habits',
          label: 'Привычки',
          demand3m: dOf('Личная эффективность', 'sub_habits'),
          keywords: kwOf('Личная эффективность', 'sub_habits'),
          ...prodHab,
          labelX: 416,
          labelY: 108,
          fillLight: '#aebcd4',
          fillDark: '#4d5d7a',
          textDarkBg: false,
          layer: 'behind',
          fontSize: 9.8,
        },
      ],
    },
    {
      category: 'История и гуманитарные',
      shortLabel: 'История',
      demand3m: byCat.get('История и гуманитарные')?.demand3m ?? 1920,
      zBase: 2,
      body: { id: 'hist_body', ...histBody, labelX: 754, labelY: 158 },
      bodyFillLightTop: '#e6d8fc',
      bodyFillLightBottom: '#cdb4f8',
      bodyFillDarkTop: '#513782',
      bodyFillDarkBottom: '#39255e',
      strokeLight: '#2f1e4f',
      strokeDark: '#c4b5fd',
      accent: '#7c3aed',
      titleSize: 13.5,
      wings: [
        {
          id: 'hist_lit',
          subId: 'sub_humanities',
          label: 'Лит.',
          demand3m: dOf('История и гуманитарные', 'sub_humanities'),
          keywords: kwOf('История и гуманитарные', 'sub_humanities'),
          ...histLit,
          labelX: 882,
          labelY: 174,
          fillLight: '#8a5de0',
          fillDark: '#6c42be',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10.5,
        },
      ],
    },
    {
      category: 'Иностранные языки',
      shortLabel: 'Языки',
      demand3m: byCat.get('Иностранные языки')?.demand3m ?? 4120,
      zBase: 3,
      body: { id: 'lang_body', ...langBody, labelX: 194, labelY: 274 },
      bodyFillLightTop: '#cce0ff',
      bodyFillLightBottom: '#9fc3fb',
      bodyFillDarkTop: '#264d8f',
      bodyFillDarkBottom: '#1a3666',
      strokeLight: '#172c52',
      strokeDark: '#93c5fd',
      accent: '#2563eb',
      titleSize: 15,
      wings: [
        {
          id: 'lang_en',
          subId: 'sub_en_core',
          label: 'Английский',
          demand3m: dOf('Иностранные языки', 'sub_en_core'),
          keywords: kwOf('Иностранные языки', 'sub_en_core'),
          ...langEn,
          labelX: 244,
          labelY: 212,
          fillLight: '#3b82f6',
          fillDark: '#2563eb',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10.5,
        },
        {
          id: 'lang_srs',
          subId: 'sub_vocab_srs',
          label: 'SM-2',
          demand3m: dOf('Иностранные языки', 'sub_vocab_srs'),
          keywords: kwOf('Иностранные языки', 'sub_vocab_srs'),
          ...langSrs,
          labelX: 66,
          labelY: 288,
          fillLight: '#2563eb',
          fillDark: '#1d4ed8',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10.5,
        },
      ],
    },
    {
      category: 'Бизнес и финансы',
      shortLabel: 'Финансы',
      demand3m: byCat.get('Бизнес и финансы')?.demand3m ?? 3480,
      zBase: 4,
      body: { id: 'fin_body', ...finBody, labelX: 992, labelY: 272 },
      bodyFillLightTop: '#ffebb0',
      bodyFillLightBottom: '#fcd36d',
      bodyFillDarkTop: '#7a5816',
      bodyFillDarkBottom: '#573d0e',
      strokeLight: '#402c0a',
      strokeDark: '#fcd34d',
      accent: '#d97706',
      titleSize: 14.5,
      wings: [
        {
          id: 'fin_bud',
          subId: 'sub_personal_fin',
          label: 'Бюджет',
          demand3m: dOf('Бизнес и финансы', 'sub_personal_fin'),
          keywords: kwOf('Бизнес и финансы', 'sub_personal_fin'),
          ...finBud,
          labelX: 938,
          labelY: 210,
          fillLight: '#f59e0b',
          fillDark: '#d97706',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10.5,
        },
        {
          id: 'fin_inv',
          subId: 'sub_invest',
          label: 'Инвест.',
          demand3m: dOf('Бизнес и финансы', 'sub_invest'),
          keywords: kwOf('Бизнес и финансы', 'sub_invest'),
          ...finInv,
          labelX: 1118,
          labelY: 288,
          fillLight: '#d97706',
          fillDark: '#b45309',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10,
        },
      ],
    },
    {
      // ГЛАВНОЕ ОБЛАКО — точно в стилистике пользовательского эскиза!
      category: 'Программирование',
      shortLabel: 'Программирование',
      demand3m: byCat.get('Программирование')?.demand3m ?? 6840,
      zBase: 5,
      body: { id: 'prog_body', ...progBody, labelX: 556, labelY: 320 },
      bodyFillLightTop: '#c4f244',
      bodyFillLightBottom: '#9fd921',
      bodyFillDarkTop: '#679c18',
      bodyFillDarkBottom: '#477010',
      strokeLight: '#141a12',
      strokeDark: '#d9f99d',
      accent: '#16a34a',
      titleSize: 22,
      wings: [
        {
          id: 'prog_sql',
          subId: 'sub_sql_data',
          label: 'SQL',
          demand3m: dOf('Программирование', 'sub_sql_data'),
          keywords: kwOf('Программирование', 'sub_sql_data'),
          ...progSql,
          labelX: 444,
          labelY: 242,
          fillLight: '#6ad13a',
          fillDark: '#3f8f22',
          textDarkBg: false,
          layer: 'behind',
          fontSize: 12,
        },
        {
          id: 'prog_go',
          subId: 'sub_sys_cs',
          label: 'Go / Rust',
          demand3m: dOf('Программирование', 'sub_sys_cs'),
          keywords: kwOf('Программирование', 'sub_sys_cs'),
          ...progGo,
          labelX: 678,
          labelY: 226,
          fillLight: '#36b56c',
          fillDark: '#23804c',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 11,
        },
        {
          id: 'prog_js',
          subId: 'sub_js_web',
          label: 'JS / Web',
          demand3m: dOf('Программирование', 'sub_js_web'),
          keywords: kwOf('Программирование', 'sub_js_web'),
          ...progJs,
          labelX: 332,
          labelY: 348,
          fillLight: '#49bf55',
          fillDark: '#2d8a3a',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 13,
        },
        {
          // ПРАВОЕ ИЗУМРУДНОЕ КРЫЛО «Python» — 1 в 1 с эскиза пользователя!
          id: 'prog_py',
          subId: 'sub_py_ai',
          label: 'Python',
          demand3m: dOf('Программирование', 'sub_py_ai'),
          keywords: kwOf('Программирование', 'sub_py_ai'),
          ...progPy,
          labelX: 794,
          labelY: 342,
          fillLight: '#1fa652',
          fillDark: '#16803e',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 17,
        },
      ],
    },
    {
      category: 'Дизайн и творчество',
      shortLabel: 'Дизайн',
      demand3m: byCat.get('Дизайн и творчество')?.demand3m ?? 1180,
      zBase: 6,
      body: { id: 'des_body', ...desBody, labelX: 136, labelY: 432 },
      bodyFillLightTop: '#fdd4e2',
      bodyFillLightBottom: '#f7a9c4',
      bodyFillDarkTop: '#7a2f4b',
      bodyFillDarkBottom: '#571f35',
      strokeLight: '#471528',
      strokeDark: '#f9a8d4',
      accent: '#e11d48',
      titleSize: 13.5,
      wings: [],
    },
    {
      category: 'Медицина и здоровье',
      shortLabel: 'Здоровье',
      demand3m: byCat.get('Медицина и здоровье')?.demand3m ?? 1090,
      zBase: 7,
      body: { id: 'health_body', ...healthBody, labelX: 1046, labelY: 434 },
      bodyFillLightTop: '#c4f5e9',
      bodyFillLightBottom: '#8be6cf',
      bodyFillDarkTop: '#1d6152',
      bodyFillDarkBottom: '#134238',
      strokeLight: '#0f3830',
      strokeDark: '#6ee7b7',
      accent: '#0d9488',
      titleSize: 13.5,
      wings: [],
    },
    {
      category: 'Математика и наука',
      shortLabel: 'Математика',
      demand3m: byCat.get('Математика и наука')?.demand3m ?? 3190,
      zBase: 8,
      body: { id: 'math_body', ...mathBody, labelX: 344, labelY: 478 },
      bodyFillLightTop: '#bcecff',
      bodyFillLightBottom: '#7fd6fa',
      bodyFillDarkTop: '#1b5578',
      bodyFillDarkBottom: '#123b54',
      strokeLight: '#103147',
      strokeDark: '#7dd3fc',
      accent: '#0284c7',
      titleSize: 15,
      wings: [
        {
          id: 'math_sci',
          subId: 'sub_science',
          label: 'Физика',
          demand3m: dOf('Математика и наука', 'sub_science'),
          keywords: kwOf('Математика и наука', 'sub_science'),
          ...mathSci,
          labelX: 204,
          labelY: 492,
          fillLight: '#0ea5e9',
          fillDark: '#0369a1',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 10.8,
        },
      ],
    },
    {
      category: 'Подготовка к экзаменам',
      shortLabel: 'Экзамены',
      demand3m: byCat.get('Подготовка к экзаменам')?.demand3m ?? 2890,
      zBase: 9,
      body: { id: 'exam_body', ...examBody, labelX: 842, labelY: 478 },
      bodyFillLightTop: '#ffd9c2',
      bodyFillLightBottom: '#fbb186',
      bodyFillDarkTop: '#803d1d',
      bodyFillDarkBottom: '#592912',
      strokeLight: '#471e0b',
      strokeDark: '#fdba74',
      accent: '#ea580c',
      titleSize: 15,
      wings: [
        {
          id: 'exam_oge',
          subId: 'sub_oge',
          label: 'ОГЭ',
          demand3m: dOf('Подготовка к экзаменам', 'sub_oge'),
          keywords: kwOf('Подготовка к экзаменам', 'sub_oge'),
          ...examOge,
          labelX: 966,
          labelY: 492,
          fillLight: '#ea580c',
          fillDark: '#c2410c',
          textDarkBg: true,
          layer: 'behind',
          fontSize: 11.2,
        },
      ],
    },
  ];
}

function useIsDarkTheme(): boolean {
  const [dark, setDark] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'dark',
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.getAttribute('data-theme') === 'dark');
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

function safeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9]+/g, '_');
}

export function CourseCloudMap({
  courses,
  matchingCourses,
  serverDemand,
  searchQuery,
  selectedCategory,
  selectedSubId,
  selectedKeyword,
  selectedLevel,
  selectedStepType,
  onSelectCategory,
  onSelectSubDomain,
  onSelectKeyword,
  onResetFilters,
}: CourseCloudMapProps) {
  const isDark = useIsDarkTheme();
  const scene = useMemo(() => buildCloudScene(), []);
  const [hovered, setHovered] = useState<
    | { kind: 'domain'; category: string }
    | { kind: 'sub'; category: string; subId: string }
    | null
  >(null);

  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'Все' ||
      selectedSubId ||
      selectedKeyword ||
      selectedLevel !== 'ALL' ||
      selectedStepType !== 'ALL',
  );

  // Реальный + базовый спрос за 3 месяца
  const demandByCat = useMemo(() => {
    const out: Record<string, number> = {};
    for (const dom of CLOUD_DOMAINS) {
      const serverVal = serverDemand?.demandByCategory[dom.category] ?? 0;
      const localVal = courses
        .filter((c) => c.category === dom.category)
        .reduce((s, c) => s + Math.min(250, c.learnersCount), 0);
      out[dom.category] = dom.demand3m + serverVal + Math.round(localVal * 0.25);
    }
    return out;
  }, [courses, serverDemand]);

  const totalDemand = useMemo(
    () => Object.values(demandByCat).reduce((s, v) => s + v, 0),
    [demandByCat],
  );

  // Определяем, какие облака и крылья светятся ярко, а какие затемняются (при наведении ИЛИ фильтре!)
  const { brightCats, brightSubIds } = useMemo(() => {
    const cats = new Set<string>();
    const subs = new Set<string>();

    // Приоритет №1: живое наведение (как на эскизе: навели на Python → светятся Программирование + Python, остальное затемняется!)
    if (hovered?.kind === 'sub') {
      cats.add(hovered.category);
      subs.add(hovered.subId);
      return { brightCats: cats, brightSubIds: subs };
    }
    if (hovered?.kind === 'domain') {
      cats.add(hovered.category);
      const dom = CLOUD_DOMAINS.find((d) => d.category === hovered.category);
      for (const s of dom?.subdomains ?? []) subs.add(s.id);
      return { brightCats: cats, brightSubIds: subs };
    }

    // Приоритет №2: активные фильтры
    if (!hasActiveFilter) {
      for (const d of CLOUD_DOMAINS) {
        cats.add(d.category);
        for (const s of d.subdomains) subs.add(s.id);
      }
      return { brightCats: cats, brightSubIds: subs };
    }

    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const dom of CLOUD_DOMAINS) {
      const ownsSelectedSub = Boolean(
        selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
      );
      if (ownsSelectedSub && selectedSubId) {
        cats.add(dom.category);
        subs.add(selectedSubId);
        continue;
      }

      if (selectedCategory !== 'Все' && selectedCategory !== dom.category) continue;
      if (selectedSubId && !ownsSelectedSub) continue;

      const queryHits =
        !q ||
        dom.category.toLowerCase().includes(q) ||
        dom.keywords.some((k) => k.toLowerCase().includes(q));
      const kwHits =
        !kwFilter || dom.keywords.some((k) => k.toLowerCase().includes(kwFilter));
      const hasCourse = matchingCourseCats.has(dom.category);

      if (
        selectedCategory === dom.category ||
        (levelOrTypeActive && hasCourse) ||
        ((q || kwFilter) && (hasCourse || (queryHits && kwHits)))
      ) {
        cats.add(dom.category);
        for (const sub of dom.subdomains) {
          const sHitQ =
            !q || sub.label.toLowerCase().includes(q) || sub.keywords.some((k) => k.toLowerCase().includes(q));
          const sHitK = !kwFilter || sub.keywords.some((k) => k.toLowerCase().includes(kwFilter));
          if (selectedCategory === dom.category && !q && !kwFilter) subs.add(sub.id);
          else if (sHitQ && sHitK) subs.add(sub.id);
        }
      }
    }

    return { brightCats: cats, brightSubIds: subs };
  }, [
    hovered,
    hasActiveFilter,
    matchingCourses,
    searchQuery,
    selectedCategory,
    selectedSubId,
    selectedKeyword,
    selectedLevel,
    selectedStepType,
  ]);

  const anyDimActive = hovered !== null || hasActiveFilter;

  // Сортировка слоёв: наведённое или выбранное облако всегда всплывает поверх соседей!
  const orderedScene = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    return [...scene].sort((a, b) => {
      const aTop = a.category === focusCat ? 1 : 0;
      const bTop = b.category === focusCat ? 1 : 0;
      if (aTop !== bTop) return aTop - bTop;
      return a.zBase - b.zBase;
    });
  }, [scene, hovered, selectedCategory]);

  // Инспектор внизу панели
  const inspector = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    const focusSubId = hovered?.kind === 'sub' ? hovered.subId : selectedSubId;
    if (!focusCat) return null;
    const dom = CLOUD_DOMAINS.find((d) => d.category === focusCat);
    if (!dom) return null;
    const cloudObj = scene.find((c) => c.category === focusCat);
    if (focusSubId) {
      const sub = dom.subdomains.find((s) => s.id === focusSubId);
      if (sub) {
        return {
          title: `${dom.shortLabel} › ${sub.label}`,
          demand: sub.demand3m,
          share: totalDemand > 0 ? Math.round((sub.demand3m / totalDemand) * 100) : 0,
          color: cloudObj?.accent ?? dom.stroke,
          keywords: sub.keywords,
          courseCount: courses.filter((c) => c.category === dom.category).length,
        };
      }
    }
    const d = demandByCat[dom.category] ?? dom.demand3m;
    return {
      title: dom.category,
      demand: d,
      share: totalDemand > 0 ? Math.round((d / totalDemand) * 100) : 0,
      color: cloudObj?.accent ?? dom.stroke,
      keywords: dom.keywords.slice(0, 8),
      courseCount: courses.filter((c) => c.category === dom.category).length,
    };
  }, [hovered, selectedCategory, selectedSubId, scene, courses, demandByCat, totalDemand]);

  return (
    <div
      className="card"
      style={{
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      {/* Шапка карты */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 18px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TrendingUp size={16} color="var(--accent)" />
            <strong style={{ fontSize: 15 }}>Облако востребованных направлений</strong>
            <span className="badge badge-accent mono" style={{ fontSize: 10.5 }}>
              {totalDemand.toLocaleString('ru-RU')} уч. / 3 мес.
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Наведите на облако или на примыкающий подраздел (например, Python) — остальное плавно затемнится.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge mono" style={{ fontSize: 11 }}>
            Программ: {matchingCourses.length}
          </span>
          {hasActiveFilter && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
              <RotateCcw size={13} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {/* Тесная сцена рисованных облаков с крыльями подразделов */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 80% 75% at 50% 55%, rgba(20,184,166,0.08) 0%, #0d1117 85%)'
            : 'linear-gradient(180deg, #fbfcfd 0%, #f1f5f7 100%)',
        }}
      >
        <svg
          viewBox="0 0 1180 560"
          width="100%"
          role="img"
          aria-label="Иллюстрированная карта облаков востребованных направлений"
          style={{ display: 'block', maxHeight: 500, userSelect: 'none' }}
        >
          <defs>
            <filter id="illuCloudShadow" x="-16%" y="-18%" width="132%" height="142%">
              <feDropShadow
                dx="0"
                dy="6"
                stdDeviation="8"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.52' : '0.13'}
              />
            </filter>
            <filter id="illuActiveShadow" x="-20%" y="-20%" width="140%" height="148%">
              <feDropShadow
                dx="0"
                dy="10"
                stdDeviation="13"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.68' : '0.24'}
              />
            </filter>

            {scene.map((cl) => (
              <linearGradient
                key={cl.category}
                id={`illuGrad_${safeId(cl.category)}`}
                x1="20%"
                y1="0%"
                x2="80%"
                y2="100%"
              >
                <stop offset="0%" stopColor={isDark ? cl.bodyFillDarkTop : cl.bodyFillLightTop} />
                <stop offset="100%" stopColor={isDark ? cl.bodyFillDarkBottom : cl.bodyFillLightBottom} />
              </linearGradient>
            ))}
          </defs>

          {orderedScene.map((cl) => {
            const isCatBright = !anyDimActive || brightCats.has(cl.category);
            const isCatFocused = hovered?.category === cl.category || selectedCategory === cl.category;
            const stroke = isDark ? cl.strokeDark : cl.strokeLight;
            const gradUrl = `url(#illuGrad_${safeId(cl.category)})`;
            const demand = demandByCat[cl.category] ?? cl.demand3m;
            const sharePct = totalDemand > 0 ? Math.round((demand / totalDemand) * 100) : 0;

            return (
              <g
                key={cl.category}
                style={{
                  opacity: isCatBright ? 1 : 0.18,
                  filter: isCatBright
                    ? isCatFocused
                      ? 'url(#illuActiveShadow)'
                      : 'url(#illuCloudShadow)'
                    : 'grayscale(0.65)',
                  transition: 'opacity 220ms ease, filter 220ms ease',
                }}
              >
                {/* Примыкающие крылья подразделов (как тёмно-зелёный Python на эскизе!) */}
                {cl.wings.map((wing) => {
                  const isWingBright = !anyDimActive || brightSubIds.has(wing.subId);
                  const isWingHovered = hovered?.kind === 'sub' && hovered.subId === wing.subId;
                  const isWingSelected = selectedSubId === wing.subId;
                  const subObj = CLOUD_DOMAINS.find((d) => d.category === cl.category)?.subdomains.find(
                    (s) => s.id === wing.subId,
                  );

                  return (
                    <g
                      key={wing.id}
                      style={{
                        cursor: 'pointer',
                        opacity: isWingBright ? 1 : isCatBright ? 0.34 : 1,
                        transition: 'opacity 200ms ease, transform 180ms ease',
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: isWingHovered || isWingSelected ? 'scale(1.04)' : 'scale(1)',
                      }}
                      onMouseEnter={() => setHovered({ kind: 'sub', category: cl.category, subId: wing.subId })}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        if (subObj) {
                          onSelectSubDomain(cl.category, isWingSelected ? null : subObj);
                        }
                      }}
                    >
                      <path
                        d={wing.path}
                        fill={isDark ? wing.fillDark : wing.fillLight}
                        stroke={stroke}
                        strokeWidth={isWingHovered || isWingSelected ? 2.8 : 2}
                        strokeLinejoin="round"
                      />
                      {wing.creases.map((c, idx) => (
                        <path
                          key={idx}
                          d={c}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      ))}
                      <text
                        x={wing.labelX}
                        y={wing.labelY}
                        textAnchor="middle"
                        fill={wing.textDarkBg ? '#ffffff' : '#0f172a'}
                        fontSize={wing.fontSize}
                        fontWeight={800}
                        letterSpacing="-0.015em"
                        fontFamily="Inter, system-ui, sans-serif"
                        style={{
                          pointerEvents: 'none',
                          paintOrder: 'stroke',
                          stroke: wing.textDarkBg ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.45)',
                          strokeWidth: 2,
                        }}
                      >
                        {wing.label}
                      </text>
                    </g>
                  );
                })}

                {/* Основное тело облака */}
                <g
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered({ kind: 'domain', category: cl.category })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() =>
                    onSelectCategory(
                      selectedCategory === cl.category && !selectedSubId ? 'Все' : cl.category,
                    )
                  }
                >
                  <path
                    d={cl.body.path}
                    fill={gradUrl}
                    stroke={stroke}
                    strokeWidth={isCatFocused && hovered?.kind !== 'sub' ? 3 : 2.1}
                    strokeLinejoin="round"
                  />
                  {/* Внутренние складки-завитки облака */}
                  {cl.body.creases.map((c, idx) => (
                    <path
                      key={idx}
                      d={c}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  ))}
                  {/* Лёгкий верхний блик */}
                  <text
                    x={cl.body.labelX}
                    y={cl.body.labelY}
                    textAnchor="middle"
                    fill={isDark ? '#f8fafc' : '#0f172a'}
                    fontSize={cl.titleSize}
                    fontWeight={800}
                    letterSpacing="-0.02em"
                    fontFamily="Inter, system-ui, sans-serif"
                    style={{
                      pointerEvents: 'none',
                      paintOrder: 'stroke',
                      stroke: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.72)',
                      strokeWidth: cl.category === 'Программирование' ? 4 : 3,
                    }}
                  >
                    {cl.shortLabel}
                  </text>
                  <text
                    x={cl.body.labelX}
                    y={cl.body.labelY + (cl.category === 'Программирование' ? 20 : 15)}
                    textAnchor="middle"
                    fill={isDark ? '#e2e8f0' : '#1e293b'}
                    fontSize={cl.category === 'Программирование' ? 11.5 : 9.2}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                    opacity={0.85}
                    style={{ pointerEvents: 'none' }}
                  >
                    {demand.toLocaleString('ru-RU')} · {sharePct}%
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Нижняя панель деталей */}
      <div
        style={{
          minHeight: 50,
          padding: '10px 18px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        {inspector ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: inspector.color, flexShrink: 0 }} />
              <strong style={{ fontSize: 13.5 }}>{inspector.title}</strong>
              <span className="badge mono" style={{ fontSize: 10.5 }}>
                {inspector.demand.toLocaleString('ru-RU')} уч. ({inspector.share}%)
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                курсов: {inspector.courseCount}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <Sparkles size={12} color="var(--accent)" />
              {inspector.keywords.slice(0, 7).map((kw) => {
                const active = selectedKeyword?.toLowerCase() === kw.toLowerCase();
                return (
                  <button
                    key={kw}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999 }}
                    onClick={() => onSelectKeyword(active ? null : kw)}
                  >
                    #{kw}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={13} color="var(--accent)" />
            Наведите на любое облако или крыло подраздела (Python, JS / Web, SQL, Английский, ОГЭ…),
            чтобы выделить его и затемнить остальное.
          </div>
        )}
      </div>
    </div>
  );
}
