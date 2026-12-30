import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, RotateCcw, Shuffle, Sparkles, TrendingUp } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import {
  CLOUD_PATTERNS,
  getCloudPatternById,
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

interface DomainStyle {
  /** Основной чистый цвет облака (светлая и тёмная тема). */
  fillLight: string;
  fillDark: string;
  /** Яркий акцентный цвет подсвеченной округлой доли при наведении. */
  highlightLight: string;
  highlightDark: string;
  /** Цвет толстого плавного внешнего контура и обводки выбранной доли. */
  strokeLight: string;
  strokeDark: string;
  /** Цвет жёсткой смещённой тени (как на эталонном фото). */
  shadowLight: string;
  shadowDark: string;
  /** Цвет основного текста и акцента для точек/инспектора. */
  textLight: string;
  textDark: string;
  accent: string;
}

interface DomainSlot {
  category: string;
  shortLabel: string;
  cx: number;
  cy: number;
  zBase: number;
  defaultPatternId: string;
  allowedCounts: CloudPartCount[];
}

interface PuffAssignment {
  puffIndex: number;
  kind: 'sub' | 'kw';
  label: string;
  fullLabel: string;
  demand: number;
  subObj?: CloudSubDomain;
  keyword?: string;
}

const DOMAIN_STYLES: Record<string, DomainStyle> = {
  Программирование: {
    fillLight: '#d8f5a2',
    fillDark: '#365928',
    highlightLight: '#b9f054',
    highlightDark: '#4f8533',
    strokeLight: '#172318',
    strokeDark: '#d9f99d',
    shadowLight: 'rgba(20, 45, 22, 0.16)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#122014',
    textDark: '#f4fce3',
    accent: '#16a34a',
  },
  'Иностранные языки': {
    fillLight: '#d0e4ff',
    fillDark: '#233f6b',
    highlightLight: '#93c5fd',
    highlightDark: '#3560a3',
    strokeLight: '#132645',
    strokeDark: '#93c5fd',
    shadowLight: 'rgba(19, 38, 69, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#0f213f',
    textDark: '#eff6ff',
    accent: '#2563eb',
  },
  'Бизнес и финансы': {
    fillLight: '#fef0c7',
    fillDark: '#5e4516',
    highlightLight: '#fcd36d',
    highlightDark: '#87621c',
    strokeLight: '#33240a',
    strokeDark: '#fcd34d',
    shadowLight: 'rgba(66, 44, 10, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#2e1f06',
    textDark: '#fffbeb',
    accent: '#d97706',
  },
  'Математика и наука': {
    fillLight: '#cef0fd',
    fillDark: '#1c4c66',
    highlightLight: '#7dd3fc',
    highlightDark: '#256b91',
    strokeLight: '#0d2b3d',
    strokeDark: '#7dd3fc',
    shadowLight: 'rgba(13, 43, 61, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#0b2535',
    textDark: '#f0f9ff',
    accent: '#0284c7',
  },
  'Подготовка к экзаменам': {
    fillLight: '#ffe4d1',
    fillDark: '#633219',
    highlightLight: '#fdb17e',
    highlightDark: '#8c4620',
    strokeLight: '#3a1b0a',
    strokeDark: '#fdba74',
    shadowLight: 'rgba(58, 27, 10, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#361808',
    textDark: '#fff7ed',
    accent: '#ea580c',
  },
  'История и гуманитарные': {
    fillLight: '#ebe2ff',
    fillDark: '#422c6b',
    highlightLight: '#cbb3fa',
    highlightDark: '#5e3f96',
    strokeLight: '#261742',
    strokeDark: '#c4b5fd',
    shadowLight: 'rgba(38, 23, 66, 0.14)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#241540',
    textDark: '#f5f3ff',
    accent: '#7c3aed',
  },
  'Личная эффективность': {
    fillLight: '#e6ecf5',
    fillDark: '#303c52',
    highlightLight: '#c3d0e3',
    highlightDark: '#465878',
    strokeLight: '#1f293b',
    strokeDark: '#cbd5e1',
    shadowLight: 'rgba(30, 41, 59, 0.14)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#182130',
    textDark: '#f8fafc',
    accent: '#475569',
  },
  'Дизайн и творчество': {
    fillLight: '#ffe0ec',
    fillDark: '#5c263d',
    highlightLight: '#f9adc9',
    highlightDark: '#853557',
    strokeLight: '#3b1224',
    strokeDark: '#f9a8d4',
    shadowLight: 'rgba(59, 18, 36, 0.14)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#360f20',
    textDark: '#fdf2f8',
    accent: '#e11d48',
  },
  'Медицина и здоровье': {
    fillLight: '#cdf7ec',
    fillDark: '#194f45',
    highlightLight: '#80e6cf',
    highlightDark: '#217364',
    strokeLight: '#0c3029',
    strokeDark: '#6ee7b7',
    shadowLight: 'rgba(12, 48, 41, 0.14)',
    shadowDark: 'rgba(0, 0, 0, 0.5)',
    textLight: '#0a2923',
    textDark: '#ecfdf5',
    accent: '#0d9488',
  },
};

/** Гармоничная панорама неба: крупные направления в центре и среднем плане, компактные по краям. */
const DOMAIN_SLOTS: DomainSlot[] = [
  {
    category: 'Личная эффективность',
    shortLabel: 'Продуктивность',
    cx: 452,
    cy: 112,
    zBase: 1,
    defaultPatternId: 'p3_classic_trio',
    allowedCounts: [2, 3, 4],
  },
  {
    category: 'История и гуманитарные',
    shortLabel: 'История',
    cx: 746,
    cy: 112,
    zBase: 2,
    defaultPatternId: 'p4_balanced_arc',
    allowedCounts: [3, 4, 5],
  },
  {
    category: 'Иностранные языки',
    shortLabel: 'Языки',
    cx: 222,
    cy: 238,
    zBase: 3,
    defaultPatternId: 'p4_reference',
    allowedCounts: [4, 5, 6],
  },
  {
    category: 'Бизнес и финансы',
    shortLabel: 'Финансы',
    cx: 966,
    cy: 238,
    zBase: 4,
    defaultPatternId: 'p5_cumulus_wave',
    allowedCounts: [4, 5, 6],
  },
  {
    category: 'Программирование',
    shortLabel: 'Программирование',
    cx: 590,
    cy: 274,
    zBase: 5,
    defaultPatternId: 'p8_billow_crown',
    allowedCounts: [6, 7, 8],
  },
  {
    category: 'Дизайн и творчество',
    shortLabel: 'Дизайн',
    cx: 120,
    cy: 404,
    zBase: 6,
    defaultPatternId: 'p3_wave_right',
    allowedCounts: [2, 3],
  },
  {
    category: 'Медицина и здоровье',
    shortLabel: 'Здоровье',
    cx: 1060,
    cy: 404,
    zBase: 6,
    defaultPatternId: 'p2_high_step',
    allowedCounts: [2, 3],
  },
  {
    category: 'Математика и наука',
    shortLabel: 'Математика',
    cx: 356,
    cy: 422,
    zBase: 7,
    defaultPatternId: 'p4_reference',
    allowedCounts: [3, 4, 5],
  },
  {
    category: 'Подготовка к экзаменам',
    shortLabel: 'Экзамены',
    cx: 824,
    cy: 422,
    zBase: 8,
    defaultPatternId: 'p4_balanced_arc',
    allowedCounts: [3, 4, 5],
  },
];

const SHORT_SUB_LABELS: Record<string, string> = {
  sub_py_ai: 'Python',
  sub_js_web: 'JS / Web',
  sub_sql_data: 'SQL',
  sub_sys_cs: 'Go / Rust',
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
  sub_habits: 'Привычки',
  sub_uxui: 'UX / UI',
  sub_health: 'Сон',
};

const SHORT_DOMAIN_KW: Record<string, string[]> = {
  Программирование: ['API', 'TS', 'ML', 'ООП', 'Git', 'React', 'HTTP', 'Тесты'],
  'Иностранные языки': ['CEFR', 'Слова', 'Речь', 'Аудио', 'B1–B2', 'A0–A2', 'Чтение'],
  'Бизнес и финансы': ['KPI', 'Акции', 'Налоги', 'Риск', 'Рынок', 'Доход'],
  'Математика и наука': ['Стат.', 'Логика', 'Химия', 'Био', 'Предел'],
  'Подготовка к экзаменам': ['ФИПИ', 'Тесты', 'Баллы', 'Эссе', 'Темы'],
  'История и гуманитарные': ['Даты', 'Культ.', 'СССР', 'Войны', 'Эпохи'],
  'Личная эффективность': ['Фокус', 'SM-2', 'Цели', 'Ритм', 'План'],
  'Дизайн и творчество': ['Figma', 'Цвет', 'Сетка', 'Шрифт'],
  'Медицина и здоровье': ['Сон', 'Питание', 'Био', 'Псих.'],
};

const PART_COUNT_FILTERS: Array<CloudPartCount | 'ALL'> = ['ALL', 2, 3, 4, 5, 6, 7, 8];

function buildDefaultPatternMap(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of DOMAIN_SLOTS) out[s.category] = s.defaultPatternId;
  return out;
}

/** Распределяет подразделы и ключевые темы направления по округлым долям облака (самым крупным — главное). */
function assignPuffs(
  slot: DomainSlot,
  pattern: CloudPattern,
  domainDemand: number,
): PuffAssignment[] {
  const dom = CLOUD_DOMAINS.find((d) => d.category === slot.category);
  const subs = [...(dom?.subdomains ?? [])].sort((a, b) => b.demand3m - a.demand3m);

  const used = new Set<string>(subs.map((s) => (SHORT_SUB_LABELS[s.id] ?? s.label).toLowerCase()));
  const extras = (SHORT_DOMAIN_KW[slot.category] ?? []).filter((k) => !used.has(k.toLowerCase()));

  const puffOrder = pattern.parts
    .map((p, idx) => ({ idx, w: p.sizeWeight }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.idx);

  const out: PuffAssignment[] = [];
  let subIdx = 0;
  let kwIdx = 0;

  for (const puffIndex of puffOrder) {
    if (subIdx < subs.length) {
      const sub = subs[subIdx++];
      out.push({
        puffIndex,
        kind: 'sub',
        label: SHORT_SUB_LABELS[sub.id] ?? sub.label,
        fullLabel: sub.label,
        demand: sub.demand3m,
        subObj: sub,
      });
    } else {
      const kw = extras[kwIdx++] ?? 'Темы';
      out.push({
        puffIndex,
        kind: 'kw',
        label: kw,
        fullLabel: kw,
        demand: Math.max(120, Math.round((domainDemand / (pattern.partCount + 2)) * (1 - kwIdx * 0.08))),
        keyword: kw.toLowerCase(),
      });
    }
  }

  return out;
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

function ruPartsLabel(n: number): string {
  if (n === 1) return '1 доля';
  if (n >= 2 && n <= 4) return `${n} доли`;
  return `${n} долей`;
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
  const [patternMap, setPatternMap] = useState<Record<string, string>>(() => buildDefaultPatternMap());
  const [showGallery, setShowGallery] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<CloudPartCount | 'ALL'>('ALL');
  const [targetDomain, setTargetDomain] = useState<string>('Программирование');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [hoveredThumbId, setHoveredThumbId] = useState<string | null>(null);

  const [hovered, setHovered] = useState<
    | { category: string; puffIndex: number }
    | null
  >(null);

  const activeTargetDomain =
    selectedCategory !== 'Все' && DOMAIN_STYLES[selectedCategory]
      ? selectedCategory
      : targetDomain;

  const hasCustomPatterns = useMemo(
    () => DOMAIN_SLOTS.some((s) => patternMap[s.category] !== s.defaultPatternId),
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

  // Вычисляем масштаб каждого облака пропорционально востребованности
  const cloudNodes = useMemo(() => {
    return DOMAIN_SLOTS.map((slot) => {
      const demand = demandByCat[slot.category] ?? 1000;
      const ratio = demand / maxDemand;
      const scale = Number(Math.max(0.92, Math.min(2.14, 2.08 * Math.pow(ratio, 0.40))).toFixed(3));
      const pattern = getCloudPatternById(patternMap[slot.category] ?? slot.defaultPatternId);
      const style = DOMAIN_STYLES[slot.category];
      const assignments = assignPuffs(slot, pattern, demand);
      return { slot, demand, scale, pattern, style, assignments };
    });
  }, [demandByCat, maxDemand, patternMap]);

  // Какие облака и конкретные доли сейчас подсвечены (при наведении ИЛИ фильтре)
  const { brightCats, activeSelectedPuffByCat } = useMemo(() => {
    const cats = new Set<string>();
    const selPuff = new Map<string, number>();

    if (hovered) {
      cats.add(hovered.category);
      selPuff.set(hovered.category, hovered.puffIndex);
      return { brightCats: cats, activeSelectedPuffByCat: selPuff };
    }

    if (!hasActiveFilter) {
      for (const s of DOMAIN_SLOTS) cats.add(s.category);
      return { brightCats: cats, activeSelectedPuffByCat: selPuff };
    }

    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const node of cloudNodes) {
      const dom = CLOUD_DOMAINS.find((d) => d.category === node.slot.category);
      if (!dom) continue;

      const ownsSelectedSub = Boolean(
        selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
      );
      if (ownsSelectedSub && selectedSubId) {
        cats.add(dom.category);
        const asgn = node.assignments.find((a) => a.subObj?.id === selectedSubId);
        if (asgn) selPuff.set(dom.category, asgn.puffIndex);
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
        if (kwFilter) {
          const asgn = node.assignments.find(
            (a) => a.kind === 'kw' && a.keyword?.toLowerCase() === kwFilter,
          );
          if (asgn) selPuff.set(dom.category, asgn.puffIndex);
        }
      }
    }

    return { brightCats: cats, activeSelectedPuffByCat: selPuff };
  }, [
    hovered,
    hasActiveFilter,
    cloudNodes,
    matchingCourses,
    searchQuery,
    selectedCategory,
    selectedSubId,
    selectedKeyword,
    selectedLevel,
    selectedStepType,
  ]);

  const anyDimActive = hovered !== null || hasActiveFilter;

  // Наведённое или выбранное облако всегда всплывает поверх остальных
  const orderedNodes = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    return [...cloudNodes].sort((a, b) => {
      const aTop = a.slot.category === focusCat ? 1 : 0;
      const bTop = b.slot.category === focusCat ? 1 : 0;
      if (aTop !== bTop) return aTop - bTop;
      return a.slot.zBase - b.slot.zBase;
    });
  }, [cloudNodes, hovered, selectedCategory]);

  function handleShuffleLayout() {
    const nextSeed = shuffleSeed + 1;
    setShuffleSeed(nextSeed);
    const nextMap: Record<string, string> = {};
    DOMAIN_SLOTS.forEach((slot, idx) => {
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
    const focusedPuffIdx = activeSelectedPuffByCat.get(focusCat);

    if (focusedPuffIdx !== undefined) {
      const asgn = node.assignments.find((a) => a.puffIndex === focusedPuffIdx);
      if (asgn) {
        return {
          title: `${node.slot.shortLabel} › ${asgn.fullLabel}`,
          patternLabel: `${node.pattern.name} (${ruPartsLabel(node.pattern.partCount)})`,
          demand: asgn.demand,
          share: totalDemand > 0 ? Math.round((asgn.demand / totalDemand) * 100) : 0,
          color: node.style.accent,
          keywords: asgn.subObj?.keywords ?? dom.keywords.slice(0, 7),
          courseCount,
        };
      }
    }

    return {
      title: dom.category,
      patternLabel: `${node.pattern.name} (${ruPartsLabel(node.pattern.partCount)})`,
      demand: node.demand,
      share: totalDemand > 0 ? Math.round((node.demand / totalDemand) * 100) : 0,
      color: node.style.accent,
      keywords: dom.keywords.slice(0, 7),
      courseCount,
    };
  }, [hovered, selectedCategory, cloudNodes, activeSelectedPuffByCat, courses, totalDemand]);

  const activeTargetStyle = DOMAIN_STYLES[activeTargetDomain] ?? DOMAIN_STYLES.Программирование;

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
              {CLOUD_PATTERNS.length} форм · 2–8 долей
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            По умолчанию видно только направление. Наведите на округлую долю облака — она подсветится, остальное затенится.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${showGallery ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowGallery((v) => !v)}
          >
            <LayoutGrid size={13} /> Формы облаков ({CLOUD_PATTERNS.length})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleShuffleLayout}
            title="Подобрать новую гармоничную композицию из 14 форм облаков"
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

      {/* Галерея 14 пышных форм облаков (2–8 округлых частей) */}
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
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Долей:</span>
              {PART_COUNT_FILTERS.map((cnt) => (
                <button
                  key={String(cnt)}
                  type="button"
                  className={`btn btn-sm ${galleryFilter === cnt ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '2px 9px', borderRadius: 999 }}
                  onClick={() => setGalleryFilter(cnt)}
                >
                  {cnt === 'ALL' ? `Все (${CLOUD_PATTERNS.length})` : `${cnt}`}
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
                {DOMAIN_SLOTS.map((s) => (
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
              gridTemplateColumns: 'repeat(auto-fill, minmax(152px, 1fr))',
              gap: 8,
              maxHeight: 290,
              overflowY: 'auto',
              paddingRight: 2,
            }}
          >
            {filteredGalleryPatterns.map((pat) => {
              const isApplied = patternMap[activeTargetDomain] === pat.id;
              const isThumbHovered = hoveredThumbId === pat.id;
              const fill = isDark ? activeTargetStyle.fillDark : activeTargetStyle.fillLight;
              const hi = isDark ? activeTargetStyle.highlightDark : activeTargetStyle.highlightLight;
              const stroke = isDark ? activeTargetStyle.strokeDark : activeTargetStyle.strokeLight;
              const shadow = isDark ? activeTargetStyle.shadowDark : activeTargetStyle.shadowLight;
              const clipId = `thumbUnion_${pat.id}`;

              return (
                <button
                  key={pat.id}
                  type="button"
                  onMouseEnter={() => setHoveredThumbId(pat.id)}
                  onMouseLeave={() => setHoveredThumbId(null)}
                  onClick={() => handleApplyPattern(pat.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '6px 8px 8px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: isApplied
                      ? `2px solid ${activeTargetStyle.accent}`
                      : '1px solid var(--border)',
                    background: isApplied
                      ? isDark
                        ? 'rgba(30, 41, 59, 0.95)'
                        : '#ffffff'
                      : 'var(--surface)',
                    boxShadow: isApplied ? 'var(--shadow-sm)' : 'none',
                    transition: 'border-color 140ms ease',
                  }}
                >
                  <svg viewBox="0 0 200 116" width="100%" style={{ display: 'block', height: 60 }}>
                    <defs>
                      <clipPath id={clipId}>
                        {pat.parts.map((p) => (
                          <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
                        ))}
                      </clipPath>
                    </defs>
                    {/* Жёсткая смещённая тень */}
                    <g transform="translate(3.5 6)">
                      {pat.parts.map((p) => (
                        <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={shadow} />
                      ))}
                    </g>
                    {/* Бесшовный внешний контур объединения (2 прохода) */}
                    <g>
                      {pat.parts.map((p) => (
                        <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx + 3.2} ry={p.ry + 3.2} fill={stroke} />
                      ))}
                    </g>
                    <g>
                      {pat.parts.map((p) => (
                        <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} />
                      ))}
                    </g>
                    {/* При наведении на миниатюру показываем пример разбиения на округлые доли */}
                    {isThumbHovered && (
                      <g clipPath={`url(#${clipId})`}>
                        {pat.parts.map((p, idx) => (
                          <ellipse
                            key={p.id}
                            cx={p.cx}
                            cy={p.cy}
                            rx={p.rx}
                            ry={p.ry}
                            fill={idx === Math.floor(pat.parts.length / 2) ? hi : 'none'}
                            stroke={stroke}
                            strokeWidth={1.6}
                            opacity={idx === Math.floor(pat.parts.length / 2) ? 0.95 : 0.35}
                          />
                        ))}
                      </g>
                    )}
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
                        fontSize: 11,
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
                        fontSize: 10,
                        fontWeight: 700,
                        color: isApplied ? activeTargetStyle.accent : 'var(--text-muted)',
                        flexShrink: 0,
                      }}
                    >
                      {pat.partCount} д.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Главная гармоничная панорама из пышных облаков */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 84% 78% at 50% 50%, rgba(20,184,166,0.08) 0%, #0b1017 88%)'
            : 'radial-gradient(ellipse 86% 78% at 50% 44%, #ffffff 0%, #eff4f9 100%)',
        }}
      >
        <svg
          viewBox="0 0 1180 540"
          width="100%"
          role="img"
          aria-label="Карта облаков востребованных направлений (14 пышных форм, 2–8 округлых долей)"
          style={{ display: 'block', maxHeight: 540, userSelect: 'none' }}
        >
          <defs>
            {cloudNodes.map((node) => (
              <clipPath
                key={node.slot.category}
                id={`puffUnionClip_${safeId(node.slot.category)}_${node.pattern.id}`}
              >
                {node.pattern.parts.map((p) => (
                  <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
                ))}
              </clipPath>
            ))}
          </defs>

          {orderedNodes.map((node) => {
            const { slot, scale, pattern, style, assignments } = node;
            const isCatBright = !anyDimActive || brightCats.has(slot.category);
            const focusedPuffIndex = activeSelectedPuffByCat.get(slot.category);
            const isCloudRevealed = focusedPuffIndex !== undefined;

            const fill = isDark ? style.fillDark : style.fillLight;
            const highlight = isDark ? style.highlightDark : style.highlightLight;
            const stroke = isDark ? style.strokeDark : style.strokeLight;
            const shadow = isDark ? style.shadowDark : style.shadowLight;
            const textColor = isDark ? style.textDark : style.textLight;

            const clipId = `puffUnionClip_${safeId(slot.category)}_${pattern.id}`;
            const tx = slot.cx - 100 * scale;
            const ty = slot.cy - 60 * scale;

            // Толщина контура остаётся одинаково элегантной на крупных и компактных облаках
            const contourExpand = Number((3.4 / Math.pow(scale, 0.55)).toFixed(2));
            const titleFont = Number(
              Math.min(
                14.5,
                Math.max(8.5, (pattern.titleMaxW / Math.max(4, slot.shortLabel.length)) * 1.48),
              ).toFixed(2),
            );

            const focusedPuff =
              focusedPuffIndex !== undefined ? pattern.parts[focusedPuffIndex] : null;
            const focusedAsgn =
              focusedPuffIndex !== undefined
                ? assignments.find((a) => a.puffIndex === focusedPuffIndex) ?? null
                : null;

            return (
              <g
                key={slot.category}
                style={{
                  opacity: isCatBright ? 1 : 0.16,
                  filter: isCatBright ? 'none' : 'grayscale(0.7)',
                  transition: 'opacity 220ms ease, filter 220ms ease',
                }}
                onMouseLeave={() => {
                  setHovered((cur) => (cur?.category === slot.category ? null : cur));
                }}
              >
                <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${scale})`}>
                  {/* 1. Объёмная смещённая тень облака (как на эталонном фото) */}
                  <g transform="translate(3.5 6.5)" style={{ pointerEvents: 'none' }}>
                    {pattern.parts.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={shadow} />
                    ))}
                  </g>

                  {/* 2. Единый гладкий внешний контур объединения (без единой внутренней линии!) */}
                  <g style={{ pointerEvents: 'none' }}>
                    {pattern.parts.map((p) => (
                      <ellipse
                        key={p.id}
                        cx={p.cx}
                        cy={p.cy}
                        rx={p.rx + contourExpand}
                        ry={p.ry + contourExpand}
                        fill={stroke}
                      />
                    ))}
                  </g>

                  {/* 3. Чистая заливка всего облака (абсолютно бесшовная по умолчанию!) */}
                  <g style={{ pointerEvents: 'none' }}>
                    {pattern.parts.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} />
                    ))}
                  </g>

                  {/* 4. Режим наведения / выбора конкретной округлой доли (как на фото 2–5!) */}
                  {isCloudRevealed && focusedPuff && focusedAsgn && (
                    <g clipPath={`url(#${clipId})`} style={{ pointerEvents: 'none' }}>
                      {/* Затенение остальной части того же облака */}
                      <rect
                        x="0"
                        y="0"
                        width="200"
                        height="116"
                        fill={isDark ? 'rgba(2, 6, 23, 0.56)' : 'rgba(15, 23, 42, 0.24)'}
                      />

                      {/* Деликатные ориентиры соседних округлых долей, чтобы легко переводить мышь */}
                      {assignments.map((asgn) => {
                        if (asgn.puffIndex === focusedPuffIndex) return null;
                        const p = pattern.parts[asgn.puffIndex];
                        const sibFont = Number(
                          Math.min(7.2, Math.max(4.6, ((p.rx * 1.38) / Math.max(3, asgn.label.length)) * 1.35)).toFixed(2),
                        );
                        return (
                          <g key={p.id}>
                            <ellipse
                              cx={p.cx}
                              cy={p.cy}
                              rx={p.rx}
                              ry={p.ry}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={1.1}
                              strokeDasharray="3 2.5"
                              vectorEffect="non-scaling-stroke"
                              opacity={0.32}
                            />
                            <text
                              x={p.labelX}
                              y={p.labelY + sibFont * 0.34}
                              textAnchor="middle"
                              fill={textColor}
                              fontSize={sibFont}
                              fontWeight={650}
                              fontFamily="Inter, system-ui, sans-serif"
                              opacity={0.56}
                            >
                              {asgn.label}
                            </text>
                          </g>
                        );
                      })}

                      {/* Яркая подсвеченная округлая доля с полным плавным внутренним контуром! */}
                      <ellipse
                        cx={focusedPuff.cx}
                        cy={focusedPuff.cy}
                        rx={focusedPuff.rx}
                        ry={focusedPuff.ry}
                        fill={highlight}
                        stroke={stroke}
                        strokeWidth={2.5}
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={focusedPuff.labelX}
                        y={focusedPuff.labelY + 1.5}
                        textAnchor="middle"
                        fill={textColor}
                        fontSize={Number(
                          Math.min(
                            10.6,
                            Math.max(5.8, ((focusedPuff.rx * 1.58) / Math.max(3, focusedAsgn.label.length)) * 1.42),
                          ).toFixed(2),
                        )}
                        fontWeight={800}
                        letterSpacing="-0.02em"
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {focusedAsgn.label}
                      </text>
                    </g>
                  )}

                  {/* По умолчанию видно ТОЛЬКО название направления! */}
                  {!isCloudRevealed && (
                    <text
                      x={pattern.titleX}
                      y={pattern.titleY}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize={titleFont}
                      fontWeight={800}
                      letterSpacing="-0.02em"
                      fontFamily="Inter, system-ui, sans-serif"
                      style={{ pointerEvents: 'none' }}
                    >
                      {slot.shortLabel}
                    </text>
                  )}

                  {/* Невидимые интерактивные области для каждой округлой доли (0 мёртвых зон!) */}
                  {assignments.map((asgn) => {
                    const p = pattern.parts[asgn.puffIndex];
                    return (
                      <ellipse
                        key={`hit_${p.id}`}
                        cx={p.cx}
                        cy={p.cy}
                        rx={p.rx}
                        ry={p.ry}
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => {
                          setHovered({ category: slot.category, puffIndex: asgn.puffIndex });
                        }}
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
                          {`${slot.shortLabel} › ${asgn.fullLabel} — ${asgn.demand.toLocaleString('ru-RU')} уч.`}
                        </title>
                      </ellipse>
                    );
                  })}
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
            Наведите на любую часть облака, чтобы раскрыть и подсветить его округлый раздел.
            В меню «Формы облаков (14)» можно примерить любую форму от 2 до 8 долей.
          </div>
        )}
      </div>
    </div>
  );
}
