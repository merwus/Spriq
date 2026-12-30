import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Loader2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';
import { getAuthHeaders } from '../services/authApi';
import {
  buildDrilldownVoronoiMap,
  buildVoronoiCloudMap,
  type VoronoiSubCell,
} from '../services/voronoiCloudEngine';

export interface ServerDemandPayload {
  days: number;
  cutoff: string;
  demandByCategory: Record<string, number>;
  coursesByCategory: Record<string, number>;
  demandByKeyword: Record<string, number>;
}

interface CloudMapSnapshot {
  version: number;
  builtAt: string;
  nextRebuildAt: string;
  triggerSource: 'initial' | 'weekly_auto' | 'admin_manual';
  triggeredBy?: string | null;
  intervalDays: number;
  demandByCategory: Record<string, number>;
  combinedDemandByCategory?: Record<string, number>;
  coursesByCategory: Record<string, number>;
  demandByKeyword: Record<string, number>;
}

interface CourseCloudMapProps {
  courses: CustomCourse[];
  matchingCourses: CustomCourse[];
  serverDemand: ServerDemandPayload | null;
  userRole?: string;
  onToast?: (message: string) => void;
  searchQuery: string;
  selectedCategory: string;
  selectedSubId: string | null;
  selectedKeyword: string | null;
  selectedLevel: string;
  selectedStepType: CustomStepType | 'ALL';
  onSelectCategory: (category: string) => void;
  onSelectSubDomain: (category: string, sub: CloudSubDomain | null) => void;
  onSelectKeyword: (keyword: string | null, category?: string) => void;
  onResetFilters: () => void;
  resetSignal?: number;
}

interface DomainStyle {
  fillLight: string;
  fillDark: string;
  subShadesLight: [string, string, string, string, string];
  subShadesDark: [string, string, string, string, string];
  strokeLight: string;
  strokeDark: string;
  textLight: string;
  textDark: string;
  accent: string;
}

const DOMAIN_STYLES: Record<string, DomainStyle> = {
  Программирование: {
    fillLight: '#c8f09c',
    fillDark: '#365928',
    subShadesLight: ['#ddf7bd', '#bfe98d', '#a3dc62', '#87cc3f', '#6eb829'],
    subShadesDark: ['#457031', '#3b612a', '#325224', '#29441e', '#4f8533'],
    strokeLight: '#2f6f1b',
    strokeDark: '#d9f99d',
    textLight: '#16380b',
    textDark: '#f4fce3',
    accent: '#15803d',
  },
  'Иностранные языки': {
    fillLight: '#bfd9ff',
    fillDark: '#233f6b',
    subShadesLight: ['#d8e8ff', '#b2d1ff', '#8dbbff', '#6ba4fc', '#4e8df2'],
    subShadesDark: ['#2f538c', '#284778', '#223d69', '#1c3357', '#3864a8'],
    strokeLight: '#1d4f9e',
    strokeDark: '#93c5fd',
    textLight: '#102a59',
    textDark: '#eff6ff',
    accent: '#1d4ed8',
  },
  'Бизнес и финансы': {
    fillLight: '#fde6a3',
    fillDark: '#5e4516',
    subShadesLight: ['#fef0c7', '#fce08a', '#f9cf5b', '#f2bd34', '#e0a514'],
    subShadesDark: ['#7d5c1e', '#6d501a', '#5f4616', '#503b12', '#8c6620'],
    strokeLight: '#a6620a',
    strokeDark: '#fcd34d',
    textLight: '#4a2b04',
    textDark: '#fffbeb',
    accent: '#b45309',
  },
  'Математика и наука': {
    fillLight: '#b3e6fb',
    fillDark: '#1c4c66',
    subShadesLight: ['#d1f0fd', '#a3dff8', '#79d0f4', '#50beeb', '#2fa9dc'],
    subShadesDark: ['#256385', '#205573', '#1c4a63', '#173e54', '#2c749c'],
    strokeLight: '#0c6694',
    strokeDark: '#7dd3fc',
    textLight: '#07354d',
    textDark: '#f0f9ff',
    accent: '#0369a1',
  },
  'Подготовка к экзаменам': {
    fillLight: '#ffd3b6',
    fillDark: '#633219',
    subShadesLight: ['#ffe4d1', '#fcc49f', '#f8ab78', '#f29050', '#e37732'],
    subShadesDark: ['#824221', '#733a1d', '#633219', '#542a15', '#914923'],
    strokeLight: '#b54516',
    strokeDark: '#fdba74',
    textLight: '#4f1b06',
    textDark: '#fff7ed',
    accent: '#c2410c',
  },
  'История и гуманитарные': {
    fillLight: '#ddd0fd',
    fillDark: '#422c6b',
    subShadesLight: ['#ece5fe', '#d3c2fc', '#bba1f9', '#a282f4', '#8b66ea'],
    subShadesDark: ['#563a8a', '#4b3378', '#412c69', '#372559', '#61419e'],
    strokeLight: '#5a2ca8',
    strokeDark: '#c4b5fd',
    textLight: '#2c1257',
    textDark: '#f5f3ff',
    accent: '#6d28d9',
  },
  'Личная эффективность': {
    // Уникальный фуксиево-сливовый оттенок: серый цвет зарезервирован исключительно для неначатых курсов (0%).
    fillLight: '#f5cafc',
    fillDark: '#571f61',
    subShadesLight: ['#fae1fe', '#f1b9fb', '#e896f7', '#dc75ee', '#cc55e0'],
    subShadesDark: ['#6e287a', '#5f2269', '#511c59', '#43174a', '#7c2f8a'],
    strokeLight: '#931ca8',
    strokeDark: '#f0abfc',
    textLight: '#470a52',
    textDark: '#fdf4ff',
    accent: '#a21caf',
  },
  'Дизайн и творчество': {
    fillLight: '#fec9de',
    fillDark: '#5c263d',
    subShadesLight: ['#ffe0ec', '#fbb5d0', '#f691b8', '#ed6fa1', '#df508a'],
    subShadesDark: ['#7a3351', '#6b2c47', '#5c263d', '#4f2034', '#8c3a5d'],
    strokeLight: '#ad1846',
    strokeDark: '#f9a8d4',
    textLight: '#520a21',
    textDark: '#fdf2f8',
    accent: '#be123c',
  },
  'Медицина и здоровье': {
    fillLight: '#b3efe2',
    fillDark: '#194f45',
    subShadesLight: ['#d2f7ef', '#9fe8d7', '#71d9c1', '#46c7ab', '#24b093'],
    subShadesDark: ['#226b5e', '#1e5c51', '#1a4f45', '#15423a', '#277a6b'],
    strokeLight: '#0c6e62',
    strokeDark: '#6ee7b7',
    textLight: '#063b34',
    textDark: '#ecfdf5',
    accent: '#0f766e',
  },
};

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

function useIsMobileMap(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 960px)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 960px)');
    const onChange = (e: MediaQueryListEvent) => setMobile(e.matches);
    setMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '7 дн.';
  try {
    return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  } catch {
    return '7 дн.';
  }
}

export function CourseCloudMap({
  courses,
  matchingCourses,
  serverDemand,
  userRole = 'user',
  onToast,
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
  resetSignal = 0,
}: CourseCloudMapProps) {
  const isDark = useIsDarkTheme();
  const isMobile = useIsMobileMap();
  const orientation = isMobile ? 'portrait' : 'landscape';
  const isAdmin = userRole === 'admin';

  const [snapshot, setSnapshot] = useState<CloudMapSnapshot | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [drillCategory, setDrillCategory] = useState<string | null>(null);
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [hoveredSubId, setHoveredSubId] = useState<string | null>(null);

  useEffect(() => {
    if (!resetSignal) return;
    setDrillCategory(null);
    setHoveredCat(null);
    setHoveredSubId(null);
  }, [resetSignal]);

  useEffect(() => {
    let active = true;
    void fetch('/api/courses/cloud-map?days=90')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CloudMapSnapshot | null) => {
        if (active && data?.demandByCategory) setSnapshot(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Выход из режима погружения по клавише Escape
  useEffect(() => {
    if (!drillCategory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrillCategory(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drillCategory]);

  // Синхронизируем выход из drill-down при сбросе фильтра снаружи
  useEffect(() => {
    if (drillCategory && selectedCategory !== 'Все' && selectedCategory !== drillCategory) {
      setDrillCategory(selectedCategory);
    }
  }, [selectedCategory, drillCategory]);

  const handleAdminRebuild = useCallback(async () => {
    if (!isAdmin || rebuilding) return;
    setRebuilding(true);
    try {
      const res = await fetch('/api/courses/cloud-map/rebuild?days=90', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as CloudMapSnapshot & { detail?: string };
      if (!res.ok) {
        onToast?.(data.detail ?? 'Не удалось перестроить карту.');
        return;
      }
      setSnapshot(data);
      onToast?.(`Карта обновлена (v${data.version}).`);
    } catch {
      onToast?.('Не удалось связаться с сервером.');
    } finally {
      setRebuilding(false);
    }
  }, [isAdmin, rebuilding, onToast]);

  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'Все' ||
      selectedSubId ||
      selectedKeyword ||
      selectedLevel !== 'ALL' ||
      selectedStepType !== 'ALL',
  );

  const demandByCat = useMemo(() => {
    const out: Record<string, number> = {};
    for (const dom of CLOUD_DOMAINS) {
      if (snapshot?.combinedDemandByCategory?.[dom.category] !== undefined) {
        out[dom.category] = snapshot.combinedDemandByCategory[dom.category];
        continue;
      }
      const serverVal =
        snapshot?.demandByCategory?.[dom.category] ??
        serverDemand?.demandByCategory[dom.category] ??
        0;
      const localVal = courses
        .filter((c) => c.category === dom.category)
        .reduce((s, c) => s + Math.min(250, c.learnersCount), 0);
      out[dom.category] = dom.demand3m + serverVal + Math.round(localVal * 0.25);
    }
    return out;
  }, [snapshot, courses, serverDemand]);

  const macroLayout = useMemo(
    () => buildVoronoiCloudMap(demandByCat, orientation),
    [demandByCat, orientation],
  );

  const drillLayout = useMemo(() => {
    if (!drillCategory) return null;
    const d = demandByCat[drillCategory] ?? 1000;
    return buildDrilldownVoronoiMap(drillCategory, d, orientation);
  }, [drillCategory, demandByCat, orientation]);

  // Какие направления подсвечены в обзорном режиме
  const brightCats = useMemo(() => {
    const set = new Set<string>();
    if (hoveredCat) {
      set.add(hoveredCat);
      return set;
    }
    if (!hasActiveFilter) {
      for (const c of macroLayout.cells) set.add(c.category);
      return set;
    }

    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const cell of macroLayout.cells) {
      const dom = CLOUD_DOMAINS.find((d) => d.category === cell.category);
      if (!dom) continue;

      const ownsSelectedSub = Boolean(
        selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
      );
      if (ownsSelectedSub) {
        set.add(dom.category);
        continue;
      }
      if (selectedCategory !== 'Все' && selectedCategory !== dom.category) continue;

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
        set.add(dom.category);
      }
    }
    return set;
  }, [
    hoveredCat,
    hasActiveFilter,
    macroLayout.cells,
    matchingCourses,
    searchQuery,
    selectedCategory,
    selectedSubId,
    selectedKeyword,
    selectedLevel,
    selectedStepType,
  ]);

  function handleSubCellClick(category: string, cell: VoronoiSubCell) {
    if (cell.kind === 'sub' && cell.subObj) {
      const already = selectedSubId === cell.subObj.id;
      onSelectSubDomain(category, already ? null : cell.subObj);
    } else if (cell.kind === 'kw' && cell.keyword) {
      const already =
        selectedKeyword?.toLowerCase() === cell.keyword.toLowerCase() &&
        selectedCategory === category;
      onSelectKeyword(already ? null : cell.keyword, category);
    }
  }

  function handleExitDrill() {
    setDrillCategory(null);
    setHoveredSubId(null);
    onResetFilters();
  }

  // Компактная нижняя строка подробностей при наведении или погружении
  const inspector = useMemo(() => {
    if (drillLayout) {
      const dom = CLOUD_DOMAINS.find((d) => d.category === drillLayout.category);
      const style = DOMAIN_STYLES[drillLayout.category] ?? DOMAIN_STYLES.Программирование;
      const focusedCell =
        (hoveredSubId ? drillLayout.cells.find((c) => c.id === hoveredSubId) : null) ??
        drillLayout.cells.find(
          (c) =>
            (c.kind === 'sub' && c.subObj?.id === selectedSubId) ||
            (c.kind === 'kw' && c.keyword && selectedKeyword?.toLowerCase() === c.keyword.toLowerCase()),
        ) ??
        null;

      if (focusedCell) {
        return {
          category: drillLayout.category,
          title: `${drillLayout.shortLabel} › ${focusedCell.fullLabel}`,
          meta: `${focusedCell.demand.toLocaleString('ru-RU')} уч. · ${focusedCell.sharePct}%`,
          color: style.accent,
          keywords: (focusedCell.subObj?.keywords ?? dom?.keywords ?? []).slice(0, 5),
        };
      }
      return {
        category: drillLayout.category,
        title: drillLayout.category,
        meta: `${(demandByCat[drillLayout.category] ?? 0).toLocaleString('ru-RU')} уч. · ${drillLayout.cells.length} разделов`,
        color: style.accent,
        keywords: (dom?.keywords ?? []).slice(0, 5),
      };
    }

    const focusCat = hoveredCat ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    if (!focusCat) return null;
    const cell = macroLayout.cells.find((c) => c.category === focusCat);
    const dom = CLOUD_DOMAINS.find((d) => d.category === focusCat);
    if (!cell || !dom) return null;
    const style = DOMAIN_STYLES[focusCat] ?? DOMAIN_STYLES.Программирование;
    const subCell = hoveredSubId ? cell.subCells.find((s) => s.id === hoveredSubId) : null;

    return {
      category: focusCat,
      title: subCell ? `${cell.shortLabel} › ${subCell.fullLabel}` : dom.category,
      meta: `${cell.demand.toLocaleString('ru-RU')} уч. · ${cell.sharePct}% · клик — открыть все разделы`,
      color: style.accent,
      keywords: (subCell?.subObj?.keywords ?? dom.keywords).slice(0, 5),
    };
  }, [
    drillLayout,
    hoveredSubId,
    selectedSubId,
    selectedKeyword,
    hoveredCat,
    selectedCategory,
    macroLayout.cells,
    demandByCat,
  ]);

  const anyMacroDim = hoveredCat !== null || hasActiveFilter;
  const drillStyle = drillLayout
    ? (DOMAIN_STYLES[drillLayout.category] ?? DOMAIN_STYLES.Программирование)
    : null;

  return (
    <div
      className="card"
      style={{
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}
    >
      {/* Минималистичная шапка в одну строку (с хлебными крошками в режиме погружения) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '10px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {drillLayout ? (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExitDrill}
              >
                <ArrowLeft size={13} /> Все направления
              </button>
              <strong style={{ fontSize: 14 }}>{drillLayout.category}</strong>
            </>
          ) : (
            <>
              <strong style={{ fontSize: 14 }}>Карта направлений</strong>
              <span
                title={
                  snapshot
                    ? `Версия v${snapshot.version} · обновлено ${formatShortDate(snapshot.builtAt)}`
                    : 'Автообновление раз в неделю'
                }
                style={{
                  fontSize: 11.5,
                  color: 'var(--text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <CalendarClock size={12} />
                {snapshot ? `до ${formatShortDate(snapshot.nextRebuildAt)}` : 'раз в неделю'}
              </span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleAdminRebuild()}
              disabled={rebuilding}
              title="Перестроить карту по текущему спросу"
            >
              {rebuilding ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              Перестроить
            </button>
          )}
          {hasActiveFilter && !drillLayout && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
              <RotateCcw size={13} /> Сброс
            </button>
          )}
        </div>
      </div>

      {/* Интерактивная скруглённая диаграмма Вороного на всю область карточки (на планшете и телефоне — компактный квадрат) */}
      <div
        style={{
          padding: 0,
          overflow: 'hidden',
          background: isDark ? '#0b1017' : '#e6edf4',
          display: isMobile ? 'flex' : 'block',
          justifyContent: isMobile ? 'center' : undefined,
        }}
      >
        <svg
          key={drillLayout ? `drill_${drillLayout.category}_${orientation}` : `macro_${orientation}`}
          viewBox={`0 0 ${(drillLayout ?? macroLayout).width} ${(drillLayout ?? macroLayout).height}`}
          width="100%"
          role="img"
          aria-label={
            drillLayout
              ? `Разделы направления ${drillLayout.category}`
              : 'Карта востребованных направлений'
          }
          onMouseLeave={() => {
            setHoveredCat(null);
            setHoveredSubId(null);
          }}
          style={{
            display: 'block',
            maxWidth: isMobile ? 480 : undefined,
            aspectRatio: isMobile ? '1 / 1' : undefined,
            userSelect: 'none',
            animation: 'voronoiZoomIn 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <style>{`
            @keyframes voronoiZoomIn {
              0% { opacity: 0.45; transform: scale(0.975); transform-origin: center; }
              100% { opacity: 1; transform: scale(1); transform-origin: center; }
            }
          `}</style>

          {/* Точный клип для вложенных подразделов при наведении — 0 выходов за контур ячейки */}
          {!drillLayout && (
            <defs>
              {macroLayout.cells.map((cell) => (
                <clipPath key={`vc_${cell.category}`} id={`voronoiCellClip_${cell.rank}`}>
                  <path d={cell.clipPath} />
                </clipPath>
              ))}
            </defs>
          )}

          {/* === РЕЖИМ ПОГРУЖЕНИЯ (DRILL-DOWN): 100% разделов выбранного направления крупным планом === */}
          {drillLayout && drillStyle ? (
            <g>
              {drillLayout.cells.map((sc) => {
                const isActive =
                  hoveredSubId === sc.id ||
                  (sc.kind === 'sub' && selectedSubId === sc.subObj?.id) ||
                  (sc.kind === 'kw' &&
                    sc.keyword &&
                    selectedKeyword?.toLowerCase() === sc.keyword.toLowerCase());
                const anyFocused =
                  hoveredSubId !== null ||
                  Boolean(selectedSubId) ||
                  Boolean(selectedKeyword);

                const shades = isDark ? drillStyle.subShadesDark : drillStyle.subShadesLight;
                const fill = shades[sc.shadeStep % shades.length];
                const stroke = isDark ? drillStyle.strokeDark : drillStyle.strokeLight;
                const textColor = isDark ? drillStyle.textDark : drillStyle.textLight;

                return (
                  <g
                    key={sc.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${sc.fullLabel}, ${sc.sharePct}%`}
                    style={{
                      cursor: 'pointer',
                      opacity: !anyFocused || isActive ? 1 : isDark ? 0.44 : 0.56,
                      transition: 'opacity 180ms ease, filter 180ms ease',
                      filter: isActive ? (isDark ? 'brightness(1.12)' : 'saturate(1.08)') : 'none',
                      outline: 'none',
                    }}
                    onMouseEnter={() => setHoveredSubId(sc.id)}
                    onMouseLeave={() => setHoveredSubId(null)}
                    onFocus={() => setHoveredSubId(sc.id)}
                    onBlur={() => setHoveredSubId(null)}
                    onClick={() => handleSubCellClick(drillLayout.category, sc)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSubCellClick(drillLayout.category, sc);
                      }
                    }}
                  >
                    <path
                      d={sc.softPath}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isActive ? 2.8 : isDark ? 1.8 : 1.5}
                      strokeLinejoin="round"
                    />
                    <text
                      x={sc.labelX}
                      y={sc.labelY - Math.min(7, sc.labelFont * 0.34)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={textColor}
                      fontSize={sc.labelFont}
                      fontWeight={800}
                      letterSpacing="-0.02em"
                      fontFamily="Inter, system-ui, sans-serif"
                      style={{ pointerEvents: 'none' }}
                    >
                      {sc.label}
                    </text>
                    <text
                      x={sc.labelX}
                      y={sc.labelY + Math.max(10, sc.labelFont * 0.68)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={textColor}
                      fontSize={Math.max(10, Math.min(13.5, sc.labelFont * 0.58))}
                      fontWeight={650}
                      fontFamily="JetBrains Mono, monospace"
                      opacity={0.72}
                      style={{ pointerEvents: 'none' }}
                    >
                      {sc.sharePct}%
                    </text>
                  </g>
                );
              })}
            </g>
          ) : (
            /* === ОБЗОРНАЯ КАРТА: скруглённая взвешенная диаграмма Вороного без перекрытий === */
            <g>
              {macroLayout.cells.map((cell) => {
                const style = DOMAIN_STYLES[cell.category] ?? DOMAIN_STYLES.Программирование;
                const isBright = !anyMacroDim || brightCats.has(cell.category);
                const isHovered = hoveredCat === cell.category;
                const fill = isDark ? style.fillDark : style.fillLight;
                const shades = isDark ? style.subShadesDark : style.subShadesLight;
                const stroke = isDark ? style.strokeDark : style.strokeLight;
                const textColor = isDark ? style.textDark : style.textLight;

                return (
                  <g
                    key={cell.category}
                    role="button"
                    tabIndex={0}
                    aria-label={`${cell.category} (${cell.sharePct}%) — нажмите для раскрытия разделов`}
                    style={{
                      cursor: 'pointer',
                      opacity: isBright ? 1 : 0.22,
                      filter: isBright ? 'none' : 'grayscale(0.7)',
                      transition: 'opacity 180ms ease, filter 180ms ease',
                      outline: 'none',
                    }}
                    onMouseEnter={() => {
                      if (!isMobile) setHoveredCat(cell.category);
                    }}
                    onMouseLeave={() => {
                      if (!isMobile) {
                        setHoveredCat((c) => (c === cell.category ? null : c));
                        setHoveredSubId(null);
                      }
                    }}
                    onFocus={() => {
                      if (!isMobile) setHoveredCat(cell.category);
                    }}
                    onBlur={() => {
                      if (!isMobile) setHoveredCat(null);
                    }}
                    onClick={() => {
                      setDrillCategory(cell.category);
                      setHoveredCat(null);
                      setHoveredSubId(null);
                      onSelectCategory(cell.category);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDrillCategory(cell.category);
                        onSelectCategory(cell.category);
                      }
                    }}
                  >
                    {/* По умолчанию — одна чистая мягкая ячейка */}
                    {!isHovered && (
                      <>
                        <path
                          d={cell.softPath}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isDark ? 2.1 : 1.65}
                          strokeLinejoin="round"
                        />
                        <text
                          x={cell.titleX}
                          y={cell.titleY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={textColor}
                          fontSize={cell.titleFont}
                          fontWeight={800}
                          letterSpacing="-0.02em"
                          fontFamily="Inter, system-ui, sans-serif"
                          style={{ pointerEvents: 'none' }}
                        >
                          {cell.shortLabel}
                        </text>
                      </>
                    )}

                    {/* При наведении — мгновенный предпросмотр всех скруглённых подразделов без перекрытий! */}
                    {isHovered && (
                      <g>
                        <path
                          d={cell.softPath}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={2.8}
                          strokeLinejoin="round"
                        />
                        <g clipPath={`url(#voronoiCellClip_${cell.rank})`}>
                        {cell.subCells.map((sc) => {
                          const isSubHot = hoveredSubId === sc.id;
                          return (
                            <g
                              key={sc.id}
                              onMouseEnter={() => setHoveredSubId(sc.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDrillCategory(cell.category);
                                handleSubCellClick(cell.category, sc);
                              }}
                            >
                              <path
                                d={sc.softPath}
                                fill={shades[sc.shadeStep % shades.length]}
                                stroke={isSubHot ? stroke : 'none'}
                                strokeWidth={isSubHot ? 2.4 : 0}
                                style={{
                                  opacity: hoveredSubId && !isSubHot ? 0.56 : 1,
                                  transition: 'opacity 140ms ease',
                                }}
                              />
                              <text
                                x={sc.labelX}
                                y={sc.labelY}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={textColor}
                                fontSize={sc.labelFont}
                                fontWeight={isSubHot ? 800 : 650}
                                letterSpacing="-0.015em"
                                fontFamily="Inter, system-ui, sans-serif"
                                opacity={hoveredSubId && !isSubHot ? 0.65 : 1}
                                style={{ pointerEvents: 'none' }}
                              >
                                {sc.label}
                              </text>
                            </g>
                          );
                        })}
                        </g>
                        {/* Внешний контур поверх внутренних ячеек */}
                        <path
                          d={cell.softPath}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={2.8}
                          strokeLinejoin="round"
                          style={{ pointerEvents: 'none' }}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Компактная нижняя строка деталей — появляется при наведении или в режиме погружения */}
      {inspector && (
        <div
          style={{
            padding: '8px 16px',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: inspector.color,
                flexShrink: 0,
              }}
            />
            <strong style={{ fontSize: 13 }}>{inspector.title}</strong>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {inspector.meta}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {inspector.keywords.map((kw) => {
              const active = selectedKeyword?.toLowerCase() === kw.toLowerCase();
              return (
                <button
                  key={kw}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999 }}
                  onClick={() => onSelectKeyword(active ? null : kw, inspector.category)}
                >
                  #{kw}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
