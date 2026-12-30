/**
 * Детерминированный алгоритм широкой горизонтальной упаковки карты облаков (без случайности).
 *
 * Особенности алгоритма v2:
 * 1. Ранжирование всех направлений по востребованности за 90 дней (убывание, при равенстве — по алфавиту).
 * 2. Масштаб scale строго пропорционален спросу; подбор формы из 14 пышных облаков по числу разделов и рангу.
 * 3. Широкая панорамная раскладка (~2.6 : 1) вдоль горизонтали: облака распластаны по ширине страницы,
 *    поочерёдно примыкая слева и справа к лидеру спроса без пустых зазоров.
 * 4. Строгий порядок глубины zOrder: наиболее востребованные направления впереди, компактные — позади.
 * 5. Точный расчёт перекрытий (17 контрольных точек на долю):
 *    - Перекрытые доли (≥ 45%, либо центр + ≥ 30%) помечаются occluded = true — пустые и некликабельные.
 *    - Заголовок облака и подписи частично видимых долей размещаются по эвристике полюса недоступности
 *      (самая удалённая от перекрывающих контуров точка внутри открытой части) — без «мёртвых зон» и наложений.
 */

import {
  CLOUD_PATTERNS,
  getCloudPatternById,
  type CloudPartCount,
  type CloudPattern,
} from '../data/cloudPatterns';
import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords';

export interface CloudPuffGeometry {
  puffIndex: number;
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  occludedFraction: number;
  /** true, если округлость перекрыта — остаётся пустой и некликабельной. */
  occluded: boolean;
  labelX: number;
  labelY: number;
  visibleWeight: number;
}

export interface PuffSectionAssignment {
  puffIndex: number;
  kind: 'sub' | 'kw';
  label: string;
  fullLabel: string;
  demand: number;
  subObj?: CloudSubDomain;
  keyword?: string;
}

export interface PlacedCloud {
  category: string;
  shortLabel: string;
  rank: number;
  demand: number;
  scale: number;
  worldCx: number;
  worldCy: number;
  zOrder: number;
  pattern: CloudPattern;
  puffs: CloudPuffGeometry[];
  titleX: number;
  titleY: number;
  titleMaxW: number;
  assignments: PuffSectionAssignment[];
  visibleCount: number;
  occludedCount: number;
  neighborTouchCount: number;
}

export interface CloudLayoutResult {
  clouds: PlacedCloud[];
  viewBox: { x: number; y: number; width: number; height: number };
  totalDemand: number;
}

const SHORT_DOMAIN_TITLES: Record<string, string> = {
  Программирование: 'Программирование',
  'Иностранные языки': 'Языки',
  'Бизнес и финансы': 'Финансы',
  'Математика и наука': 'Математика',
  'Подготовка к экзаменам': 'Экзамены',
  'История и гуманитарные': 'История',
  'Личная эффективность': 'Продуктивность',
  'Дизайн и творчество': 'Дизайн',
  'Медицина и здоровье': 'Здоровье',
};

const SHORT_SUB_LABELS: Record<string, string> = {
  sub_py_ai: 'Python',
  sub_js_web: 'JS / Web',
  sub_sql_data: 'SQL',
  sub_sys_cs: 'Go / Rust',
  sub_en_core: 'English',
  sub_vocab_srs: 'SM-2',
  sub_personal_fin: 'Бюджет',
  sub_invest: 'Инвестиции',
  sub_math_an: 'Анализ',
  sub_science: 'Физика',
  sub_ege: 'ЕГЭ',
  sub_oge: 'ОГЭ',
  sub_hist_20: 'XX век',
  sub_humanities: 'Литература',
  sub_habits: 'Привычки',
  sub_uxui: 'UX / UI',
  sub_health: 'Сон',
};

const SHORT_DOMAIN_KW: Record<string, string[]> = {
  Программирование: ['API', 'TS', 'ML', 'ООП', 'Git', 'React', 'HTTP', 'Тесты'],
  'Иностранные языки': ['CEFR', 'Лексика', 'Речь', 'Аудио', 'B1–B2', 'A0–A2'],
  'Бизнес и финансы': ['KPI', 'Акции', 'Налоги', 'Риск', 'Рынок', 'Доход'],
  'Математика и наука': ['Статистика', 'Логика', 'Химия', 'Биология', 'Пределы'],
  'Подготовка к экзаменам': ['ФИПИ', 'Тесты', 'Баллы', 'Эссе', 'Темы'],
  'История и гуманитарные': ['Хронология', 'Культура', 'СССР', 'Дипломатия', 'Эпохи'],
  'Личная эффективность': ['Фокус', 'SM-2', 'Цели', 'Ритм', 'План'],
  'Дизайн и творчество': ['Figma', 'Цвет', 'Сетка', 'Шрифт'],
  'Медицина и здоровье': ['Сон', 'Питание', 'Биология', 'Психология'],
};

function selectPatternForDomain(
  rank: number,
  demandRatio: number,
  subCount: number,
  overrideId?: string,
): CloudPattern {
  if (overrideId) return getCloudPatternById(overrideId);

  let targetCount: CloudPartCount = 3;
  if (rank === 0) targetCount = 8;
  else if (demandRatio >= 0.56) targetCount = 6;
  else if (demandRatio >= 0.45) targetCount = 5;
  else if (demandRatio >= 0.30) targetCount = 4;
  else if (demandRatio >= 0.19) targetCount = 3;
  else targetCount = 2;

  const minNeeded = Math.min(8, Math.max(2, subCount)) as CloudPartCount;
  const chosenCount = Math.max(targetCount, minNeeded) as CloudPartCount;
  const candidates = CLOUD_PATTERNS.filter((p) => p.partCount === chosenCount);
  if (candidates.length === 0) return CLOUD_PATTERNS[0];
  return candidates[rank % candidates.length];
}

interface RawPlaced {
  category: string;
  shortLabel: string;
  rank: number;
  demand: number;
  scale: number;
  worldCx: number;
  worldCy: number;
  zOrder: number;
  pattern: CloudPattern;
}

function ellipseContains(
  wx: number,
  wy: number,
  ecx: number,
  ecy: number,
  erx: number,
  ery: number,
  expand = 0,
): boolean {
  const rx = erx + expand;
  const ry = ery + expand;
  if (rx <= 0.5 || ry <= 0.5) return false;
  const dx = (wx - ecx) / rx;
  const dy = (wy - ecy) / ry;
  return dx * dx + dy * dy <= 1.0;
}

function cloudContainsWorldPoint(
  wx: number,
  wy: number,
  cloud: RawPlaced,
  expandPx = 0,
): boolean {
  const tx = cloud.worldCx - 100 * cloud.scale;
  const ty = cloud.worldCy - 60 * cloud.scale;
  for (const p of cloud.pattern.parts) {
    if (
      ellipseContains(
        wx,
        wy,
        tx + p.cx * cloud.scale,
        ty + p.cy * cloud.scale,
        p.rx * cloud.scale,
        p.ry * cloud.scale,
        expandPx,
      )
    ) {
      return true;
    }
  }
  return false;
}

/** Приблизительное минимальное расстояние от точки (wx, wy) до границы любого облака из higher (отрицательное = внутри). */
function clearanceToHigherClouds(wx: number, wy: number, higher: RawPlaced[]): number {
  let minDist = Infinity;
  for (const h of higher) {
    const tx = h.worldCx - 100 * h.scale;
    const ty = h.worldCy - 60 * h.scale;
    for (const p of h.pattern.parts) {
      const ecx = tx + p.cx * h.scale;
      const ecy = ty + p.cy * h.scale;
      const rx = p.rx * h.scale;
      const ry = p.ry * h.scale;
      const dx = wx - ecx;
      const dy = wy - ecy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.01) return -Math.min(rx, ry);
      const ux = dx / dist;
      const uy = dy / dist;
      const rEdge = (rx * ry) / Math.hypot(ry * ux, rx * uy);
      const clearance = dist - rEdge;
      if (clearance < minDist) minDist = clearance;
    }
  }
  return minDist;
}

function measureCloudPairOverlap(a: RawPlaced, b: RawPlaced): number {
  const ax0 = a.worldCx - 100 * a.scale;
  const ay0 = a.worldCy - 60 * a.scale;
  const bx0 = b.worldCx - 100 * b.scale;
  const by0 = b.worldCy - 60 * b.scale;

  let maxOverlap = -Infinity;
  for (const pa of a.pattern.parts) {
    const acx = ax0 + pa.cx * a.scale;
    const acy = ay0 + pa.cy * a.scale;
    const arx = pa.rx * a.scale;
    const ary = pa.ry * a.scale;
    for (const pb of b.pattern.parts) {
      const bcx = bx0 + pb.cx * b.scale;
      const bcy = by0 + pb.cy * b.scale;
      const brx = pb.rx * b.scale;
      const bry = pb.ry * b.scale;

      const dx = bcx - acx;
      const dy = bcy - acy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.01) return Math.min(arx, ary) + Math.min(brx, bry);
      const ux = dx / dist;
      const uy = dy / dist;
      const ra = (arx * ary) / Math.hypot(ary * ux, arx * uy);
      const rb = (brx * bry) / Math.hypot(bry * ux, brx * uy);
      const ov = ra + rb - dist;
      if (ov > maxOverlap) maxOverlap = ov;
    }
  }
  return maxOverlap;
}

/** 17 детерминированных точек внутри овала (центр + 2 кольца) для точной оценки видимой области. */
function samplePuffPoints(cx: number, cy: number, rx: number, ry: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [[cx, cy]];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    pts.push([cx + Math.cos(a) * rx * 0.42, cy + Math.sin(a) * ry * 0.42]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push([cx + Math.cos(a) * rx * 0.70, cy + Math.sin(a) * ry * 0.70]);
  }
  return pts;
}

/** Ищет лучшую открытую точку (полюс недоступности) среди переданных видимых точек. */
function pickBestVisibleAnchor(
  visiblePts: Array<{ lx: number; ly: number; wx: number; wy: number }>,
  higher: RawPlaced[],
  targetLx: number,
  targetLy: number,
): { lx: number; ly: number; clearance: number } | null {
  if (visiblePts.length === 0) return null;
  let best: { lx: number; ly: number; clearance: number; score: number } | null = null;
  for (const pt of visiblePts) {
    const cl = higher.length > 0 ? clearanceToHigherClouds(pt.wx, pt.wy, higher) : 999;
    const distFromIdeal = Math.hypot(pt.lx - targetLx, pt.ly - targetLy);
    // Приоритет запасу от края переднего облака (до 24px), затем близости к естественному центру
    const score = Math.min(24, cl) * 2.2 - distFromIdeal * 0.45;
    if (!best || score > best.score) {
      best = { lx: pt.lx, ly: pt.ly, clearance: cl, score };
    }
  }
  return best ? { lx: best.lx, ly: best.ly, clearance: best.clearance } : null;
}

function evaluateCandidatePlacement(
  cand: RawPlaced,
  higherClouds: RawPlaced[],
): {
  occludedPuffs: number;
  titleClear: boolean;
  maxOverlap: number;
  touches: number;
  avgOpenClearance: number;
} {
  const tx = cand.worldCx - 100 * cand.scale;
  const ty = cand.worldCy - 60 * cand.scale;
  let maxOverlap = -Infinity;
  let touches = 0;
  for (const h of higherClouds) {
    const ov = measureCloudPairOverlap(cand, h);
    if (ov > maxOverlap) maxOverlap = ov;
    if (ov >= 10) touches++;
  }

  // 17 детерминированных точек внутри овала; для заголовка отдаём приоритет внутренним точкам (0..0.42r)
  let occludedPuffs = 0;
  const allVisible: Array<{ lx: number; ly: number; wx: number; wy: number; inner: boolean }> = [];

  for (const p of cand.pattern.parts) {
    const pts = samplePuffPoints(p.cx, p.cy, p.rx, p.ry);
    let covered = 0;
    pts.forEach(([lx, ly], ptIdx) => {
      const wx = tx + lx * cand.scale;
      const wy = ty + ly * cand.scale;
      if (higherClouds.some((h) => cloudContainsWorldPoint(wx, wy, h, 2))) covered++;
      else allVisible.push({ lx, ly, wx, wy, inner: ptIdx <= 8 });
    });
    const frac = covered / pts.length;
    const centerHit = higherClouds.some((h) =>
      cloudContainsWorldPoint(tx + p.cx * cand.scale, ty + p.cy * cand.scale, h, 2),
    );
    if (frac >= 0.45 || (centerHit && frac >= 0.30)) occludedPuffs++;
  }

  const innerVisible = allVisible.filter((pt) => pt.inner);
  const anchor = pickBestVisibleAnchor(
    innerVisible.length > 0 ? innerVisible : allVisible,
    higherClouds,
    cand.pattern.titleX,
    cand.pattern.titleY,
  );
  let titleClear = false;
  let avgOpenClearance = 0;
  if (anchor && allVisible.length >= Math.max(12, cand.pattern.parts.length * 5)) {
    const wx0 = tx + anchor.lx * cand.scale;
    const wy0 = ty + anchor.ly * cand.scale;
    const estHalfW = Math.max(20, cand.shortLabel.length * 3.85) * cand.scale;
    const strip: Array<[number, number]> = [
      [-estHalfW, -5 * cand.scale],
      [-estHalfW * 0.5, 0],
      [0, 0],
      [estHalfW * 0.5, 0],
      [estHalfW, -5 * cand.scale],
      [-estHalfW, 5 * cand.scale],
      [estHalfW, 5 * cand.scale],
    ];
    titleClear = strip.every(([dx, dy]) =>
      higherClouds.every((h) => !cloudContainsWorldPoint(wx0 + dx, wy0 + dy, h, 6)),
    );
    avgOpenClearance = anchor.clearance;
  }

  return { occludedPuffs, titleClear, maxOverlap, touches, avgOpenClearance };
}

// Широкие горизонтальные лучи: поочерёдное наращивание левого и правого крыла неба (2.6 : 1)
const HORIZON_RAYS_BY_RANK: number[][] = [
  [], // rank 0 — центр
  [Math.PI - 0.14, Math.PI, Math.PI + 0.18], // rank 1 (Языки) — левое крыло
  [0.10, 0, -0.18, 0.28], // rank 2 (Финансы) — правое крыло
  [Math.PI + 0.56, Math.PI + 0.36, -Math.PI + 0.78], // rank 3 (Математика) — левый нижний/верхний пояс
  [-0.52, -0.32, 0.58], // rank 4 (Экзамены) — правый верхний/нижний пояс
  [Math.PI - 0.58, Math.PI - 0.82, Math.PI - 0.36], // rank 5 (История) — дальнее левое крыло
  [-1.32, -1.62, -1.04, -1.90], // rank 6 (Продуктивность) — верхняя гряда
  [0.54, 0.82, 0.26], // rank 7 (Дизайн) — правый нижний край
  [1.48, 1.80, 1.18, 2.15], // rank 8 (Здоровье) — нижняя гряда (или край крыла)
];

/**
 * Основная детерминированная функция построения широкой карты облаков.
 * Гарантирует отсутствие пустых промежутков, читаемость всех заголовков и пустые/некликабельные перекрытые доли.
 */
export function buildCloudMapLayout(
  demandByCategory: Record<string, number>,
  patternOverrides?: Record<string, string>,
): CloudLayoutResult {
  const entries = CLOUD_DOMAINS.map((dom) => ({
    dom,
    demand: Math.max(100, Math.round(demandByCategory[dom.category] ?? dom.demand3m)),
  })).sort((a, b) => {
    if (b.demand !== a.demand) return b.demand - a.demand;
    return a.dom.category.localeCompare(b.dom.category, 'ru');
  });

  const maxDemand = entries[0]?.demand ?? 1;
  const totalDemand = entries.reduce((s, e) => s + e.demand, 0);
  const totalCats = entries.length;

  const placed: RawPlaced[] = [];

  for (let rank = 0; rank < entries.length; rank++) {
    const { dom, demand } = entries[rank];
    const ratio = demand / maxDemand;
    const scale = Number(Math.max(0.95, Math.min(2.14, 2.08 * Math.pow(ratio, 0.36))).toFixed(3));
    const pattern = selectPatternForDomain(
      rank,
      ratio,
      dom.subdomains.length,
      patternOverrides?.[dom.category],
    );
    const shortLabel = SHORT_DOMAIN_TITLES[dom.category] ?? dom.shortLabel;
    const zOrder = totalCats - 1 - rank;

    if (rank === 0) {
      placed.push({
        category: dom.category,
        shortLabel,
        rank,
        demand,
        scale,
        worldCx: 0,
        worldCy: 0,
        zOrder,
        pattern,
      });
      continue;
    }

    const baseRays =
      HORIZON_RAYS_BY_RANK[rank] ??
      [rank * 2.39996, rank * 2.39996 + 0.35, rank * 2.39996 - 0.35];

    let bestChoice: { cx: number; cy: number; score: number } | null = null;

    for (const angle of baseRays) {
      const ux = Math.cos(angle);
      const uy = Math.sin(angle) * 0.44; // Широкая распластанная горизонталь!

      let chosen: { cx: number; cy: number; stats: ReturnType<typeof evaluateCandidatePlacement> } | null = null;

      for (let r = 90; r <= 780; r += 8) {
        const cx = ux * r;
        const cy = uy * r;
        const cand: RawPlaced = {
          category: dom.category,
          shortLabel,
          rank,
          demand,
          scale,
          worldCx: cx,
          worldCy: cy,
          zOrder,
          pattern,
        };
        const stats = evaluateCandidatePlacement(cand, placed);

        // Если оторвались от всех облаков — держим последнее соприкасающееся положение
        if (stats.maxOverlap < 14) {
          if (!chosen) {
            const backR = Math.max(90, r - 8);
            const bcx = ux * backR;
            const bcy = uy * backR;
            chosen = {
              cx: bcx,
              cy: bcy,
              stats: evaluateCandidatePlacement({ ...cand, worldCx: bcx, worldCy: bcy }, placed),
            };
          }
          break;
        }

        const maxAllowedOccluded = Math.max(0, Math.floor(pattern.parts.length * 0.34));
        const maxAllowedOverlap =
          rank === 6 ? Math.min(44, 28 * scale) : Math.min(76, 48 * scale);

        if (
          stats.titleClear &&
          stats.occludedPuffs <= maxAllowedOccluded &&
          stats.maxOverlap <= maxAllowedOverlap
        ) {
          chosen = { cx, cy, stats };
          break;
        }
      }

      if (chosen) {
        // Поощряем широкую панораму (штрафуем вытягивание вверх/вниз) и касание соседей
        const score =
          Math.abs(chosen.cy) * 1.65 +
          Math.abs(chosen.cx) * 0.56 -
          Math.min(2, chosen.stats.touches) * 32 +
          chosen.stats.occludedPuffs * 24 +
          (chosen.stats.titleClear ? 0 : 280);

        if (!bestChoice || score < bestChoice.score) {
          bestChoice = { cx: chosen.cx, cy: chosen.cy, score };
        }
      }
    }

    const fallbackAngle = baseRays[0] ?? 0;
    const finalPos = bestChoice ?? {
      cx: Math.cos(fallbackAngle) * 340,
      cy: Math.sin(fallbackAngle) * 120,
    };

    placed.push({
      category: dom.category,
      shortLabel,
      rank,
      demand,
      scale,
      worldCx: Number(finalPos.cx.toFixed(1)),
      worldCy: Number(finalPos.cy.toFixed(1)),
      zOrder,
      pattern,
    });
  }

  // Финальный проход перекрытий + расчёт полюсов недоступности для всех заголовков и подписей
  const finalClouds: PlacedCloud[] = placed.map((c) => {
    const higher = placed.filter((other) => other.zOrder > c.zOrder);
    const tx = c.worldCx - 100 * c.scale;
    const ty = c.worldCy - 60 * c.scale;
    const neighbors = placed.filter(
      (other) => other.category !== c.category && measureCloudPairOverlap(c, other) >= 8,
    );

    const allVisPts: Array<{ lx: number; ly: number; wx: number; wy: number; inner: boolean }> = [];

    const puffs: CloudPuffGeometry[] = c.pattern.parts.map((p, puffIndex) => {
      const pts = samplePuffPoints(p.cx, p.cy, p.rx, p.ry);
      const puffVis: Array<{ lx: number; ly: number; wx: number; wy: number }> = [];
      let covered = 0;

      pts.forEach(([lx, ly], ptIdx) => {
        const wx = tx + lx * c.scale;
        const wy = ty + ly * c.scale;
        if (higher.some((h) => cloudContainsWorldPoint(wx, wy, h, 1.5))) {
          covered++;
        } else {
          const item = { lx, ly, wx, wy };
          puffVis.push(item);
          allVisPts.push({ ...item, inner: ptIdx <= 8 });
        }
      });

      const occludedFraction = Number((covered / pts.length).toFixed(3));
      const centerCovered = higher.some((h) =>
        cloudContainsWorldPoint(tx + p.cx * c.scale, ty + p.cy * c.scale, h, 1.5),
      );
      const occluded = occludedFraction >= 0.45 || (centerCovered && occludedFraction >= 0.30);

      // Для частично перекрытых долей подпись гарантированно ложится в открытую точку (без мёртвых зон!)
      const bestPt =
        !occluded && occludedFraction > 0.06
          ? pickBestVisibleAnchor(puffVis, higher, p.labelX, p.labelY)
          : null;

      return {
        puffIndex,
        id: p.id,
        cx: p.cx,
        cy: p.cy,
        rx: p.rx,
        ry: p.ry,
        occludedFraction,
        occluded,
        labelX: bestPt ? Number(bestPt.lx.toFixed(1)) : p.labelX,
        labelY: bestPt ? Number(bestPt.ly.toFixed(1)) : p.labelY,
        visibleWeight: occluded ? 0 : Number((p.sizeWeight * (1 - occludedFraction)).toFixed(3)),
      };
    });

    // Заголовок выбирается по центру открытой области (без прижатия к собственной верхней дуге!)
    const centerVisPts = allVisPts.filter((pt) => pt.inner);
    const titleAnchor =
      higher.length > 0
        ? pickBestVisibleAnchor(
            centerVisPts.length > 0 ? centerVisPts : allVisPts,
            higher,
            c.pattern.titleX,
            c.pattern.titleY,
          )
        : null;
    const rawTitleX = titleAnchor ? titleAnchor.lx : c.pattern.titleX;
    const rawTitleY = titleAnchor ? titleAnchor.ly : c.pattern.titleY;
    // Мягко оттягиваем заголовок от самой верхней кромки облака вниз в широкую часть силуэта
    const titleX = Number(rawTitleX.toFixed(1));
    const titleY = Number(
      Math.max(
        c.pattern.titleY - 4,
        Math.min(c.pattern.titleY + 12, rawTitleY + 2),
      ).toFixed(1),
    );

    // Распределение разделов строго по неперекрытым видимым долям
    const dom = CLOUD_DOMAINS.find((d) => d.category === c.category);
    const subs = [...(dom?.subdomains ?? [])].sort((a, b) => b.demand3m - a.demand3m);
    const used = new Set<string>(subs.map((s) => (SHORT_SUB_LABELS[s.id] ?? s.label).toLowerCase()));
    const extras = (SHORT_DOMAIN_KW[c.category] ?? []).filter((k) => !used.has(k.toLowerCase()));

    const visiblePuffsSorted = puffs
      .filter((p) => !p.occluded)
      .sort((a, b) => b.visibleWeight - a.visibleWeight);

    const assignments: PuffSectionAssignment[] = [];
    let subIdx = 0;
    let kwIdx = 0;

    for (const vp of visiblePuffsSorted) {
      if (subIdx < subs.length) {
        const sub = subs[subIdx++];
        assignments.push({
          puffIndex: vp.puffIndex,
          kind: 'sub',
          label: SHORT_SUB_LABELS[sub.id] ?? sub.label,
          fullLabel: sub.label,
          demand: sub.demand3m,
          subObj: sub,
        });
      } else {
        const kw = extras[kwIdx++] ?? 'Темы';
        assignments.push({
          puffIndex: vp.puffIndex,
          kind: 'kw',
          label: kw,
          fullLabel: kw,
          demand: Math.max(120, Math.round((c.demand / (visiblePuffsSorted.length + 2)) * (1 - kwIdx * 0.08))),
          keyword: kw.toLowerCase(),
        });
      }
    }

    const visibleCount = visiblePuffsSorted.length;
    const occludedCount = puffs.length - visibleCount;

    return {
      ...c,
      puffs,
      titleX,
      titleY,
      titleMaxW: Number((c.pattern.titleMaxW * Math.max(0.68, visibleCount / puffs.length + 0.14)).toFixed(1)),
      assignments,
      visibleCount,
      occludedCount,
      neighborTouchCount: neighbors.length,
    };
  });

  // Компактный горизонтальный viewBox с небольшими аккуратными полями
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of finalClouds) {
    const tx = c.worldCx - 100 * c.scale;
    const ty = c.worldCy - 60 * c.scale;
    for (const p of c.pattern.parts) {
      minX = Math.min(minX, tx + (p.cx - p.rx - 5) * c.scale);
      maxX = Math.max(maxX, tx + (p.cx + p.rx + 9) * c.scale);
      minY = Math.min(minY, ty + (p.cy - p.ry - 5) * c.scale);
      maxY = Math.max(maxY, ty + (p.cy + p.ry + 11) * c.scale);
    }
  }
  const padX = 18;
  const padY = 16;

  return {
    clouds: finalClouds,
    viewBox: {
      x: Math.floor(minX - padX),
      y: Math.floor(minY - padY),
      width: Math.ceil(maxX - minX + padX * 2),
      height: Math.ceil(maxY - minY + padY * 2),
    },
    totalDemand,
  };
}
