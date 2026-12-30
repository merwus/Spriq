import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  LayoutGrid,
  Loader2,
  RefreshCw,
  RotateCcw,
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
  onSelectKeyword: (keyword: string | null, category?: string) => void;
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

const PART_COUNT_FILTERS: Array<CloudPartCount | 'ALL'> = ['ALL', 2, 3, 4, 5, 6, 7, 8];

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
  if (!iso) return '7 дн.';
  try {
    return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  } catch {
    return '7 дн.';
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
        onToast?.(data.detail ?? 'Не удалось перестроить карту.');
        return;
      }
      setSnapshot(data);
      setPatternOverrides({});
      onToast?.(`Карта обновлена (v${data.version}).`);
    } catch {
      onToast?.('Не удалось связаться с сервером.');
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

  const layout = useMemo(
    () => buildCloudMapLayout(demandByCat, hasOverrides ? patternOverrides : undefined),
    [demandByCat, hasOverrides, patternOverrides],
  );

  const cloudNodes = layout.clouds;
  const { x: vbX, y: vbY, width: vbW, height: vbH } = layout.viewBox;

  // Подсвеченные облака и конкретная активная доля (при наведении или фильтре)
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
    const focusedPuffIdx = activeSelectedPuffByCat.get(focusCat);

    if (focusedPuffIdx !== undefined) {
      const asgn = node.assignments.find((a) => a.puffIndex === focusedPuffIdx);
      if (asgn) {
        return {
          category: node.category,
          title: `${node.shortLabel} › ${asgn.fullLabel}`,
          demand: asgn.demand,
          color: style.accent,
          keywords: (asgn.subObj?.keywords ?? dom.keywords).slice(0, 5),
        };
      }
    }

    return {
      category: node.category,
      title: dom.category,
      demand: node.demand,
      color: style.accent,
      keywords: dom.keywords.slice(0, 5),
    };
  }, [hovered, selectedCategory, cloudNodes, activeSelectedPuffByCat]);

  const activeTargetStyle = DOMAIN_STYLES[activeTargetDomain] ?? DOMAIN_STYLES.Программирование;
  const activeTargetNode = cloudNodes.find((c) => c.category === activeTargetDomain);

  return (
    <div
      className="card"
      style={{
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}
    >
      {/* Минималистичная шапка в одну строку */}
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
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
              title="Перестроить карту по текущему спросу"
            >
              {rebuilding ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              Перестроить
            </button>
          )}

          {(hasActiveFilter || hasOverrides) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (hasActiveFilter) onResetFilters();
                if (hasOverrides) setPatternOverrides({});
              }}
            >
              <RotateCcw size={13} /> Сброс
            </button>
          )}
        </div>
      </div>

      {/* Галерея 14 форм облаков (2–8 долей) */}
      {showGallery && (
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border)',
            background: isDark ? 'rgba(15, 23, 42, 0.5)' : 'rgba(241, 245, 249, 0.65)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {PART_COUNT_FILTERS.map((cnt) => (
                <button
                  key={String(cnt)}
                  type="button"
                  className={`btn btn-sm ${galleryFilter === cnt ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999 }}
                  onClick={() => setGalleryFilter(cnt)}
                >
                  {cnt === 'ALL' ? 'Все' : `${cnt}`}
                </button>
              ))}
            </div>

            <select
              value={activeTargetDomain}
              onChange={(e) => {
                const cat = e.target.value;
                setTargetDomain(cat);
                if (selectedCategory !== 'Все') onSelectCategory(cat);
              }}
              style={{
                fontSize: 12,
                padding: '3px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
              }}
            >
              {cloudNodes.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.category}
                </option>
              ))}
            </select>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 8,
              maxHeight: 240,
              overflowY: 'auto',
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
                    padding: '6px 8px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: isApplied
                      ? `2px solid ${activeTargetStyle.accent}`
                      : '1px solid var(--border)',
                    background: 'var(--surface)',
                  }}
                >
                  <svg viewBox="0 0 200 116" width="100%" style={{ display: 'block', height: 52 }}>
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
                        {pat.parts.map((p, idx) =>
                          idx === Math.floor(pat.parts.length / 2) ? (
                            <ellipse
                              key={p.id}
                              cx={p.cx}
                              cy={p.cy}
                              rx={p.rx}
                              ry={p.ry}
                              fill={hi}
                              stroke={stroke}
                              strokeWidth={1.8}
                            />
                          ) : null,
                        )}
                      </g>
                    )}
                  </svg>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {pat.name}
                    </span>
                    <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                      {pat.partCount}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Широкая горизонтальная панорама облаков */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 90% 80% at 50% 50%, rgba(20,184,166,0.06) 0%, #0b1017 90%)'
            : 'linear-gradient(180deg, #fafcfe 0%, #f1f5f9 100%)',
        }}
      >
        <svg
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          width="100%"
          role="img"
          aria-label="Карта востребованных направлений"
          onMouseLeave={() => setHovered(null)}
          style={{ display: 'block', userSelect: 'none' }}
        >
          <defs>
            {cloudNodes.map((node) => (
              <clipPath
                key={`clip_${node.category}`}
                id={`puffPackClip_${safeId(node.category)}_${node.pattern.id}`}
              >
                {node.puffs.map((p) => (
                  <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
                ))}
              </clipPath>
            ))}

            {/* Маски видимой области: вырезают все впереди стоящие облака,
                чтобы перекрытые части никогда не просвечивали и не смазывали подсветку */}
            {cloudNodes.map((node) => {
              const higher = cloudNodes.filter((o) => o.zOrder > node.zOrder);
              if (higher.length === 0) return null;
              const invScale = 1 / node.scale;
              const ntx = node.worldCx - 100 * node.scale;
              const nty = node.worldCy - 60 * node.scale;
              return (
                <mask
                  key={`mask_${node.category}`}
                  id={`visMask_${safeId(node.category)}_${node.pattern.id}`}
                  maskUnits="userSpaceOnUse"
                  x="-20"
                  y="-20"
                  width="240"
                  height="156"
                >
                  <rect x="-20" y="-20" width="240" height="156" fill="#ffffff" />
                  {higher.map((h) => {
                    const htx = h.worldCx - 100 * h.scale;
                    const hty = h.worldCy - 60 * h.scale;
                    const hContour = 3.4 / Math.pow(h.scale, 0.52);
                    return (
                      <g
                        key={h.category}
                        transform={`translate(${((htx - ntx) * invScale).toFixed(2)} ${((hty - nty) * invScale).toFixed(2)}) scale(${(h.scale * invScale).toFixed(4)})`}
                      >
                        {h.puffs.map((hp) => (
                          <ellipse
                            key={hp.id}
                            cx={hp.cx}
                            cy={hp.cy}
                            rx={hp.rx + hContour}
                            ry={hp.ry + hContour}
                            fill="#000000"
                          />
                        ))}
                      </g>
                    );
                  })}
                </mask>
              );
            })}
          </defs>

          {/* Базовый слой всех облаков в строгом порядке глубины (лидер спроса впереди) */}
          {orderedNodes.map((node) => {
            const style = DOMAIN_STYLES[node.category] ?? DOMAIN_STYLES.Программирование;
            const isCatBright = !anyDimActive || brightCats.has(node.category);
            const focusedPuffIndex = activeSelectedPuffByCat.get(node.category);
            const isCloudRevealed = focusedPuffIndex !== undefined;
            const hasHigher = cloudNodes.some((o) => o.zOrder > node.zOrder);
            const maskUrl =
              hasHigher && isCloudRevealed
                ? `url(#visMask_${safeId(node.category)}_${node.pattern.id})`
                : undefined;

            const fill = isDark ? style.fillDark : style.fillLight;
            const highlight = isDark ? style.highlightDark : style.highlightLight;
            const stroke = isDark ? style.strokeDark : style.strokeLight;
            const shadow = isDark ? style.shadowDark : style.shadowLight;
            const textColor = isDark ? style.textDark : style.textLight;

            const clipId = `puffPackClip_${safeId(node.category)}_${node.pattern.id}`;
            const tx = node.worldCx - 100 * node.scale;
            const ty = node.worldCy - 60 * node.scale;
            const contourExpand = Number((3.2 / Math.pow(node.scale, 0.52)).toFixed(2));
            const titleFont = Number(
              Math.min(
                14,
                Math.max(6.8, (node.titleMaxW / Math.max(4, node.shortLabel.length)) * 1.38),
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
                  opacity: isCatBright ? 1 : 0.16,
                  filter: isCatBright ? 'none' : 'grayscale(0.75)',
                  transition: 'opacity 180ms ease, filter 180ms ease',
                }}
              >
                <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${node.scale})`}>
                  {/* Тень */}
                  <g transform="translate(3 6)" style={{ pointerEvents: 'none' }}>
                    {node.puffs.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={shadow} />
                    ))}
                  </g>

                  {/* Гладкий внешний контур объединения */}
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

                  {/* Чистая заливка облака */}
                  <g style={{ pointerEvents: 'none' }}>
                    {node.puffs.map((p) => (
                      <ellipse key={p.id} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} />
                    ))}
                  </g>

                  {/* Подсветка округлого раздела при наведении / выборе (БЕЗ пунктирной обводки!) */}
                  {isCloudRevealed && focusedPuff && focusedAsgn && (
                    <g
                      clipPath={`url(#${clipId})`}
                      mask={maskUrl}
                      style={{ pointerEvents: 'none' }}
                    >
                      <rect
                        x="0"
                        y="0"
                        width="200"
                        height="116"
                        fill={isDark ? 'rgba(2, 6, 23, 0.56)' : 'rgba(15, 23, 42, 0.24)'}
                      />

                      {/* Мягкие подписи соседних видимых долей без пунктира */}
                      {node.assignments.map((asgn) => {
                        if (asgn.puffIndex === focusedPuffIndex) return null;
                        const p = node.puffs.find((x) => x.puffIndex === asgn.puffIndex);
                        if (!p || p.occluded) return null;
                        const sibFont = Number(
                          Math.min(6.8, Math.max(4.4, ((p.rx * 1.32) / Math.max(3, asgn.label.length)) * 1.3)).toFixed(2),
                        );
                        return (
                          <text
                            key={p.id}
                            x={p.labelX}
                            y={p.labelY + sibFont * 0.34}
                            textAnchor="middle"
                            fill={textColor}
                            fontSize={sibFont}
                            fontWeight={600}
                            fontFamily="Inter, system-ui, sans-serif"
                            opacity={0.55}
                          >
                            {asgn.label}
                          </text>
                        );
                      })}

                      {/* Яркая подсвеченная округлая доля с единым чётким контуром */}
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
                            10.2,
                            Math.max(5.5, ((focusedPuff.rx * 1.48) / Math.max(3, focusedAsgn.label.length)) * 1.36),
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

                  {/* По умолчанию — только название направления */}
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

                  {/* Кликабельные зоны только для неперекрытых видимых долей */}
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
                              selectedKeyword?.toLowerCase() === asgn.keyword.toLowerCase() &&
                              selectedCategory === node.category;
                            onSelectKeyword(already ? null : asgn.keyword, node.category);
                          }
                        }}
                      >
                        <title>
                          {`${node.shortLabel} › ${asgn.fullLabel}`}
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

      {/* Компактная нижняя строка — появляется только при наведении или выборе */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
              {inspector.demand.toLocaleString('ru-RU')} уч.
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
