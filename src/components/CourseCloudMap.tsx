import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  LayoutGrid,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import { CLOUD_PATTERNS, type CloudPartCount } from '../data/cloudPatterns';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';
import { getAuthHeaders } from '../services/authApi';
import { buildCloudMapLayout } from '../services/cloudLayoutEngine';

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
  onSelectKeyword: (keyword: string | null) => void;
  onResetFilters: () => void;
}

interface DomainStyle {
  fillLight: string;
  fillDark: string;
  highlightLight: string;
  highlightDark: string;
  strokeLight: string;
  strokeDark: string;
  shadowLight: string;
  shadowDark: string;
  textLight: string;
  textDark: string;
  accent: string;
}

const DOMAIN_STYLES: Record<string, DomainStyle> = {
  Программирование: {
    fillLight: '#d8f5a2',
    fillDark: '#365928',
    highlightLight: '#b9f054',
    highlightDark: '#4f8533',
    strokeLight: '#172318',
    strokeDark: '#d9f99d',
    shadowLight: 'rgba(20, 45, 22, 0.18)',
    shadowDark: 'rgba(0, 0, 0, 0.54)',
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
    shadowLight: 'rgba(19, 38, 69, 0.16)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(66, 44, 10, 0.16)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(13, 43, 61, 0.16)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(58, 27, 10, 0.16)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(38, 23, 66, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(30, 41, 59, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(59, 18, 36, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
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
    shadowLight: 'rgba(12, 48, 41, 0.15)',
    shadowDark: 'rgba(0, 0, 0, 0.52)',
    textLight: '#0a2923',
    textDark: '#ecfdf5',
    accent: '#0d9488',
  },
};

const PART_COUNT_FILTERS: Array<CloudPartCount | 'ALL'> = ['ALL', 2, 3, 4, 5, 6, 7, 8];
const TRIGGER_LABELS: Record<CloudMapSnapshot['triggerSource'], string> = {
  initial: 'первичная сборка',
  weekly_auto: 'автообновление (7 дн.)',
  admin_manual: 'обновлено администратором',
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

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'раз в 7 дн.';
  try {
    const dt = new Date(iso);
    return dt.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  } catch {
    return 'раз в 7 дн.';
  }
}

function safeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9]+/g, '_');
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
}: CourseCloudMapProps) {
  const isDark = useIsDarkTheme();
  const isAdmin = userRole === 'admin';

  const [snapshot, setSnapshot] = useState<CloudMapSnapshot | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [patternOverrides, setPatternOverrides] = useState<Record<string, string>>({});
  const [showGallery, setShowGallery] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<CloudPartCount | 'ALL'>('ALL');
  const [targetDomain, setTargetDomain] = useState<string>('Программирование');
  const [hoveredThumbId, setHoveredThumbId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{ category: string; puffIndex: number } | null>(null);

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
        onToast?.(data.detail ?? 'Не удалось перестроить карту облаков.');
        return;
      }
      setSnapshot(data);
      setPatternOverrides({});
      onToast?.(`Карта облаков перестроена (v${data.version}). Следующее автообновление — через 7 дней.`);
    } catch {
      onToast?.('Не удалось связаться с backend для пересборки карты.');
    } finally {
      setRebuilding(false);
    }
  }, [isAdmin, rebuilding, onToast]);

  const activeTargetDomain =
    selectedCategory !== 'Все' && DOMAIN_STYLES[selectedCategory]
      ? selectedCategory
      : targetDomain;

  const hasOverrides = Object.keys(patternOverrides).length > 0;
  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'Все' ||
      selectedSubId ||
      selectedKeyword ||
      selectedLevel !== 'ALL' ||
      selectedStepType !== 'ALL',
  );

  // Используем стабильный недельный снимок с сервера (при отсутствии сети — локальный расчёт)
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

  // Чёткий детерминированный алгоритм плотной упаковки (ноль пустого пространства + детекция перекрытий)
  const layout = useMemo(
    () => buildCloudMapLayout(demandByCat, hasOverrides ? patternOverrides : undefined),
    [demandByCat, hasOverrides, patternOverrides],
  );

  const totalDemand = layout.totalDemand;
  const cloudNodes = layout.clouds;

  // Какие облака и неперекрытые доли сейчас подсвечены
  const { brightCats, activeSelectedPuffByCat } = useMemo(() => {
    const cats = new Set<string>();
    const selPuff = new Map<string, number>();

    if (hovered) {
      cats.add(hovered.category);
      selPuff.set(hovered.category, hovered.puffIndex);
      return { brightCats: cats, activeSelectedPuffByCat: selPuff };
    }

    if (!hasActiveFilter) {
      for (const c of cloudNodes) cats.add(c.category);
      return { brightCats: cats, activeSelectedPuffByCat: selPuff };
    }

    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const node of cloudNodes) {
      const dom = CLOUD_DOMAINS.find((d) => d.category === node.category);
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

  // Строгий zOrder: при покое — крупные востребованные облака впереди, перекрывая задние края соседей.
  // При наведении на конкретное облако оно временно всплывает поверх, только если не перекрывает саму долю.
  const orderedNodes = useMemo(
    () => [...cloudNodes].sort((a, b) => a.zOrder - b.zOrder),
    [cloudNodes],
  );

  const filteredGalleryPatterns = useMemo(
    () =>
      galleryFilter === 'ALL'
        ? CLOUD_PATTERNS
        : CLOUD_PATTERNS.filter((p) => p.partCount === galleryFilter),
    [galleryFilter],
  );

  const inspector = useMemo(() => {
    const focusCat = hovered?.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    if (!focusCat) return null;
    const node = cloudNodes.find((n) => n.category === focusCat);
    const dom = CLOUD_DOMAINS.find((d) => d.category === focusCat);
    if (!node || !dom) return null;

    const style = DOMAIN_STYLES[node.category] ?? DOMAIN_STYLES.Программирование;
    const courseCount = courses.filter((c) => c.category === dom.category).length;
    const focusedPuffIdx = activeSelectedPuffByCat.get(focusCat);

    if (focusedPuffIdx !== undefined) {
      const asgn = node.assignments.find((a) => a.puffIndex === focusedPuffIdx);
      if (asgn) {
        return {
          title: `${node.shortLabel} › ${asgn.fullLabel}`,
          meta: `Ранг #${node.rank + 1} · ${node.pattern.name} (видимых: ${node.visibleCount}${node.occludedCount > 0 ? `, перекрыто: ${node.occludedCount}` : ''})`,
          demand: asgn.demand,
          share: totalDemand > 0 ? Math.round((asgn.demand / totalDemand) * 100) : 0,
          color: style.accent,
          keywords: asgn.subObj?.keywords ?? dom.keywords.slice(0, 7),
          courseCount,
        };
      }
    }

    return {
      title: dom.category,
      meta: `Ранг #${node.rank + 1} · ${node.pattern.name} (видимых: ${node.visibleCount}${node.occludedCount > 0 ? `, перекрыто: ${node.occludedCount}` : ''})`,
      demand: node.demand,
      share: totalDemand > 0 ? Math.round((node.demand / totalDemand) * 100) : 0,
      color: style.accent,
      keywords: dom.keywords.slice(0, 7),
      courseCount,
    };
  }, [hovered, selectedCategory, cloudNodes, activeSelectedPuffByCat, courses, totalDemand]);

  const activeTargetStyle = DOMAIN_STYLES[activeTargetDomain] ?? DOMAIN_STYLES.Программирование;
  const activeTargetNode = cloudNodes.find((c) => c.category === activeTargetDomain);
  const { x: vbX, y: vbY, width: vbW, height: vbH } = layout.viewBox;

  const scheduleTooltip = snapshot
    ? `Версия v${snapshot.version} · ${TRIGGER_LABELS[snapshot.triggerSource]}${snapshot.triggeredBy ? ` (${snapshot.triggeredBy})` : ''} · собрано: ${formatShortDate(snapshot.builtAt)}`
    : 'Автоматическое обновление выполняется раз в 7 дней на сервере Spriq';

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
            <span
              className="badge"
              title={scheduleTooltip}
              style={{ fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <CalendarClock size={11} />
              {snapshot
                ? `v${snapshot.version} · раз в неделю · след. ${formatShortDate(snapshot.nextRebuildAt)}`
                : 'Автообновление: раз в неделю'}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Плотная упаковка по рангу спроса без зазоров. Перекрытые округлые доли автоматически пустые и некликабельные.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${showGallery ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowGallery((v) => !v)}
          >
            <LayoutGrid size={13} /> Формы ({CLOUD_PATTERNS.length})
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleAdminRebuild()}
              disabled={rebuilding}
              title="Принудительно пересчитать карту облаков по актуальному спросу (доступно только администратору)"
            >
              {rebuilding ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              Перестроить карту
            </button>
          )}

          <span className="badge mono" style={{ fontSize: 11 }}>
            Программ: {matchingCourses.length}
          </span>

          {(hasActiveFilter || hasOverrides) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (hasActiveFilter) onResetFilters();
                if (hasOverrides) setPatternOverrides({});
              }}
            >
              <RotateCcw size={13} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {/* Галерея 14 пышных форм облаков (2–8 долей) */}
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
                {cloudNodes.map((c) => (
                  <option key={c.category} value={c.category}>
                    #{c.rank + 1} {c.category}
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
              const isApplied = activeTargetNode?.pattern.id === pat.id;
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
                  onClick={() =>
                    setPatternOverrides((prev) => ({ ...prev, [activeTargetDomain]: pat.id }))
                  }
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
                    <g transform="translate(3.5 6)">
                      {pat.parts.map((p) => (
                        <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={shadow} />
                      ))}
                    </g>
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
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

      {/* Плотный непрерывный массив соприкасающихся облаков (строгий zOrder: лидер спроса впереди!) */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 84% 78% at 50% 50%, rgba(20,184,166,0.08) 0%, #0b1017 88%)'
            : 'radial-gradient(ellipse 86% 78% at 50% 44%, #ffffff 0%, #eef3f8 100%)',
        }}
      >
        <svg
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          width="100%"
          role="img"
          aria-label="Плотная карта соприкасающихся облаков востребованных направлений"
          style={{ display: 'block', maxHeight: 540, userSelect: 'none' }}
        >
          <defs>
            {cloudNodes.map((node) => (
              <clipPath
                key={node.category}
                id={`puffPackClip_${safeId(node.category)}_${node.pattern.id}`}
              >
                {node.puffs.map((p) => (
                  <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
                ))}
              </clipPath>
            ))}
          </defs>

          {orderedNodes.map((node) => {
            const style = DOMAIN_STYLES[node.category] ?? DOMAIN_STYLES.Программирование;
            const isCatBright = !anyDimActive || brightCats.has(node.category);
            const focusedPuffIndex = activeSelectedPuffByCat.get(node.category);
            const isCloudRevealed = focusedPuffIndex !== undefined;

            const fill = isDark ? style.fillDark : style.fillLight;
            const highlight = isDark ? style.highlightDark : style.highlightLight;
            const stroke = isDark ? style.strokeDark : style.strokeLight;
            const shadow = isDark ? style.shadowDark : style.shadowLight;
            const textColor = isDark ? style.textDark : style.textLight;

            const clipId = `puffPackClip_${safeId(node.category)}_${node.pattern.id}`;
            const tx = node.worldCx - 100 * node.scale;
            const ty = node.worldCy - 60 * node.scale;
            const contourExpand = Number((3.4 / Math.pow(node.scale, 0.52)).toFixed(2));
            const titleFont = Number(
              Math.min(
                14.5,
                Math.max(8.2, (node.titleMaxW / Math.max(4, node.shortLabel.length)) * 1.44),
              ).toFixed(2),
            );

            const focusedPuff =
              focusedPuffIndex !== undefined
                ? node.puffs.find((p) => p.puffIndex === focusedPuffIndex && !p.occluded) ?? null
                : null;
            const focusedAsgn =
              focusedPuffIndex !== undefined
                ? node.assignments.find((a) => a.puffIndex === focusedPuffIndex) ?? null
                : null;

            return (
              <g
                key={node.category}
                style={{
                  opacity: isCatBright ? 1 : 0.18,
                  filter: isCatBright ? 'none' : 'grayscale(0.72)',
                  transition: 'opacity 200ms ease, filter 200ms ease',
                }}
                onMouseLeave={() => {
                  setHovered((cur) => (cur?.category === node.category ? null : cur));
                }}
              >
                <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${node.scale})`}>
                  {/* 1. Объёмная смещённая тень (ложится естественно на задние облака!) */}
                  <g transform="translate(3.5 6.5)" style={{ pointerEvents: 'none' }}>
                    {node.puffs.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={shadow} />
                    ))}
                  </g>

                  {/* 2. Единый гладкий внешний контур объединения всех долей */}
                  <g style={{ pointerEvents: 'none' }}>
                    {node.puffs.map((p) => (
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

                  {/* 3. Чистая бесшовная заливка облака */}
                  <g style={{ pointerEvents: 'none' }}>
                    {node.puffs.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} />
                    ))}
                  </g>

                  {/* 4. При наведении на НЕперекрытую округлую долю: она светится в овальной рамке, остальное затеняется */}
                  {isCloudRevealed && focusedPuff && focusedAsgn && (
                    <g clipPath={`url(#${clipId})`} style={{ pointerEvents: 'none' }}>
                      <rect
                        x="0"
                        y="0"
                        width="200"
                        height="116"
                        fill={isDark ? 'rgba(2, 6, 23, 0.56)' : 'rgba(15, 23, 42, 0.24)'}
                      />

                      {/* Ориентиры только для ВИДИМЫХ неперекрытых соседних долей (перекрытые остаются пустыми!) */}
                      {node.assignments.map((asgn) => {
                        if (asgn.puffIndex === focusedPuffIndex) return null;
                        const p = node.puffs.find((x) => x.puffIndex === asgn.puffIndex);
                        if (!p || p.occluded) return null;
                        const sibFont = Number(
                          Math.min(7.0, Math.max(4.4, ((p.rx * 1.32) / Math.max(3, asgn.label.length)) * 1.3)).toFixed(2),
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
                              strokeWidth={1.05}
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
                              opacity={0.58}
                            >
                              {asgn.label}
                            </text>
                          </g>
                        );
                      })}

                      {/* Подсвеченная округлая доля с плавным внутренним контуром */}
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
                            10.4,
                            Math.max(5.6, ((focusedPuff.rx * 1.52) / Math.max(3, focusedAsgn.label.length)) * 1.38),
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

                  {/* По умолчанию видно ТОЛЬКО название направления (центрировано по открытой области!) */}
                  {!isCloudRevealed && (
                    <text
                      x={node.titleX}
                      y={node.titleY}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize={titleFont}
                      fontWeight={800}
                      letterSpacing="-0.02em"
                      fontFamily="Inter, system-ui, sans-serif"
                      style={{ pointerEvents: 'none' }}
                    >
                      {node.shortLabel}
                    </text>
                  )}

                  {/* Кликабельные зоны СТРОГО только для неперекрытых округлых долей!
                      Перекрытые доли не имеют ни текста, ни обработчика — они пустые и некликабельные. */}
                  {node.assignments.map((asgn) => {
                    const p = node.puffs.find((x) => x.puffIndex === asgn.puffIndex);
                    if (!p || p.occluded) return null;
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
                          setHovered({ category: node.category, puffIndex: asgn.puffIndex });
                        }}
                        onClick={() => {
                          setTargetDomain(node.category);
                          if (asgn.kind === 'sub' && asgn.subObj) {
                            onSelectSubDomain(
                              node.category,
                              selectedSubId === asgn.subObj.id ? null : asgn.subObj,
                            );
                          } else if (asgn.kind === 'kw' && asgn.keyword) {
                            const already =
                              selectedKeyword?.toLowerCase() === asgn.keyword.toLowerCase();
                            if (!already && selectedCategory !== node.category) {
                              onSelectCategory(node.category);
                            }
                            onSelectKeyword(already ? null : asgn.keyword);
                          }
                        }}
                      >
                        <title>
                          {`${node.shortLabel} › ${asgn.fullLabel} — ${asgn.demand.toLocaleString('ru-RU')} уч.`}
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
                {inspector.meta}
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
            Компоновка строится автоматически по золотой спирали от самого востребованного направления (в центре и впереди).
            {isAdmin
              ? ' Как администратор, вы можете перестроить карту кнопкой «Перестроить карту».'
              : ' Обновление выполняется автоматически раз в 7 дней.'}
          </div>
        )}
      </div>
    </div>
  );
}
