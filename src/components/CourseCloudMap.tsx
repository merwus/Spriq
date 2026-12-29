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

  // Подсчёт совпадений — выбранное облако и вложенный эллипс ВСЕГДА остаются яркими!
  const { matchingCategories, matchingSubIds } = useMemo(() => {
    const cats = new Set<string>();
    const subs = new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const kwFilter = selectedKeyword?.trim().toLowerCase() ?? '';
    const matchingCourseCats = new Set(matchingCourses.map((c) => c.category));
    const matchingCourseText = matchingCourses
      .map((c) => `${c.title} ${c.description} ${(c.keywords ?? []).join(' ')}`.toLowerCase())
      .join(' | ');
    const levelOrTypeActive = selectedLevel !== 'ALL' || selectedStepType !== 'ALL';

    for (const dom of CLOUD_DOMAINS) {
      if (!hasActiveFilter) {
        cats.add(dom.category);
        for (const sub of dom.subdomains) subs.add(sub.id);
        continue;
      }

      // Явно выбранный маленький эллипс (sub) ВСЕГДА подсвечивает и себя, и родительское облако!
      const ownsSelectedSub = Boolean(
        selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
      );
      if (ownsSelectedSub && selectedSubId) {
        cats.add(dom.category);
        subs.add(selectedSubId);
        continue;
      }

      // Если пользователь выбрал конкретную категорию или под-облако — другие категории затемняем
      if (selectedCategory !== 'Все' && selectedCategory !== dom.category) {
        continue;
      }
      if (selectedSubId && !ownsSelectedSub) {
        continue;
      }

      const queryHitsDom =
        !q ||
        dom.category.toLowerCase().includes(q) ||
        dom.keywords.some((k) => k.toLowerCase().includes(q));
      const kwHitsDom =
        !kwFilter || dom.keywords.some((k) => k.toLowerCase().includes(kwFilter));
      const hasCourseHere = matchingCourseCats.has(dom.category);

      let domActive = false;
      if (selectedCategory === dom.category) {
        domActive = true;
      } else if (levelOrTypeActive) {
        domActive = hasCourseHere;
      } else if (q || kwFilter) {
        domActive = hasCourseHere || (queryHitsDom && kwHitsDom);
      } else {
        domActive = true;
      }

      if (domActive) cats.add(dom.category);

      for (const sub of dom.subdomains) {
        const subHitsQuery =
          !q ||
          sub.label.toLowerCase().includes(q) ||
          sub.keywords.some((k) => k.toLowerCase().includes(q));
        const subHitsKw =
          !kwFilter || sub.keywords.some((k) => k.toLowerCase().includes(kwFilter));
        const subHitsCourse =
          hasCourseHere &&
          sub.keywords.some((k) => matchingCourseText.includes(k.toLowerCase()));

        if (selectedCategory === dom.category && !q && !kwFilter && !levelOrTypeActive) {
          subs.add(sub.id);
        } else if (subHitsCourse || ((subHitsQuery && subHitsKw) && (q || kwFilter))) {
          subs.add(sub.id);
          // Никогда не затемняем родителя, если внутри него светится совпавший подраздел
          cats.add(dom.category);
        } else if (levelOrTypeActive && hasCourseHere && !q && !kwFilter) {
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

  // Объект для нижней информационной строки (hovered приоритетнее, иначе selected)
  const inspector = useMemo(() => {
    if (hovered?.kind === 'sub') {
      const share = totalDemand > 0 ? Math.round((hovered.sub.demand3m / totalDemand) * 100) : 0;
      return {
        title: `${hovered.node.shortLabel} › ${hovered.sub.label}`,
        demand: hovered.sub.demand3m,
        share,
        stroke: hovered.node.stroke,
        keywords: hovered.sub.keywords,
        courseCount: courses.filter((c) => c.category === hovered.node.category).length,
      };
    }
    if (hovered?.kind === 'domain') {
      const d = demandByCat[hovered.node.category] ?? hovered.node.demand3m;
      return {
        title: hovered.node.category,
        demand: d,
        share: totalDemand > 0 ? Math.round((d / totalDemand) * 100) : 0,
        stroke: hovered.node.stroke,
        keywords: hovered.node.keywords.slice(0, 8),
        courseCount: courses.filter((c) => c.category === hovered.node.category).length,
      };
    }
    if (selectedCategory !== 'Все') {
      const dom = CLOUD_DOMAINS.find((d) => d.category === selectedCategory);
      if (dom) {
        const sub = selectedSubId
          ? dom.subdomains.find((s) => s.id === selectedSubId)
          : null;
        if (sub) {
          return {
            title: `${dom.shortLabel} › ${sub.label}`,
            demand: sub.demand3m,
            share: totalDemand > 0 ? Math.round((sub.demand3m / totalDemand) * 100) : 0,
            stroke: dom.stroke,
            keywords: sub.keywords,
            courseCount: matchingCourses.length,
          };
        }
        const d = demandByCat[dom.category] ?? dom.demand3m;
        return {
          title: dom.category,
          demand: d,
          share: totalDemand > 0 ? Math.round((d / totalDemand) * 100) : 0,
          stroke: dom.stroke,
          keywords: dom.keywords.slice(0, 9),
          courseCount: matchingCourses.length,
        };
      }
    }
    return null;
  }, [hovered, selectedCategory, selectedSubId, courses, matchingCourses, demandByCat, totalDemand]);

  const activeBreadcrumb = useMemo(() => {
    if (selectedCategory === 'Все') return 'Все направления';
    const dom = CLOUD_DOMAINS.find((d) => d.category === selectedCategory);
    const sub = dom && selectedSubId ? dom.subdomains.find((s) => s.id === selectedSubId) : null;
    if (sub) return `${dom!.shortLabel} › ${sub.label}`;
    return selectedCategory;
  }, [selectedCategory, selectedSubId]);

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
      {/* Верхняя дизайнерская панель карты */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '14px 20px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TrendingUp size={16} color="var(--accent)" />
            <strong style={{ fontSize: 15, letterSpacing: '-0.015em' }}>
              Карта востребованных направлений
            </strong>
            <span className="badge badge-accent mono" style={{ fontSize: 10.5 }}>
              {totalDemand.toLocaleString('ru-RU')} уч. / 3 мес.
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Размер облаков показывает реальный интерес пользователей • фокус: <strong style={{ color: 'var(--text-secondary)' }}>{activeBreadcrumb}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge mono" style={{ fontSize: 11 }}>
            Найдено программ: {matchingCourses.length}
          </span>
          {hasActiveFilter && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
              <RotateCcw size={13} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {/* Интерактивный атлас эллипсов-облаков */}
      <div
        style={{
          position: 'relative',
          background: isDark
            ? 'radial-gradient(ellipse 68% 64% at 50% 50%, rgba(20, 184, 166, 0.10) 0%, #0f1318 72%)'
            : 'radial-gradient(ellipse 68% 64% at 50% 50%, rgba(15, 118, 110, 0.065) 0%, #f7f7f4 74%)',
        }}
      >
        <svg
          viewBox="0 0 1200 660"
          width="100%"
          role="img"
          aria-label="Интерактивная карта облаков разделов обучения за последние 3 месяца"
          style={{ display: 'block', maxHeight: 540, userSelect: 'none' }}
        >
          <defs>
            {/* Тонкая фоновая точечная сетка в стиле студийного атласа */}
            <pattern id="atlasDotGrid" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle
                cx="2"
                cy="2"
                r="0.9"
                fill={isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.065)'}
              />
            </pattern>

            {/* Атмосферный ореол под центральным облаком */}
            <radialGradient id="centerAtmosphere" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? '#14b8a6' : '#0f766e'} stopOpacity={isDark ? '0.20' : '0.11'} />
              <stop offset="65%" stopColor={isDark ? '#14b8a6' : '#0f766e'} stopOpacity="0.03" />
              <stop offset="100%" stopColor={isDark ? '#14b8a6' : '#0f766e'} stopOpacity="0" />
            </radialGradient>

            {/* Объёмные мягкие тени */}
            <filter id="atlasMainShadow" x="-18%" y="-18%" width="136%" height="142%">
              <feDropShadow
                dx="0"
                dy="10"
                stdDeviation="13"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.46' : '0.095'}
              />
            </filter>
            <filter id="atlasSubShadow" x="-24%" y="-24%" width="148%" height="156%">
              <feDropShadow
                dx="0"
                dy="5"
                stdDeviation="6.5"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.52' : '0.16'}
              />
            </filter>
            <filter id="atlasSubHoverShadow" x="-28%" y="-28%" width="156%" height="164%">
              <feDropShadow
                dx="0"
                dy="8"
                stdDeviation="9"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.62' : '0.22'}
              />
            </filter>

            {/* Градиентная заливка для каждого родительского облака */}
            {CLOUD_DOMAINS.map((dom) => {
              const gid = `domGrad_${safeId(dom.category)}`;
              return (
                <linearGradient key={gid} id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={isDark ? dom.fillDarkTop : dom.fillLightTop} />
                  <stop offset="100%" stopColor={isDark ? dom.fillDarkBottom : dom.fillLightBottom} />
                </linearGradient>
              );
            })}
          </defs>

          {/* Точечная сетка + концентрические кольца орбит */}
          <rect width="1200" height="660" fill="url(#atlasDotGrid)" />
          <ellipse
            cx="600"
            cy="332"
            rx="340"
            ry="236"
            fill="url(#centerAtmosphere)"
          />
          <ellipse
            cx="600"
            cy="332"
            rx="315"
            ry="222"
            fill="none"
            stroke={isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.055)'}
            strokeWidth="1"
          />
          <ellipse
            cx="600"
            cy="332"
            rx="475"
            ry="288"
            fill="none"
            stroke={isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.04)'}
            strokeWidth="1"
          />

          {/* Облака и вложенные разделы */}
          {CLOUD_DOMAINS.map((dom) => {
            const isSelectedDom = selectedCategory === dom.category && !selectedSubId;
            const isParentOfSelectedSub = Boolean(
              selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
            );
            const isDomMatch = !hasActiveFilter || matchingCategories.has(dom.category);
            const demand = demandByCat[dom.category] ?? dom.demand3m;
            const sharePct = totalDemand > 0 ? Math.round((demand / totalDemand) * 100) : 0;
            const subFill = isDark ? dom.subFillDark : dom.subFillLight;
            const isHoveredDom = hovered?.kind === 'domain' && hovered.node.category === dom.category;
            const isCenter = dom.category === 'Программирование';
            const gradId = `domGrad_${safeId(dom.category)}`;

            // Важно: родительская группа НИКОГДА не затемняется, если выбран её внутренний эллипс!
            const groupDimmed = !isDomMatch && !isParentOfSelectedSub;

            return (
              <g
                key={dom.category}
                style={{
                  opacity: groupDimmed ? 0.17 : 1,
                  filter: groupDimmed ? 'grayscale(0.65)' : 'none',
                  transition: 'opacity 260ms ease, filter 260ms ease',
                }}
              >
                {/* Активный мягкий ореол вокруг выбранного большого облака */}
                {(isSelectedDom || isParentOfSelectedSub) && (
                  <ellipse
                    cx={dom.cx}
                    cy={dom.cy}
                    rx={dom.rx + 7}
                    ry={dom.ry + 7}
                    fill="none"
                    stroke={dom.stroke}
                    strokeOpacity={isDark ? '0.45' : '0.32'}
                    strokeWidth="2.5"
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                {/* Родительский эллипс */}
                <g
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered({ kind: 'domain', node: dom })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() =>
                    onSelectCategory(selectedCategory === dom.category && !selectedSubId ? 'Все' : dom.category)
                  }
                >
                  <ellipse
                    cx={dom.cx}
                    cy={dom.cy}
                    rx={dom.rx}
                    ry={dom.ry}
                    fill={`url(#${gradId})`}
                    stroke={
                      isSelectedDom || isHoveredDom
                        ? dom.stroke
                        : isDark
                          ? 'rgba(255,255,255,0.14)'
                          : 'rgba(255,255,255,0.88)'
                    }
                    strokeWidth={isSelectedDom ? 2.6 : isHoveredDom ? 2 : 1.6}
                    filter="url(#atlasMainShadow)"
                    style={{ transition: 'stroke 180ms ease, stroke-width 180ms ease' }}
                  />

                  {/* Заголовок родительского облака */}
                  <text
                    x={dom.cx}
                    y={dom.labelY}
                    textAnchor="middle"
                    fill={isDark ? '#f3f4f6' : '#0f172a'}
                    fontSize={isCenter ? 22 : dom.rx >= 150 ? 15.5 : 14}
                    fontWeight={800}
                    letterSpacing="-0.02em"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {dom.shortLabel}
                  </text>
                  <text
                    x={dom.cx}
                    y={dom.labelY + (isCenter ? 19 : 16)}
                    textAnchor="middle"
                    fill={isDark ? '#cbd5e1' : '#475569'}
                    fontSize={isCenter ? 11.5 : 10}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {demand.toLocaleString('ru-RU')} уч. · {sharePct}%
                  </text>
                </g>

                {/* Вложенные эллипсы-подразделы (минимально отличающийся оттенок + мягкая тень) */}
                {dom.subdomains.map((sub) => {
                  const isSubSelected = selectedSubId === sub.id;
                  const isSubHovered = hovered?.kind === 'sub' && hovered.sub.id === sub.id;
                  // Если выбран конкретный маленький эллипс — подсвечен ТОЛЬКО он, остальные внутри родителя приглушены
                  const isSubBright = selectedSubId
                    ? isSubSelected
                    : !hasActiveFilter || matchingSubIds.has(sub.id);

                  return (
                    <g
                      key={sub.id}
                      style={{
                        cursor: 'pointer',
                        opacity: isSubBright ? 1 : 0.34,
                        transition: 'opacity 220ms ease, transform 200ms ease',
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: isSubSelected || isSubHovered ? 'scale(1.04)' : 'scale(1)',
                      }}
                      onMouseEnter={(e) => {
                        e.stopPropagation();
                        setHovered({ kind: 'sub', node: dom, sub });
                      }}
                      onMouseLeave={() => setHovered(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSubDomain(dom.category, isSubSelected ? null : sub);
                      }}
                    >
                      <ellipse
                        cx={sub.cx}
                        cy={sub.cy}
                        rx={sub.rx}
                        ry={sub.ry}
                        fill={subFill}
                        stroke={
                          isSubSelected
                            ? dom.stroke
                            : isSubHovered
                              ? dom.stroke
                              : isDark
                                ? 'rgba(255,255,255,0.16)'
                                : 'rgba(255,255,255,0.85)'
                        }
                        strokeWidth={isSubSelected ? 2.4 : isSubHovered ? 1.8 : 1.15}
                        filter={
                          isSubSelected || isSubHovered
                            ? 'url(#atlasSubHoverShadow)'
                            : 'url(#atlasSubShadow)'
                        }
                      />
                      <text
                        x={sub.cx}
                        y={sub.cy - (sub.ry >= 30 ? 3 : 2)}
                        textAnchor="middle"
                        fill={isDark ? '#f8fafc' : '#0f172a'}
                        fontSize={isCenter ? 13 : sub.rx >= 66 ? 11 : 10.2}
                        fontWeight={700}
                        letterSpacing="-0.01em"
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {sub.label}
                      </text>
                      <text
                        x={sub.cx}
                        y={sub.cy + (sub.ry >= 30 ? 13 : 11)}
                        textAnchor="middle"
                        fill={isDark ? '#cbd5e1' : '#475569'}
                        fontSize={isCenter ? 10 : 8.8}
                        fontWeight={600}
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
      </div>

      {/* Нижняя студийная панель деталей (никогда не перекрывает облака!) */}
      <div
        style={{
          minHeight: 54,
          padding: '10px 20px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface-hover)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        {inspector ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: inspector.stroke,
                  flexShrink: 0,
                }}
              />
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
            Наведите на любое облако для подробностей или нажмите на большой/вложенный эллипс для
            мгновенной фильтрации каталога.
          </div>
        )}
      </div>
    </div>
  );
}
