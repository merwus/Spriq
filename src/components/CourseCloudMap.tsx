import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, RotateCcw, Shuffle, Sparkles, TrendingUp } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import {
  CLOUD_PATTERNS,
  getCloudPatternById,
  type CloudBalanceKind,
  type CloudPartCount,
  type CloudPattern,
} from '../data/cloudPatterns';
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

interface DomainPalette {
  shadesLight: [string, string, string, string, string];
  shadesDark: [string, string, string, string, string];
  lightTextSteps: boolean[];
  strokeLight: string;
  strokeDark: string;
  accent: string;
}

interface DomainLayoutSlot {
  category: string;
  shortLabel: string;
  cx: number;
  yb: number;
  zBase: number;
  defaultPatternId: string;
  allowedCounts: CloudPartCount[];
}

interface PartAssignment {
  partIndex: number;
  kind: 'main' | 'sub' | 'kw';
  label: string;
  fullLabel: string;
  demand: number;
  subObj?: CloudSubDomain;
  keyword?: string;
}

const DOMAIN_PALETTES: Record<string, DomainPalette> = {
  Программирование: {
    // Лаймово-изумрудная палитра (вдохновлена эскизом: лайм + глубокий зелёный Python)
    shadesLight: ['#c7f246', '#9ae032', '#5ec947', '#26ad52', '#178742'],
    shadesDark: ['#71a81b', '#528f24', '#31783c', '#1f6142', '#154b35'],
    lightTextSteps: [false, false, true, true, true],
    strokeLight: '#141d12',
    strokeDark: '#d9f99d',
    accent: '#16a34a',
  },
  'Иностранные языки': {
    shadesLight: ['#c9e0ff', '#9ec5fe', '#66a0f7', '#357de8', '#1d5bc4'],
    shadesDark: ['#3b6ab8', '#2c559c', '#214280', '#183266', '#12254d'],
    lightTextSteps: [false, false, true, true, true],
    strokeLight: '#14294f',
    strokeDark: '#93c5fd',
    accent: '#2563eb',
  },
  'Бизнес и финансы': {
    shadesLight: ['#ffedb3', '#fdd974', '#f8bc3b', '#e59918', '#be760b'],
    shadesDark: ['#a67919', '#8c6313', '#734f0f', '#5c3e0c', '#472f09'],
    lightTextSteps: [false, false, false, true, true],
    strokeLight: '#3d2807',
    strokeDark: '#fcd34d',
    accent: '#d97706',
  },
  'Математика и наука': {
    shadesLight: ['#c2f0ff', '#8adcfc', '#4ac0f0', '#149bd4', '#0877aa'],
    shadesDark: ['#1f7ea8', '#19688d', '#135473', '#0e415a', '#0a3145'],
    lightTextSteps: [false, false, false, true, true],
    strokeLight: '#0c2f42',
    strokeDark: '#7dd3fc',
    accent: '#0284c7',
  },
  'Подготовка к экзаменам': {
    shadesLight: ['#ffdec7', '#fcbe92', '#f79558', '#e66c28', '#bf4f12'],
    shadesDark: ['#b35927', '#96471e', '#7a3817', '#612b11', '#4a200c'],
    lightTextSteps: [false, false, false, true, true],
    strokeLight: '#421c08',
    strokeDark: '#fdba74',
    accent: '#ea580c',
  },
  'История и гуманитарные': {
    shadesLight: ['#e8dcff', '#d0bafa', '#ae8df2', '#8960de', '#683eb8'],
    shadesDark: ['#6a45b0', '#583796', '#462a7d', '#372063', '#29174d'],
    lightTextSteps: [false, false, true, true, true],
    strokeLight: '#2c1b4d',
    strokeDark: '#c4b5fd',
    accent: '#7c3aed',
  },
  'Личная эффективность': {
    shadesLight: ['#e4eaf5', '#c8d4e8', '#a1b2cf', '#7689ab', '#526587'],
    shadesDark: ['#51617d', '#425069', '#344057', '#293245', '#1f2636'],
    lightTextSteps: [false, false, false, true, true],
    strokeLight: '#232e42',
    strokeDark: '#cbd5e1',
    accent: '#475569',
  },
  'Дизайн и творчество': {
    shadesLight: ['#fed9e6', '#fbb4cc', '#f484aa', '#de4f81', '#b82e60'],
    shadesDark: ['#a63b64', '#8a2e52', '#702342', '#571a33', '#421226'],
    lightTextSteps: [false, false, true, true, true],
    strokeLight: '#421325',
    strokeDark: '#f9a8d4',
    accent: '#e11d48',
  },
  'Медицина и здоровье': {
    shadesLight: ['#c6f7eb', '#8fe8d4', '#4cd1b7', '#1ca88f', '#0f826f'],
    shadesDark: ['#1f8272', '#186b5e', '#13574c', '#0e453c', '#0a362f'],
    lightTextSteps: [false, false, false, true, true],
    strokeLight: '#0c362e',
    strokeDark: '#6ee7b7',
    accent: '#0d9488',
  },
};

/** Гармоничная плотная панорама облаков: крупные востребованные направления в центре и среднем плане, компактные — по краям. */
const CLOUD_SLOTS: DomainLayoutSlot[] = [
  {
    category: 'Личная эффективность',
    shortLabel: 'Продуктивность',
    cx: 454,
    yb: 162,
    zBase: 1,
    defaultPatternId: 'p3_right_wing',
    allowedCounts: [3, 4],
  },
  {
    category: 'История и гуманитарные',
    shortLabel: 'История',
    cx: 736,
    yb: 166,
    zBase: 2,
    defaultPatternId: 'p4_center_twin',
    allowedCounts: [3, 4, 5],
  },
  {
    category: 'Иностранные языки',
    shortLabel: 'Языки',
    cx: 222,
    yb: 282,
    zBase: 3,
    defaultPatternId: 'p6_hero_2_4',
    allowedCounts: [5, 6, 7],
  },
  {
    category: 'Бизнес и финансы',
    shortLabel: 'Финансы',
    cx: 958,
    yb: 284,
    zBase: 4,
    defaultPatternId: 'p5_tier_2_3',
    allowedCounts: [4, 5, 6],
  },
  {
    category: 'Программирование',
    shortLabel: 'Программирование',
    cx: 590,
    yb: 374,
    zBase: 5,
    defaultPatternId: 'p8_cathedral',
    allowedCounts: [7, 8],
  },
  {
    category: 'Дизайн и творчество',
    shortLabel: 'Дизайн',
    cx: 112,
    yb: 432,
    zBase: 6,
    defaultPatternId: 'p3_equal_dome',
    allowedCounts: [3, 4],
  },
  {
    category: 'Медицина и здоровье',
    shortLabel: 'Здоровье',
    cx: 1068,
    yb: 432,
    zBase: 6,
    defaultPatternId: 'p3_classic_sketch',
    allowedCounts: [3, 4],
  },
  {
    category: 'Математика и наука',
    shortLabel: 'Математика',
    cx: 356,
    yb: 492,
    zBase: 7,
    defaultPatternId: 'p5_hero_core',
    allowedCounts: [4, 5, 6],
  },
  {
    category: 'Подготовка к экзаменам',
    shortLabel: 'Экзамены',
    cx: 824,
    yb: 492,
    zBase: 8,
    defaultPatternId: 'p4_two_tier',
    allowedCounts: [4, 5],
  },
];

const SHORT_SUB_LABELS: Record<string, string> = {
  sub_py_ai: 'Python',
  sub_js_web: 'JS/Web',
  sub_sql_data: 'SQL',
  sub_sys_cs: 'Go/Rust',
  sub_en_core: 'English',
  sub_vocab_srs: 'SM-2',
  sub_personal_fin: 'Бюджет',
  sub_invest: 'Инвест.',
  sub_math_an: 'Матан',
  sub_science: 'Физика',
  sub_ege: 'ЕГЭ',
  sub_oge: 'ОГЭ',
  sub_hist_20: 'XX век',
  sub_humanities: 'Лит.',
  sub_habits: 'Привыч.',
  sub_uxui: 'UX/UI',
  sub_health: 'Сон',
};

const BALANCE_LABELS: Record<CloudBalanceKind, string> = {
  equal: 'равные',
  varied: 'разные',
  hero: 'с ядром',
};

const PART_COUNT_FILTERS: Array<CloudPartCount | 'ALL'> = ['ALL', 3, 4, 5, 6, 7, 8];

function buildDefaultPatternMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const slot of CLOUD_SLOTS) map[slot.category] = slot.defaultPatternId;
  return map;
}

const SHORT_DOMAIN_KW: Record<string, string[]> = {
  Программирование: ['API', 'TS', 'ML', 'ООП', 'Git', 'HTTP', 'React', 'Tests'],
  'Иностранные языки': ['CEFR', 'Слова', 'Речь', 'Аудио', 'B1–B2', 'A0–A2', 'Чтение'],
  'Бизнес и финансы': ['KPI', 'Акции', 'Налоги', 'Кэшфлоу', 'Риск', 'Рынок'],
  'Математика и наука': ['Стат.', 'Логика', 'Химия', 'Био', 'Предел'],
  'Подготовка к экзаменам': ['ФИПИ', 'Тесты', 'Баллы', 'Эссе', 'Темы'],
  'История и гуманитарные': ['Даты', 'Культ.', 'СССР', 'Войны', 'Эпохи'],
  'Личная эффективность': ['Фокус', 'SM-2', 'Тайминг', 'Цели', 'Ритм'],
  'Дизайн и творчество': ['Figma', 'Цвет', 'Сетка', 'Шрифт'],
  'Медицина и здоровье': ['Сон', 'Питание', 'Био', 'Псих.'],
};

function assignPartsForPattern(
  slot: DomainLayoutSlot,
  pattern: CloudPattern,
  domainDemand: number,
): PartAssignment[] {
  const dom = CLOUD_DOMAINS.find((d) => d.category === slot.category);
  const subs = [...(dom?.subdomains ?? [])].sort((a, b) => b.demand3m - a.demand3m);

  // Используем короткие аккуратные метки для доп. секций (6–8 частей), чтобы ничего не обрезалось троеточием
  const usedNorm = new Set<string>([
    slot.shortLabel.toLowerCase(),
    slot.category.toLowerCase(),
    ...subs.map((s) => (SHORT_SUB_LABELS[s.id] ?? s.label).toLowerCase()),
    ...subs.map((s) => s.label.toLowerCase()),
  ]);

  const curatedExtras = (SHORT_DOMAIN_KW[slot.category] ?? []).filter(
    (k) => !usedNorm.has(k.toLowerCase()),
  );
  const fallbackExtras: string[] = [];
  for (const kw of dom?.keywords ?? []) {
    const clean = kw.trim();
    const norm = clean.toLowerCase();
    if (clean.length < 2 || clean.length > 9 || usedNorm.has(norm)) continue;
    if (curatedExtras.some((c) => c.toLowerCase() === norm)) continue;
    usedNorm.add(norm);
    fallbackExtras.push(clean.length <= 3 ? clean.toUpperCase() : clean.charAt(0).toUpperCase() + clean.slice(1));
  }
  const extraKeywords = [...curatedExtras, ...fallbackExtras];

  // Самые крупные части (по фактической площади boxW × boxH!) получают главное название и топ-подразделы
  const partIndicesBySize = pattern.parts
    .map((p, idx) => ({ idx, w: p.boxW * p.boxH }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.idx);

  const assignments: PartAssignment[] = [];
  let subPtr = 0;
  let kwPtr = 0;

  partIndicesBySize.forEach((partIndex, rank) => {
    if (rank === 0) {
      assignments.push({
        partIndex,
        kind: 'main',
        label: slot.shortLabel,
        fullLabel: slot.category,
        demand: domainDemand,
      });
      return;
    }

    if (subPtr < subs.length) {
      const sub = subs[subPtr++];
      assignments.push({
        partIndex,
        kind: 'sub',
        label: SHORT_SUB_LABELS[sub.id] ?? sub.label,
        fullLabel: sub.label,
        demand: sub.demand3m,
        subObj: sub,
      });
      return;
    }

    const displayKw = extraKeywords[kwPtr++] ?? 'Темы';
    assignments.push({
      partIndex,
      kind: 'kw',
      label: displayKw,
      fullLabel: displayKw,
      demand: Math.max(120, Math.round((domainDemand / (pattern.partCount + 2)) * (1 - kwPtr * 0.08))),
      keyword: displayKw.toLowerCase(),
    });
  });

  return assignments;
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

function formatShortDemand(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace('.', ',')}K`;
  return String(value);
}

function fitLabelText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(2, maxChars - 1))}…`;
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
  const [patternMap, setPatternMap] = useState<Record<string, string>>(() => buildDefaultPatternMap());
  const [showGallery, setShowGallery] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<CloudPartCount | 'ALL'>('ALL');
  const [targetDomain, setTargetDomain] = useState<string>('Программирование');
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const [hovered, setHovered] = useState<
    | { kind: 'domain'; category: string }
    | { kind: 'sub'; category: string; subId: string }
    | { kind: 'kw'; category: string; keyword: string }
    | null
  >(null);

  const activeTargetDomain =
    selectedCategory !== 'Все' && DOMAIN_PALETTES[selectedCategory]
      ? selectedCategory
      : targetDomain;

  const hasCustomPatterns = useMemo(
    () => CLOUD_SLOTS.some((s) => patternMap[s.category] !== s.defaultPatternId),
    [patternMap],
  );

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

  const maxDemand = useMemo(
    () => Math.max(1, ...Object.values(demandByCat)),
    [demandByCat],
  );

  // Масштабирование строго по востребованности (чем больше спрос — тем крупнее облако!)
  const cloudNodes = useMemo(() => {
    return CLOUD_SLOTS.map((slot) => {
      const demand = demandByCat[slot.category] ?? 1000;
      const ratio = demand / maxDemand;
      const scale = Number(Math.max(0.94, Math.min(2.22, 2.16 * Math.pow(ratio, 0.40))).toFixed(3));
      const pattern = getCloudPatternById(patternMap[slot.category] ?? slot.defaultPatternId);
      const palette = DOMAIN_PALETTES[slot.category];
      const assignments = assignPartsForPattern(slot, pattern, demand);
      return {
        slot,
        demand,
        scale,
        pattern,
        palette,
        assignments,
      };
    });
  }, [demandByCat, maxDemand, patternMap]);

  // Вычисляем, какие облака и отдельные части светятся ярко, а какие плавно затемняются
  const { brightCats, brightSubIds, brightKeywords } = useMemo(() => {
    const cats = new Set<string>();
    const subs = new Set<string>();
    const kws = new Set<string>();

    if (hovered?.kind === 'sub') {
      cats.add(hovered.category);
      subs.add(hovered.subId);
      return { brightCats: cats, brightSubIds: subs, brightKeywords: kws };
    }
    if (hovered?.kind === 'kw') {
      cats.add(hovered.category);
      kws.add(`${hovered.category}::${hovered.keyword.toLowerCase()}`);
      return { brightCats: cats, brightSubIds: subs, brightKeywords: kws };
    }
    if (hovered?.kind === 'domain') {
      cats.add(hovered.category);
      const dom = CLOUD_DOMAINS.find((d) => d.category === hovered.category);
      for (const s of dom?.subdomains ?? []) subs.add(s.id);
      for (const k of dom?.keywords ?? []) kws.add(`${hovered.category}::${k.toLowerCase()}`);
      return { brightCats: cats, brightSubIds: subs, brightKeywords: kws };
    }

    if (!hasActiveFilter) {
      for (const d of CLOUD_DOMAINS) {
        cats.add(d.category);
        for (const s of d.subdomains) subs.add(s.id);
        for (const k of d.keywords) kws.add(`${d.category}::${k.toLowerCase()}`);
      }
      return { brightCats: cats, brightSubIds: subs, brightKeywords: kws };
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
            !q ||
            sub.label.toLowerCase().includes(q) ||
            sub.keywords.some((k) => k.toLowerCase().includes(q));
          const sHitK = !kwFilter || sub.keywords.some((k) => k.toLowerCase().includes(kwFilter));
          if (selectedCategory === dom.category && !q && !kwFilter) subs.add(sub.id);
          else if (sHitQ && sHitK) subs.add(sub.id);
        }
        for (const k of dom.keywords) {
          const kl = k.toLowerCase();
          if (
            (selectedCategory === dom.category && !q && !kwFilter) ||
            (kwFilter && kl === kwFilter) ||
            (q && kl.includes(q))
          ) {
            kws.add(`${dom.category}::${kl}`);
          }
        }
      }
    }

    return { brightCats: cats, brightSubIds: subs, brightKeywords: kws };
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

  // Наведённое или выбранное облако всегда всплывает на самый верхний слой
  const orderedNodes = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    return [...cloudNodes].sort((a, b) => {
      const aTop = a.slot.category === focusCat ? 1 : 0;
      const bTop = b.slot.category === focusCat ? 1 : 0;
      if (aTop !== bTop) return aTop - bTop;
      return a.slot.zBase - b.slot.zBase;
    });
  }, [cloudNodes, hovered, selectedCategory]);

  // Перемешивание композиции: подбирает новые паттерны строго в рамках размерного ранга каждого направления
  function handleShuffleLayout() {
    const nextSeed = shuffleSeed + 1;
    setShuffleSeed(nextSeed);
    const nextMap: Record<string, string> = {};
    CLOUD_SLOTS.forEach((slot, idx) => {
      const candidates = CLOUD_PATTERNS.filter((p) => slot.allowedCounts.includes(p.partCount));
      const pick = candidates[(nextSeed * 3 + idx * 5) % candidates.length];
      nextMap[slot.category] = pick?.id ?? slot.defaultPatternId;
    });
    setPatternMap(nextMap);
  }

  function handleApplyPattern(patternId: string) {
    setPatternMap((prev) => ({ ...prev, [activeTargetDomain]: patternId }));
  }

  const filteredGalleryPatterns = useMemo(
    () =>
      galleryFilter === 'ALL'
        ? CLOUD_PATTERNS
        : CLOUD_PATTERNS.filter((p) => p.partCount === galleryFilter),
    [galleryFilter],
  );

  // Нижний инспектор подробностей
  const inspector = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    if (!focusCat) return null;
    const node = cloudNodes.find((n) => n.slot.category === focusCat);
    const dom = CLOUD_DOMAINS.find((d) => d.category === focusCat);
    if (!node || !dom) return null;

    const courseCount = courses.filter((c) => c.category === dom.category).length;

    if (hovered?.kind === 'kw') {
      const kwEntry = node.assignments.find(
        (a) => a.kind === 'kw' && a.keyword?.toLowerCase() === hovered.keyword.toLowerCase(),
      );
      const d = kwEntry?.demand ?? Math.round(node.demand / 8);
      return {
        title: `${node.slot.shortLabel} › #${hovered.keyword}`,
        patternLabel: `${node.pattern.name} (${node.pattern.partCount} ч.)`,
        demand: d,
        share: totalDemand > 0 ? Math.round((d / totalDemand) * 100) : 0,
        color: node.palette.accent,
        keywords: dom.keywords.slice(0, 7),
        courseCount,
      };
    }

    const focusSubId = hovered?.kind === 'sub' ? hovered.subId : selectedSubId;
    if (focusSubId) {
      const sub = dom.subdomains.find((s) => s.id === focusSubId);
      if (sub) {
        return {
          title: `${node.slot.shortLabel} › ${sub.label}`,
          patternLabel: `${node.pattern.name} (${node.pattern.partCount} ч.)`,
          demand: sub.demand3m,
          share: totalDemand > 0 ? Math.round((sub.demand3m / totalDemand) * 100) : 0,
          color: node.palette.accent,
          keywords: sub.keywords,
          courseCount,
        };
      }
    }

    return {
      title: dom.category,
      patternLabel: `${node.pattern.name} (${node.pattern.partCount} ч.)`,
      demand: node.demand,
      share: totalDemand > 0 ? Math.round((node.demand / totalDemand) * 100) : 0,
      color: node.palette.accent,
      keywords: dom.keywords.slice(0, 7),
      courseCount,
    };
  }, [hovered, selectedCategory, selectedSubId, cloudNodes, courses, totalDemand]);

  const activeTargetPalette = DOMAIN_PALETTES[activeTargetDomain] ?? DOMAIN_PALETTES.Программирование;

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
            <span className="badge mono" style={{ fontSize: 10.5 }}>
              {CLOUD_PATTERNS.length} паттерна · 3–8 ч.
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Размер облака пропорционален спросу; наведите на любую секцию (например, Python) — остальное затемнится.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${showGallery ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowGallery((v) => !v)}
          >
            <LayoutGrid size={13} /> Паттерны ({CLOUD_PATTERNS.length})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleShuffleLayout}
            title="Подобрать новую гармоничную раскладку из 24 паттернов"
          >
            <Shuffle size={13} /> Перемешать
          </button>
          <span className="badge mono" style={{ fontSize: 11 }}>
            Программ: {matchingCourses.length}
          </span>
          {(hasActiveFilter || hasCustomPatterns) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (hasActiveFilter) onResetFilters();
                if (hasCustomPatterns) setPatternMap(buildDefaultPatternMap());
              }}
            >
              <RotateCcw size={13} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {/* Интерактивная галерея всех 24 паттернов (3–8 частей) */}
      {showGallery && (
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            background: isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(241, 245, 249, 0.72)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Частей:</span>
              {PART_COUNT_FILTERS.map((cnt) => (
                <button
                  key={String(cnt)}
                  type="button"
                  className={`btn btn-sm ${galleryFilter === cnt ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '2px 9px', borderRadius: 999 }}
                  onClick={() => setGalleryFilter(cnt)}
                >
                  {cnt === 'ALL' ? `Все (${CLOUD_PATTERNS.length})` : `${cnt} ч.`}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                Применить к:
              </span>
              <select
                value={activeTargetDomain}
                onChange={(e) => {
                  const cat = e.target.value;
                  setTargetDomain(cat);
                  if (selectedCategory !== 'Все') onSelectCategory(cat);
                }}
                style={{
                  fontSize: 12,
                  padding: '4px 8px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                }}
              >
                {CLOUD_SLOTS.map((s) => (
                  <option key={s.category} value={s.category}>
                    {s.category}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))',
              gap: 8,
              maxHeight: 280,
              overflowY: 'auto',
              paddingRight: 2,
            }}
          >
            {filteredGalleryPatterns.map((pat) => {
              const isApplied = patternMap[activeTargetDomain] === pat.id;
              const thumbClipId = `thumbClip_${pat.id}`;
              const stroke = isDark ? activeTargetPalette.strokeDark : activeTargetPalette.strokeLight;
              const shades = isDark ? activeTargetPalette.shadesDark : activeTargetPalette.shadesLight;

              return (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => handleApplyPattern(pat.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '6px 8px 7px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: isApplied
                      ? `2px solid ${activeTargetPalette.accent}`
                      : '1px solid var(--border)',
                    background: isApplied
                      ? isDark
                        ? 'rgba(30, 41, 59, 0.95)'
                        : '#ffffff'
                      : 'var(--surface)',
                    boxShadow: isApplied ? 'var(--shadow-sm)' : 'none',
                    transition: 'border-color 140ms ease, transform 140ms ease',
                  }}
                >
                  <svg viewBox="0 0 200 112" width="100%" style={{ display: 'block', height: 54 }}>
                    <defs>
                      <clipPath id={thumbClipId}>
                        <path d={pat.outlinePath} />
                      </clipPath>
                    </defs>
                    <g clipPath={`url(#${thumbClipId})`}>
                      {pat.parts.map((part) => (
                        <path
                          key={part.id}
                          d={part.path}
                          fill={shades[Math.min(4, Math.max(0, part.shadeStep))]}
                        />
                      ))}
                      {pat.seams.map((d, i) => (
                        <path
                          key={i}
                          d={d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={1.6}
                          vectorEffect="non-scaling-stroke"
                          opacity={0.78}
                        />
                      ))}
                    </g>
                    <path
                      d={pat.outlinePath}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 4,
                      width: '100%',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {pat.name}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 9.5,
                        fontWeight: 700,
                        color: isApplied ? activeTargetPalette.accent : 'var(--text-muted)',
                        flexShrink: 0,
                      }}
                    >
                      {pat.partCount}ч
                    </span>
                  </div>
                  <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                    {BALANCE_LABELS[pat.balance]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Главная гармоничная панорама из 9 облаков, отмасштабированных по спросу */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 84% 78% at 50% 52%, rgba(20,184,166,0.09) 0%, #0b1017 86%)'
            : 'radial-gradient(ellipse 86% 78% at 50% 42%, #ffffff 0%, #eef4f8 100%)',
        }}
      >
        <svg
          viewBox="0 0 1180 512"
          width="100%"
          role="img"
          aria-label="Гармоничная картина из облаков востребованных направлений (24 паттерна, 3–8 частей)"
          style={{ display: 'block', maxHeight: 540, userSelect: 'none' }}
        >
          <defs>
            {cloudNodes.map((node) => (
              <clipPath
                key={node.slot.category}
                id={`cloudClip_${safeId(node.slot.category)}_${node.pattern.id}`}
              >
                <path d={node.pattern.outlinePath} />
              </clipPath>
            ))}
          </defs>

          {orderedNodes.map((node) => {
            const { slot, demand, scale, pattern, palette, assignments } = node;
            const isCatBright = !anyDimActive || brightCats.has(slot.category);
            const isCatFocused = hovered?.category === slot.category || selectedCategory === slot.category;
            const stroke = isDark ? palette.strokeDark : palette.strokeLight;
            const shades = isDark ? palette.shadesDark : palette.shadesLight;
            const clipId = `cloudClip_${safeId(slot.category)}_${pattern.id}`;
            const tx = slot.cx - 100 * scale;
            const ty = slot.yb - 108 * scale;
            const sharePct = totalDemand > 0 ? Math.round((demand / totalDemand) * 100) : 0;

            const dropShadow = isDark
              ? isCatFocused
                ? 'drop-shadow(0px 10px 16px rgba(0,0,0,0.72))'
                : 'drop-shadow(0px 6px 10px rgba(0,0,0,0.5))'
              : isCatFocused
                ? 'drop-shadow(0px 11px 16px rgba(15,23,42,0.24))'
                : 'drop-shadow(0px 6px 10px rgba(15,23,42,0.13))';

            return (
              <g
                key={slot.category}
                style={{
                  opacity: isCatBright ? 1 : 0.16,
                  filter: isCatBright ? dropShadow : 'grayscale(0.68)',
                  transition: 'opacity 220ms ease, filter 220ms ease',
                }}
              >
                <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${scale})`}>
                  {/* Все части и внутренние швы обрезаны идеальным контуром облака */}
                  <g clipPath={`url(#${clipId})`}>
                    {assignments.map((asgn) => {
                      const part = pattern.parts[asgn.partIndex];
                      const shadeIdx = Math.min(4, Math.max(0, part.shadeStep));
                      const fill = shades[shadeIdx];
                      const isTextLight = isDark ? true : palette.lightTextSteps[shadeIdx];

                      let isPartBright = true;
                      if (anyDimActive && isCatBright) {
                        if (asgn.kind === 'main') {
                          isPartBright = true;
                        } else if (asgn.kind === 'sub' && asgn.subObj) {
                          isPartBright = brightSubIds.has(asgn.subObj.id);
                        } else if (asgn.kind === 'kw' && asgn.keyword) {
                          isPartBright = brightKeywords.has(
                            `${slot.category}::${asgn.keyword.toLowerCase()}`,
                          );
                        }
                      }

                      const isPartHovered =
                        (hovered?.kind === 'sub' && asgn.kind === 'sub' && hovered.subId === asgn.subObj?.id) ||
                        (hovered?.kind === 'kw' &&
                          asgn.kind === 'kw' &&
                          hovered.category === slot.category &&
                          hovered.keyword.toLowerCase() === asgn.keyword?.toLowerCase()) ||
                        (hovered?.kind === 'domain' &&
                          asgn.kind === 'main' &&
                          hovered.category === slot.category);

                      const isPartSelected =
                        (asgn.kind === 'sub' && selectedSubId === asgn.subObj?.id) ||
                        (asgn.kind === 'kw' &&
                          selectedKeyword?.toLowerCase() === asgn.keyword?.toLowerCase() &&
                          selectedCategory === slot.category) ||
                        (asgn.kind === 'main' && selectedCategory === slot.category && !selectedSubId);

                      // Расчёт размера шрифта строго по реальному внутреннему прямоугольнику (boxW × boxH)
                      const charLen = Math.max(2.6, asgn.label.length);
                      const maxFontByWidth = (part.boxW / charLen) * 1.42;
                      const maxFontByHeight = asgn.kind === 'main' ? part.boxH * 0.34 : part.boxH * 0.40;
                      const baseTarget = asgn.kind === 'main' ? 9.8 : 8.2;
                      const fontSize = Number(
                        Math.max(4.4, Math.min(baseTarget, maxFontByWidth, maxFontByHeight)).toFixed(2),
                      );
                      const subFontSize = Number(
                        Math.max(3.8, Math.min(5.9, (part.boxW / 10.5) * 1.4, part.boxH * 0.23)).toFixed(2),
                      );
                      const showDemandLine = asgn.kind === 'main' && part.boxH >= 19;
                      const maxFitChars = Math.max(4, Math.floor((part.boxW / (fontSize * 0.64)) + 0.35));
                      const displayLabel =
                        asgn.kind === 'main'
                          ? asgn.label
                          : fitLabelText(asgn.label, maxFitChars);

                      return (
                        <g
                          key={part.id}
                          style={{
                            cursor: 'pointer',
                            opacity: isPartBright ? 1 : 0.34,
                            transition: 'opacity 180ms ease, filter 180ms ease',
                            filter:
                              isPartHovered || isPartSelected
                                ? 'brightness(1.06)'
                                : 'none',
                          }}
                          onMouseEnter={() => {
                            if (asgn.kind === 'sub' && asgn.subObj) {
                              setHovered({ kind: 'sub', category: slot.category, subId: asgn.subObj.id });
                            } else if (asgn.kind === 'kw' && asgn.keyword) {
                              setHovered({ kind: 'kw', category: slot.category, keyword: asgn.keyword });
                            } else {
                              setHovered({ kind: 'domain', category: slot.category });
                            }
                          }}
                          onMouseLeave={() => setHovered(null)}
                          onClick={() => {
                            setTargetDomain(slot.category);
                            if (asgn.kind === 'sub' && asgn.subObj) {
                              onSelectSubDomain(
                                slot.category,
                                selectedSubId === asgn.subObj.id ? null : asgn.subObj,
                              );
                            } else if (asgn.kind === 'kw' && asgn.keyword) {
                              const already =
                                selectedKeyword?.toLowerCase() === asgn.keyword.toLowerCase();
                              if (!already && selectedCategory !== slot.category) {
                                onSelectCategory(slot.category);
                              }
                              onSelectKeyword(already ? null : asgn.keyword);
                            } else {
                              onSelectCategory(
                                selectedCategory === slot.category && !selectedSubId
                                  ? 'Все'
                                  : slot.category,
                              );
                            }
                          }}
                        >
                          <title>
                            {asgn.kind === 'main'
                              ? `${asgn.fullLabel} — ${demand.toLocaleString('ru-RU')} уч. (${sharePct}%) · паттерн «${pattern.name}» (${pattern.partCount} ч.)`
                              : `${slot.shortLabel} › ${asgn.fullLabel} — ${asgn.demand.toLocaleString('ru-RU')} уч.`}
                          </title>
                          <path
                            d={part.path}
                            fill={fill}
                            stroke={isPartHovered || isPartSelected ? stroke : 'none'}
                            strokeWidth={isPartHovered || isPartSelected ? 2.4 : 0}
                            vectorEffect="non-scaling-stroke"
                          />
                          <text
                            x={part.labelX}
                            y={showDemandLine ? part.labelY - subFontSize * 0.45 : part.labelY + fontSize * 0.35}
                            textAnchor="middle"
                            fill={isTextLight ? '#ffffff' : '#0f172a'}
                            fontSize={fontSize}
                            fontWeight={asgn.kind === 'main' ? 800 : 750}
                            letterSpacing="-0.02em"
                            fontFamily="Inter, system-ui, sans-serif"
                            style={{
                              pointerEvents: 'none',
                              ...(isTextLight
                                ? {
                                    paintOrder: 'stroke',
                                    stroke: 'rgba(0,0,0,0.28)',
                                    strokeWidth: 0.9,
                                    vectorEffect: 'non-scaling-stroke',
                                  }
                                : {}),
                            }}
                          >
                            {displayLabel}
                          </text>
                          {showDemandLine && (
                            <text
                              x={part.labelX}
                              y={part.labelY + subFontSize * 1.15}
                              textAnchor="middle"
                              fill={isTextLight ? '#f1f5f9' : '#1e293b'}
                              fontSize={subFontSize}
                              fontWeight={700}
                              fontFamily="JetBrains Mono, monospace"
                              opacity={0.86}
                              style={{ pointerEvents: 'none' }}
                            >
                              {formatShortDemand(demand)} · {sharePct}%
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Внутренние дугообразные швы между частями облака */}
                    {pattern.seams.map((d, idx) => (
                      <path
                        key={idx}
                        d={d}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.65}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                        opacity={0.84}
                        style={{ pointerEvents: 'none' }}
                      />
                    ))}
                  </g>

                  {/* Непрерывный внешний контур облака поверх обрезанных частей */}
                  <path
                    d={pattern.outlinePath}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isCatFocused ? 3.1 : 2.1}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'none' }}
                  />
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
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: inspector.color,
                  flexShrink: 0,
                }}
              />
              <strong style={{ fontSize: 13.5 }}>{inspector.title}</strong>
              <span className="badge mono" style={{ fontSize: 10.5 }}>
                {inspector.demand.toLocaleString('ru-RU')} уч. ({inspector.share}%)
              </span>
              <span className="badge" style={{ fontSize: 10.5 }}>
                {inspector.patternLabel}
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
          <div
            style={{
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Sparkles size={13} color="var(--accent)" />
            Крупные направления используют паттерны на 6–8 частей, средние — на 4–5, компактные — на 3.
            Нажмите «Паттерны (24)», чтобы просмотреть и примерить любую форму.
          </div>
        )}
      </div>
    </div>
  );
}
