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

/** Рисует мягкий клубок облака (пересекающиеся округлые лопасти, объединённые общей тенью). */
function PuffCluster({
  cx,
  cy,
  r,
  fill,
  highlight,
  stroke,
  strokeWidth,
  filterId,
}: {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  highlight: string;
  stroke: string;
  strokeWidth: number;
  filterId: string;
}) {
  const rx = r * 1.18;
  const ry = r * 0.78;
  return (
    <g filter={`url(#${filterId})`}>
      {/* Основная форма клубка из 4 перекрывающихся эллипсов */}
      <ellipse cx={cx - r * 0.42} cy={cy + r * 0.08} rx={rx * 0.62} ry={ry * 0.78} fill={fill} />
      <ellipse cx={cx + r * 0.42} cy={cy + r * 0.08} rx={rx * 0.62} ry={ry * 0.78} fill={fill} />
      <ellipse cx={cx} cy={cy - r * 0.16} rx={rx * 0.72} ry={ry * 0.76} fill={fill} />
      <ellipse
        cx={cx}
        cy={cy + r * 0.05}
        rx={rx * 0.88}
        ry={ry * 0.76}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      {/* Деликатный верхний блик, создающий мягкий объём */}
      <ellipse
        cx={cx - r * 0.12}
        cy={cy - r * 0.22}
        rx={rx * 0.46}
        ry={ry * 0.30}
        fill={highlight}
        opacity={0.55}
        style={{ pointerEvents: 'none' }}
      />
    </g>
  );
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

  // Вычисление совпадений: выбранный клубок и его облако НИКОГДА не затемняются!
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

      const queryHitsDom =
        !q ||
        dom.category.toLowerCase().includes(q) ||
        dom.keywords.some((k) => k.toLowerCase().includes(q));
      const kwHitsDom =
        !kwFilter || dom.keywords.some((k) => k.toLowerCase().includes(kwFilter));
      const hasCourseHere = matchingCourseCats.has(dom.category);

      let domActive = false;
      if (selectedCategory === dom.category) domActive = true;
      else if (levelOrTypeActive) domActive = hasCourseHere;
      else if (q || kwFilter) domActive = hasCourseHere || (queryHitsDom && kwHitsDom);
      else domActive = true;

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
        } else if (subHitsCourse || (subHitsQuery && subHitsKw && (q || kwFilter))) {
          subs.add(sub.id);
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

  // Сортировка слоёв (z-order): активное/наведённое облако всегда выносится поверх соседей!
  const orderedDomains = useMemo(() => {
    const activeCat = hovered?.node.category ?? (selectedCategory !== 'Все' ? selectedCategory : null);
    return [...CLOUD_DOMAINS].sort((a, b) => {
      // Сначала большие задние облака, потом меньшие слегка накладываются сверху
      const aTop = a.category === activeCat ? 1 : 0;
      const bTop = b.category === activeCat ? 1 : 0;
      if (aTop !== bTop) return aTop - bTop;
      // Центр «Программирование» — крупный якорь позади краёв, но чуть выше дальних если выбран
      if (a.category === 'Программирование') return -1;
      if (b.category === 'Программирование') return 1;
      return b.demand3m - a.demand3m;
    });
  }, [hovered, selectedCategory]);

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
        const sub = selectedSubId ? dom.subdomains.find((s) => s.id === selectedSubId) : null;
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
      {/* Верхняя панель карты */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '13px 18px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TrendingUp size={16} color="var(--accent)" />
            <strong style={{ fontSize: 15, letterSpacing: '-0.015em' }}>
              Облако востребованных направлений
            </strong>
            <span className="badge badge-accent mono" style={{ fontSize: 10.5 }}>
              {totalDemand.toLocaleString('ru-RU')} уч. / 3 мес.
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Чем крупнее облако и его клубок — тем выше спрос • фокус:{' '}
            <strong style={{ color: 'var(--text-secondary)' }}>{activeBreadcrumb}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge mono" style={{ fontSize: 11 }}>
            Курсов: {matchingCourses.length}
          </span>
          {hasActiveFilter && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
              <RotateCcw size={13} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {/* Компактная легенда оттенков направлений */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
          padding: '8px 18px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface-hover)',
          alignItems: 'center',
        }}
      >
        {CLOUD_DOMAINS.map((dom) => {
          const active = selectedCategory === dom.category;
          const dimmed = hasActiveFilter && !matchingCategories.has(dom.category);
          return (
            <button
              key={`leg_${dom.category}`}
              type="button"
              onClick={() => onSelectCategory(active ? 'Все' : dom.category)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
                border: `1px solid ${active ? dom.stroke : 'var(--border)'}`,
                background: active ? (isDark ? dom.fillDarkTop : dom.fillLightTop) : 'var(--surface)',
                color: 'var(--text)',
                opacity: dimmed ? 0.32 : 1,
                transition: 'opacity 200ms ease, border-color 180ms ease',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: dom.stroke,
                }}
              />
              {dom.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Тесная композиция переплетающихся облаков с клубками */}
      <div
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 75% 75% at 50% 50%, rgba(20, 184, 166, 0.08) 0%, #0d1117 85%)'
            : 'radial-gradient(ellipse 75% 75% at 50% 50%, rgba(255, 255, 255, 1) 0%, #eef2f5 88%)',
        }}
      >
        <svg
          viewBox="0 0 1120 600"
          width="100%"
          role="img"
          aria-label="Карта облаков востребованных разделов обучения за последние 3 месяца"
          style={{ display: 'block', maxHeight: 540, userSelect: 'none' }}
        >
          <defs>
            {/* Мягкая внешняя тень всего облака */}
            <filter id="cumulusOuterShadow" x="-16%" y="-16%" width="132%" height="140%">
              <feDropShadow
                dx="0"
                dy="8"
                stdDeviation="11"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.52' : '0.16'}
              />
            </filter>
            {/* Выраженная тень для активного / наведённого облака */}
            <filter id="cumulusActiveShadow" x="-18%" y="-18%" width="136%" height="144%">
              <feDropShadow
                dx="0"
                dy="12"
                stdDeviation="15"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.68' : '0.26'}
              />
            </filter>
            {/* Деликатная тень клубков-подразделов внутри облака */}
            <filter id="puffSubShadow" x="-26%" y="-26%" width="152%" height="160%">
              <feDropShadow
                dx="0"
                dy="4"
                stdDeviation="5.5"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.56' : '0.19'}
              />
            </filter>
            <filter id="puffSubHoverShadow" x="-30%" y="-30%" width="160%" height="168%">
              <feDropShadow
                dx="0"
                dy="7"
                stdDeviation="8"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.68' : '0.28'}
              />
            </filter>

            {/* Индивидуальный градиент для каждого направления */}
            {CLOUD_DOMAINS.map((dom) => (
              <linearGradient
                key={`g_${dom.category}`}
                id={`cloudGrad_${safeId(dom.category)}`}
                x1="15%"
                y1="0%"
                x2="85%"
                y2="100%"
              >
                <stop offset="0%" stopColor={isDark ? dom.fillDarkTop : dom.fillLightTop} />
                <stop offset="100%" stopColor={isDark ? dom.fillDarkBottom : dom.fillLightBottom} />
              </linearGradient>
            ))}
          </defs>

          {orderedDomains.map((dom) => {
            const isSelectedDom = selectedCategory === dom.category && !selectedSubId;
            const isParentOfSelectedSub = Boolean(
              selectedSubId && dom.subdomains.some((s) => s.id === selectedSubId),
            );
            const isDomMatch = !hasActiveFilter || matchingCategories.has(dom.category);
            const isHoveredDom = hovered?.kind === 'domain' && hovered.node.category === dom.category;
            const isActiveLayer = isSelectedDom || isHoveredDom || isParentOfSelectedSub;
            const groupDimmed = !isDomMatch && !isParentOfSelectedSub;

            const demand = demandByCat[dom.category] ?? dom.demand3m;
            const sharePct = totalDemand > 0 ? Math.round((demand / totalDemand) * 100) : 0;
            const gradUrl = `url(#cloudGrad_${safeId(dom.category)})`;
            const subFill = isDark ? dom.subFillDark : dom.subFillLight;
            const subHi = isDark ? dom.subFillDarkHi : dom.subFillLightHi;
            const isCenter = dom.category === 'Программирование';

            // Сортируем клубки так, чтобы наведённый или выбранный всегда всплывал наверх внутри облака
            const orderedSubs = [...dom.subdomains].sort((a, b) => {
              const aUp = selectedSubId === a.id || (hovered?.kind === 'sub' && hovered.sub.id === a.id) ? 1 : 0;
              const bUp = selectedSubId === b.id || (hovered?.kind === 'sub' && hovered.sub.id === b.id) ? 1 : 0;
              if (aUp !== bUp) return aUp - bUp;
              return b.demand3m - a.demand3m;
            });

            return (
              <g
                key={dom.category}
                style={{
                  opacity: groupDimmed ? 0.16 : 1,
                  filter: groupDimmed ? 'grayscale(0.7)' : 'none',
                  transition: 'opacity 250ms ease, filter 250ms ease',
                }}
              >
                {/* Силуэт большого облака из тесно слитых лопастей + тень */}
                <g
                  style={{ cursor: 'pointer' }}
                  filter={isActiveLayer ? 'url(#cumulusActiveShadow)' : 'url(#cumulusOuterShadow)'}
                  onMouseEnter={() => setHovered({ kind: 'domain', node: dom })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() =>
                    onSelectCategory(
                      selectedCategory === dom.category && !selectedSubId ? 'Все' : dom.category,
                    )
                  }
                >
                  {/* Обводка-ореол при выборе */}
                  {(isSelectedDom || isParentOfSelectedSub) &&
                    dom.lobes.map((l, idx) => (
                      <ellipse
                        key={`rim_${idx}`}
                        cx={dom.cx + l.ox}
                        cy={dom.cy + l.oy}
                        rx={l.rx + 4}
                        ry={l.ry + 4}
                        fill={dom.stroke}
                        opacity={0.42}
                      />
                    ))}

                  {/* Лопасти облака */}
                  {dom.lobes.map((l, idx) => (
                    <ellipse
                      key={`lobe_${idx}`}
                      cx={dom.cx + l.ox}
                      cy={dom.cy + l.oy}
                      rx={l.rx}
                      ry={l.ry}
                      fill={gradUrl}
                    />
                  ))}
                  <ellipse
                    cx={dom.cx}
                    cy={dom.cy}
                    rx={dom.mainRx}
                    ry={dom.mainRy}
                    fill={gradUrl}
                  />
                  {/* Верхний мягкий свет на шапке облака */}
                  <ellipse
                    cx={dom.cx - dom.mainRx * 0.08}
                    cy={dom.cy - dom.mainRy * 0.42}
                    rx={dom.mainRx * 0.62}
                    ry={dom.mainRy * 0.28}
                    fill="#ffffff"
                    opacity={isDark ? 0.06 : 0.36}
                    style={{ pointerEvents: 'none' }}
                  />
                </g>

                {/* Название и спрос большого облака */}
                <g style={{ pointerEvents: 'none' }}>
                  <text
                    x={dom.labelX}
                    y={dom.labelY}
                    textAnchor="middle"
                    fill={isDark ? '#f8fafc' : '#0f172a'}
                    fontSize={isCenter ? 21 : dom.mainRx >= 138 ? 14.5 : 13}
                    fontWeight={800}
                    letterSpacing="-0.02em"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {dom.shortLabel}
                  </text>
                  <text
                    x={dom.labelX}
                    y={dom.labelY + (isCenter ? 17 : 14)}
                    textAnchor="middle"
                    fill={isDark ? '#e2e8f0' : '#334155'}
                    fontSize={isCenter ? 11.2 : 9.6}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                    opacity={0.85}
                  >
                    {demand.toLocaleString('ru-RU')} · {sharePct}%
                  </text>
                </g>

                {/* Вложенные клубки-подразделы (размер = востребованность внутри облака!) */}
                {orderedSubs.map((sub) => {
                  const isSubSelected = selectedSubId === sub.id;
                  const isSubHovered = hovered?.kind === 'sub' && hovered.sub.id === sub.id;
                  const isSubBright = selectedSubId
                    ? isSubSelected
                    : !hasActiveFilter || matchingSubIds.has(sub.id);

                  return (
                    <g
                      key={sub.id}
                      style={{
                        cursor: 'pointer',
                        opacity: isSubBright ? 1 : 0.32,
                        transition: 'opacity 220ms ease, transform 180ms ease',
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: isSubSelected || isSubHovered ? 'scale(1.06)' : 'scale(1)',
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
                      <PuffCluster
                        cx={sub.cx}
                        cy={sub.cy}
                        r={sub.baseR}
                        fill={subFill}
                        highlight={subHi}
                        stroke={
                          isSubSelected || isSubHovered
                            ? dom.stroke
                            : isDark
                              ? 'rgba(255,255,255,0.14)'
                              : 'rgba(255,255,255,0.65)'
                        }
                        strokeWidth={isSubSelected ? 2.2 : isSubHovered ? 1.7 : 0.8}
                        filterId={isSubSelected || isSubHovered ? 'puffSubHoverShadow' : 'puffSubShadow'}
                      />
                      <text
                        x={sub.cx}
                        y={sub.cy - 2}
                        textAnchor="middle"
                        fill={isDark ? '#f8fafc' : '#0f172a'}
                        fontSize={sub.baseR >= 48 ? 12.2 : sub.baseR >= 38 ? 10.6 : 9.4}
                        fontWeight={700}
                        letterSpacing="-0.015em"
                        fontFamily="Inter, system-ui, sans-serif"
                        style={{ pointerEvents: 'none' }}
                      >
                        {sub.label}
                      </text>
                      <text
                        x={sub.cx}
                        y={sub.cy + (sub.baseR >= 44 ? 12 : 10)}
                        textAnchor="middle"
                        fill={isDark ? '#cbd5e1' : '#334155'}
                        fontSize={sub.baseR >= 44 ? 9.6 : 8.4}
                        fontWeight={600}
                        fontFamily="JetBrains Mono, monospace"
                        opacity={0.85}
                        style={{ pointerEvents: 'none' }}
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
            Наведите на облако или клубок — он всплывёт поверх соседей с подробной статистикой.
            Клик фильтрует каталог, остальное затемняется.
          </div>
        )}
      </div>
    </div>
  );
}
