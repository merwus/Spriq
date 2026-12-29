import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Sparkles, TrendingUp } from 'lucide-react';
import type { CustomCourse, CustomStepType } from '../data/customCoursesCatalog';
import {
  CLOUD_DOMAINS,
  type CloudDomainNode,
  type CloudSubDomain,
} from '../data/programKeywords';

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
  const [hovered, setHovered] = useState<
    | { kind: 'domain'; node: CloudDomainNode }
    | { kind: 'sub'; node: CloudDomainNode; sub: CloudSubDomain }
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

  // Реальный + базовый спрос за последние 3 месяца (90 дней)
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

  // Какие категории и под-облака соответствуют текущим фильтрам (остальные затемняются)
  const { matchingCategories, matchingSubIds } = useMemo(() => {
    const cats = new Set<string>();
    const subs = new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';

    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const matchingCourseText = matchingCourses
      .map((c) => `${c.title} ${c.description} ${(c.keywords ?? []).join(' ')}`.toLowerCase())
      .join(' | ');

    for (const dom of CLOUD_DOMAINS) {
      if (!hasActiveFilter) {
        cats.add(dom.category);
        for (const sub of dom.subdomains) subs.add(sub.id);
        continue;
      }

      const catOk = selectedCategory === 'Все' || selectedCategory === dom.category;
      const queryHitsDomain =
        !q ||
        dom.category.toLowerCase().includes(q) ||
        dom.keywords.some((k) => k.toLowerCase().includes(q));
      const kwHitsDomain =
        !kwFilter ||
        dom.keywords.some((k) => k.toLowerCase().includes(kwFilter));
      const hasMatchingCourse = matchingCourseCats.has(dom.category);
      const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

      const domMatches = levelOrTypeActive
        ? catOk && hasMatchingCourse
        : catOk && (hasMatchingCourse || (selectedSubId === null && queryHitsDomain && kwHitsDomain));

      if (domMatches) cats.add(dom.category);

      for (const sub of dom.subdomains) {
        if (!catOk) continue;
        if (selectedSubId) {
          if (sub.id === selectedSubId) subs.add(sub.id);
          continue;
        }
        const subHitsQuery =
          !q ||
          sub.label.toLowerCase().includes(q) ||
          sub.keywords.some((k) => k.toLowerCase().includes(q));
        const subHitsKw =
          !kwFilter ||
          sub.keywords.some((k) => k.toLowerCase().includes(kwFilter));
        const subHitsCourse =
          hasMatchingCourse &&
          sub.keywords.some((k) => matchingCourseText.includes(k.toLowerCase()));

        if (levelOrTypeActive) {
          if (subHitsCourse || (hasMatchingCourse && !q && !kwFilter)) subs.add(sub.id);
        } else if (subHitsQuery && subHitsKw && (q || kwFilter ? true : domMatches)) {
          subs.add(sub.id);
        } else if (subHitsCourse) {
          subs.add(sub.id);
        }
      }
    }

    return { matchingCategories: cats, matchingSubIds: subs };
  }, [
    hasActiveFilter,
    matchingCourses,
    searchQuery,
    selectedCategory,
    selectedSubId,
    selectedKeyword,
    selectedLevel,
    selectedStepType,
  ]);

  const activeInfo = useMemo(() => {
    if (hovered?.kind === 'sub') {
      return {
        title: `${hovered.node.shortLabel} → ${hovered.sub.label}`,
        demand: hovered.sub.demand3m,
        keywords: hovered.sub.keywords,
        courseCount: courses.filter((c) => c.category === hovered.node.category).length,
      };
    }
    if (hovered?.kind === 'domain') {
      const demand = demandByCat[hovered.node.category] ?? hovered.node.demand3m;
      return {
        title: hovered.node.category,
        demand,
        keywords: hovered.node.keywords.slice(0, 7),
        courseCount: courses.filter((c) => c.category === hovered.node.category).length,
      };
    }
    return null;
  }, [hovered, courses, demandByCat]);

  return (
    <div
      className="card"
      style={{
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      {/* Заголовок карты */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <strong style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <TrendingUp size={16} color="var(--accent)" />
            Карта востребованных направлений (за 3 месяца)
          </strong>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Размер облаков отражает интерес пользователей Spriq. Нажмите на большое или вложенное
            облако для фильтрации — неподходящие разделы затемнятся.
          </div>
        </div>
        {hasActiveFilter && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
            <RotateCcw size={13} /> Сбросить фильтры
          </button>
        )}
      </div>

      {/* Интерактивный SVG-атлас эллипсов-облаков */}
      <div
        style={{
          position: 'relative',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)',
          background: isDark
            ? 'radial-gradient(circle at 50% 50%, rgba(20, 184, 166, 0.08) 0%, rgba(13, 15, 18, 0.5) 75%)'
            : 'radial-gradient(circle at 50% 50%, rgba(15, 118, 110, 0.06) 0%, rgba(246, 246, 244, 0.85) 78%)',
          overflow: 'hidden',
        }}
      >
        <svg
          viewBox="0 0 1120 620"
          width="100%"
          role="img"
          aria-label="Интерактивная карта облаков разделов обучения за последние 3 месяца"
          style={{ display: 'block', maxHeight: 500, userSelect: 'none' }}
        >
          <defs>
            {/* Мягкая тень для вложенных эллипсов, чуть отличающихся по оттенку от родителя */}
            <filter id="spriqCloudSubShadow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow
                dx="0"
                dy="4"
                stdDeviation="5"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.45' : '0.16'}
              />
            </filter>
            <filter id="spriqCloudMainShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow
                dx="0"
                dy="8"
                stdDeviation="10"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.38' : '0.09'}
              />
            </filter>
          </defs>

          {/* Мягкие соединительные линии от центра к остальным направлениям */}
          {CLOUD_DOMAINS.slice(1).map((dom) => {
            const active = !hasActiveFilter || matchingCategories.has(dom.category);
            return (
              <line
                key={`link_${dom.category}`}
                x1={560}
                y1={318}
                x2={dom.cx}
                y2={dom.cy}
                stroke={isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)'}
                strokeWidth={1.5}
                strokeDasharray="4 6"
                style={{
                  opacity: active ? 1 : 0.14,
                  transition: 'opacity 260ms ease',
                }}
              />
            );
          })}

          {/* Большие эллипсы-облака + вложенные под-облака */}
          {CLOUD_DOMAINS.map((dom) => {
            const isSelectedDom = selectedCategory === dom.category && !selectedSubId;
            const isDomMatch = !hasActiveFilter || matchingCategories.has(dom.category);
            const demand = demandByCat[dom.category] ?? dom.demand3m;
            const sharePct = totalDemand > 0 ? Math.round((demand / totalDemand) * 100) : 0;
            const fill = isDark ? dom.fillDark : dom.fillLight;
            const subFill = isDark ? dom.subFillDark : dom.subFillLight;
            const isHoveredDom = hovered?.kind === 'domain' && hovered.node.category === dom.category;
            const isCenter = dom.category === 'Программирование';

            return (
              <g
                key={dom.category}
                style={{
                  opacity: isDomMatch ? 1 : 0.16,
                  filter: isDomMatch ? 'none' : 'grayscale(0.75)',
                  transition: 'opacity 260ms ease, filter 260ms ease',
                }}
              >
                {/* Родительское облако */}
                <g
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered({ kind: 'domain', node: dom })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() =>
                    onSelectCategory(selectedCategory === dom.category ? 'Все' : dom.category)
                  }
                >
                  <ellipse
                    cx={dom.cx}
                    cy={dom.cy}
                    rx={dom.rx}
                    ry={dom.ry}
                    fill={fill}
                    stroke={isSelectedDom || isHoveredDom ? dom.stroke : isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}
                    strokeWidth={isSelectedDom ? 3 : isHoveredDom ? 2 : 1.2}
                    filter="url(#spriqCloudMainShadow)"
                    style={{ transition: 'stroke 200ms ease, stroke-width 200ms ease' }}
                  />
                  {/* Заголовок родительского облака */}
                  <text
                    x={dom.cx}
                    y={isCenter ? dom.cy - dom.ry + 34 : dom.cy - dom.ry + 28}
                    textAnchor="middle"
                    fill={isDark ? '#f3f4f6' : '#111315'}
                    fontSize={isCenter ? 21 : dom.rx >= 120 ? 15 : 13.5}
                    fontWeight={800}
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {dom.shortLabel}
                  </text>
                  <text
                    x={dom.cx}
                    y={isCenter ? dom.cy - dom.ry + 52 : dom.cy - dom.ry + 44}
                    textAnchor="middle"
                    fill={isDark ? '#cbd5e1' : '#475569'}
                    fontSize={isCenter ? 12 : 10.5}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {demand.toLocaleString('ru-RU')} уч. • {sharePct}%
                  </text>
                </g>

                {/* Вложенные облака-подразделы (минимально отличающийся оттенок + тень) */}
                {dom.subdomains.map((sub) => {
                  const subCx = dom.cx + sub.ox * dom.rx;
                  const subCy = dom.cy + sub.oy * dom.ry + (isCenter ? 18 : 14);
                  const subRx = dom.rx * sub.rxScale;
                  const subRy = dom.ry * sub.ryScale;
                  const isSubSelected = selectedSubId === sub.id;
                  const isSubHovered = hovered?.kind === 'sub' && hovered.sub.id === sub.id;
                  const isSubMatch = !hasActiveFilter || matchingSubIds.has(sub.id);

                  return (
                    <g
                      key={sub.id}
                      style={{
                        cursor: 'pointer',
                        opacity: isSubMatch ? 1 : 0.24,
                        transition: 'opacity 240ms ease',
                      }}
                      onMouseEnter={(e) => {
                        e.stopPropagation();
                        setHovered({ kind: 'sub', node: dom, sub });
                      }}
                      onMouseLeave={() => setHovered(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSubDomain(
                          dom.category,
                          isSubSelected ? null : sub,
                        );
                      }}
                    >
                      <ellipse
                        cx={subCx}
                        cy={subCy}
                        rx={subRx}
                        ry={subRy}
                        fill={subFill}
                        stroke={
                          isSubSelected
                            ? dom.stroke
                            : isSubHovered
                              ? dom.stroke
                              : isDark
                                ? 'rgba(255,255,255,0.16)'
                                : 'rgba(15,23,42,0.09)'
                        }
                        strokeWidth={isSubSelected ? 2.4 : isSubHovered ? 1.8 : 0.9}
                        filter="url(#spriqCloudSubShadow)"
                      />
                      <text
                        x={subCx}
                        y={subCy - 2}
                        textAnchor="middle"
                        fill={isDark ? '#f8fafc' : '#0f172a'}
                        fontSize={isCenter ? 13 : 10.5}
                        fontWeight={700}
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {sub.label}
                      </text>
                      <text
                        x={subCx}
                        y={subCy + (isCenter ? 13 : 11)}
                        textAnchor="middle"
                        fill={isDark ? '#94a3b8' : '#475569'}
                        fontSize={isCenter ? 10 : 8.5}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {sub.demand3m.toLocaleString('ru-RU')}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Компактная плашка деталей при наведении */}
        {activeInfo && (
          <div
            className="card"
            style={{
              position: 'absolute',
              left: 12,
              bottom: 12,
              padding: '10px 13px',
              maxWidth: 320,
              boxShadow: 'var(--shadow-md)',
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <strong style={{ fontSize: 13 }}>{activeInfo.title}</strong>
              <span className="badge badge-accent mono" style={{ fontSize: 10 }}>
                {activeInfo.demand.toLocaleString('ru-RU')} / 3 мес.
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Курсов в каталоге: {activeInfo.courseCount}
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {activeInfo.keywords.slice(0, 6).map((kw) => (
                <span key={kw} className="badge" style={{ fontSize: 10, padding: '1px 6px' }}>
                  #{kw}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Если выбрано облако/подраздел — показываем его ключевые слова для уточнения */}
      {selectedCategory !== 'Все' && (() => {
        const node = CLOUD_DOMAINS.find((d) => d.category === selectedCategory);
        if (!node) return null;
        const sub = selectedSubId
          ? node.subdomains.find((s) => s.id === selectedSubId)
          : null;
        const kwList = sub ? sub.keywords : node.keywords;
        return (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={12} color="var(--accent)" /> Ключевые слова:
            </span>
            {kwList.slice(0, 10).map((kw) => {
              const active = selectedKeyword?.toLowerCase() === kw.toLowerCase();
              return (
                <button
                  key={kw}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999 }}
                  onClick={() => onSelectKeyword(active ? null : kw)}
                >
                  #{kw}
                </button>
              );
            })}
          </div>
        );
      })()}
    </div>
  );
}
