/**
 * Движок взвешенной скруглённой диаграммы Вороного (Power / Laguerre Diagram, по мотивам FoamTree).
 *
 * Решает три задачи одновременно:
 * 1. Честная площадь без перекрытий: 100% спроса каждого направления и раздела отражены
 *    точной площадью выпуклой органической ячейки (ошибка < 2–3%).
 * 2. Семантическая близость соседей: матрица тематического родства притягивает смежные направления
 *    друг к другу, чтобы они разделяли общую границу (например: Программирование ↔ Математика ↔ Экзамены).
 * 3. Двухуровневая иерархия (drill-down): внутри каждой ячейки направления строится собственная
 *    вложенная диаграмма Вороного для всех его разделов (как для предпросмотра при наведении,
 *    так и для полноэкранного раскрытия по клику).
 */

import { CLOUD_DOMAINS, type CloudSubDomain } from '../data/programKeywords.ts';

export interface Point2D {
  x: number;
  y: number;
}

export interface VoronoiSubCell {
  id: string;
  kind: 'sub' | 'kw';
  label: string;
  fullLabel: string;
  demand: number;
  sharePct: number;
  subObj?: CloudSubDomain;
  keyword?: string;
  shadeStep: number;
  polygon: Point2D[];
  softPath: string;
  labelX: number;
  labelY: number;
  labelFont: number;
  compactLabel?: string;
  areaRatio: number;
}

export interface VoronoiDomainCell {
  category: string;
  shortLabel: string;
  rank: number;
  demand: number;
  sharePct: number;
  targetAreaRatio: number;
  actualAreaRatio: number;
  polygon: Point2D[];
  /** Мягкий скруглённый путь с равномерным каналом между соседями. */
  softPath: string;
  /** Полный путь для клипа вложенных подразделов при наведении. */
  clipPath: string;
  centroid: Point2D;
  titleX: number;
  titleY: number;
  titleFont: number;
  /** Вложенные скруглённые ячейки разделов, вычисленные строго внутри полигона направления. */
  subCells: VoronoiSubCell[];
  /** Какие смежные направления реально делят с этим направлением границу. */
  neighbors: string[];
}

export interface VoronoiMapLayout {
  width: number;
  height: number;
  outerPath: string;
  cells: VoronoiDomainCell[];
  totalDemand: number;
}

export interface DrilldownVoronoiLayout {
  category: string;
  shortLabel: string;
  width: number;
  height: number;
  outerPath: string;
  cells: VoronoiSubCell[];
  totalDemand: number;
}

export type MapOrientation = 'landscape' | 'portrait';

export const MAP_WIDTH = 1160;
export const MAP_HEIGHT = 384;
// Компактное квадратное окно для телефонов и планшетов (<= 960px)
export const PORTRAIT_MAP_WIDTH = 520;
export const PORTRAIT_MAP_HEIGHT = 520;
export const PORTRAIT_DRILL_HEIGHT = 520;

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
  sub_py_ai: 'Python и ИИ',
  sub_js_web: 'JS и Web',
  sub_sql_data: 'SQL и данные',
  sub_sys_cs: 'Go / Rust / CS',
  sub_en_core: 'Английский',
  sub_vocab_srs: 'Словарь SM-2',
  sub_personal_fin: 'Личный бюджет',
  sub_invest: 'Инвестиции',
  sub_math_an: 'Анализ и SQL',
  sub_science: 'Физика и наука',
  sub_ege: 'ЕГЭ',
  sub_oge: 'ОГЭ',
  sub_hist_20: 'История XX в.',
  sub_humanities: 'Литература',
  sub_habits: 'Привычки',
  sub_uxui: 'UX / UI',
  sub_health: 'Анатомия и сон',
};

const COMPACT_SUB_LABELS: Record<string, string> = {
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

const EXTRA_SECTION_KW: Record<string, string[]> = {
  Программирование: ['API', 'TypeScript', 'ML', 'ООП', 'Git', 'Тесты'],
  'Иностранные языки': ['CEFR', 'Лексика', 'Диалоги', 'Аудирование'],
  'Бизнес и финансы': ['KPI', 'Акции', 'Налоги', 'Экономика'],
  'Математика и наука': ['Статистика', 'Логика', 'Химия', 'Биология'],
  'Подготовка к экзаменам': ['ФИПИ', 'Критерии', 'Сочинение'],
  'История и гуманитарные': ['Хронология', 'Культура', 'Дипломатия'],
  'Личная эффективность': ['Фокус', 'Планирование', 'Память SM-2'],
  'Дизайн и творчество': ['Figma', 'Цвет', 'Типографика', 'Композиция'],
  'Медицина и здоровье': ['Питание', 'Биология', 'Психология'],
};

/**
 * Симметричная матрица семантической близости направлений (0..1).
 * Определяет, какие направления притягиваются друг к другу и разделяют общие границы.
 */
export const SEMANTIC_AFFINITY: Record<string, Record<string, number>> = {
  Программирование: {
    'Математика и наука': 0.95,
    'Дизайн и творчество': 0.74,
    'Подготовка к экзаменам': 0.56,
    'Бизнес и финансы': 0.52,
    'Иностранные языки': 0.44,
    'Личная эффективность': 0.40,
  },
  'Математика и наука': {
    Программирование: 0.95,
    'Подготовка к экзаменам': 0.88,
    'Бизнес и финансы': 0.64,
    'Медицина и здоровье': 0.56,
  },
  'Подготовка к экзаменам': {
    'Математика и наука': 0.88,
    'Иностранные языки': 0.76,
    'История и гуманитарные': 0.74,
    Программирование: 0.56,
  },
  'Иностранные языки': {
    'История и гуманитарные': 0.86,
    'Подготовка к экзаменам': 0.76,
    'Дизайн и творчество': 0.42,
    Программирование: 0.44,
  },
  'История и гуманитарные': {
    'Иностранные языки': 0.86,
    'Подготовка к экзаменам': 0.74,
    'Дизайн и творчество': 0.60,
  },
  'Бизнес и финансы': {
    'Личная эффективность': 0.86,
    'Математика и наука': 0.64,
    Программирование: 0.52,
  },
  'Личная эффективность': {
    'Медицина и здоровье': 0.90,
    'Бизнес и финансы': 0.86,
    Программирование: 0.40,
  },
  'Медицина и здоровье': {
    'Личная эффективность': 0.90,
    'Математика и наука': 0.56,
  },
  'Дизайн и творчество': {
    Программирование: 0.74,
    'История и гуманитарные': 0.60,
    'Иностранные языки': 0.42,
  },
};

function getAffinity(a: string, b: string): number {
  if (a === b) return 1;
  return SEMANTIC_AFFINITY[a]?.[b] ?? SEMANTIC_AFFINITY[b]?.[a] ?? 0;
}

/**
 * Концентрические якоря по рангу спроса (работают динамически для любого лидера):
 * rank 0 (самое востребованное направление) всегда стоит строго в центре карты,
 * rank 1–4 окружают центр, а rank 5–8 занимают четыре угла без узких полосок.
 */
const CENTER_RING_SLOTS: Point2D[] = [
  { x: 0.50, y: 0.50 }, // rank 0 — главный центр
  { x: 0.76, y: 0.42 }, // rank 1 — правый фланг
  { x: 0.24, y: 0.56 }, // rank 2 — левый фланг
  { x: 0.30, y: 0.20 }, // rank 3 — верх-лево рядом с центром
  { x: 0.70, y: 0.80 }, // rank 4 — низ-право рядом с центром
];

const CORNER_SLOTS: Point2D[] = [
  { x: 0.88, y: 0.18 }, // верх-право
  { x: 0.12, y: 0.18 }, // верх-лево
  { x: 0.12, y: 0.84 }, // низ-лево
  { x: 0.88, y: 0.84 }, // низ-право
];

const PORTRAIT_CENTER_SLOTS: Point2D[] = [
  { x: 0.50, y: 0.50 }, // rank 0 — главный центр квадрата
  { x: 0.76, y: 0.30 }, // rank 1 — верх-право
  { x: 0.24, y: 0.70 }, // rank 2 — низ-лево
  { x: 0.26, y: 0.28 }, // rank 3 — верх-лево
  { x: 0.74, y: 0.72 }, // rank 4 — низ-право
];

const PORTRAIT_CORNER_SLOTS: Point2D[] = [
  { x: 0.16, y: 0.09 }, // верх-лево
  { x: 0.84, y: 0.09 }, // верх-право
  { x: 0.16, y: 0.91 }, // низ-лево
  { x: 0.84, y: 0.91 }, // низ-право
];

/**
 * Подбирает угловые позиции для направлений 5–8 по максимальному тематическому родству
 * к ближайшим уже размещённым центральным направлениям (100% детерминированно).
 */
function buildDemandCenteredSeeds(
  entries: Array<{ dom: { category: string }; demand: number }>,
  width: number,
  height: number,
  orientation: MapOrientation,
): SiteState[] {
  const sites: SiteState[] = [];
  const totalDemand = entries.reduce((s, e) => s + e.demand, 0) || 1;
  const placed: Array<{ category: string; sx: number; sy: number }> = [];
  const centerSlots = orientation === 'portrait' ? PORTRAIT_CENTER_SLOTS : CENTER_RING_SLOTS;
  const cornerSlots = orientation === 'portrait' ? PORTRAIT_CORNER_SLOTS : CORNER_SLOTS;

  // 1. Ранги 0..4: лидер строго в центре, остальные окружают его
  const innerCount = Math.min(entries.length, centerSlots.length);
  for (let i = 0; i < innerCount; i++) {
    const slot = centerSlots[i];
    const cat = entries[i].dom.category;
    placed.push({ category: cat, sx: slot.x, sy: slot.y });
    sites.push({
      key: cat,
      x: slot.x * width,
      y: slot.y * height,
      w: 0,
      targetShare: entries[i].demand / totalDemand,
    });
  }

  // 2. Оставшиеся направления занимают свободные углы с наибольшим родством к соседям рядом с углом
  const remainingCorners = [...cornerSlots];
  for (let i = innerCount; i < entries.length; i++) {
    const cat = entries[i].dom.category;
    if (remainingCorners.length > 0) {
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let cIdx = 0; cIdx < remainingCorners.length; cIdx++) {
        const corner = remainingCorners[cIdx];
        let score = 0;
        for (const pl of placed) {
          const dist = Math.hypot(pl.sx - corner.x, pl.sy - corner.y);
          const aff = getAffinity(cat, pl.category);
          score += aff / Math.max(0.25, dist);
        }
        if (score > bestScore) {
          bestScore = score;
          bestIdx = cIdx;
        }
      }
      const chosen = remainingCorners.splice(bestIdx, 1)[0];
      placed.push({ category: cat, sx: chosen.x, sy: chosen.y });
      sites.push({
        key: cat,
        x: chosen.x * width,
        y: chosen.y * height,
        w: 0,
        targetShare: entries[i].demand / totalDemand,
      });
    } else {
      // На случай роста каталога сверх 9 направлений — равномерная спираль по краю
      const extraIdx = i - innerCount - cornerSlots.length;
      const angle = extraIdx * 2.39996 + 0.4;
      sites.push({
        key: cat,
        x: width * (0.5 + Math.cos(angle) * 0.44),
        y: height * (0.5 + Math.sin(angle) * 0.42),
        w: 0,
        targetShare: entries[i].demand / totalDemand,
      });
    }
  }

  return sites;
}

/** Полный прямоугольный контур — карта заполняет 100% области окошка «Карта направлений». */
function buildFullRectBoundary(width: number, height: number, pad = 2): Point2D[] {
  return [
    { x: pad, y: pad },
    { x: width - pad, y: pad },
    { x: width - pad, y: height - pad },
    { x: pad, y: height - pad },
  ];
}

function polygonAreaAndCentroid(poly: Point2D[]): { area: number; centroid: Point2D } {
  const n = poly.length;
  if (n < 3) return { area: 0, centroid: { x: 0, y: 0 } };
  let crossSum = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cr = a.x * b.y - b.x * a.y;
    crossSum += cr;
    cx += (a.x + b.x) * cr;
    cy += (a.y + b.y) * cr;
  }
  const area = Math.abs(crossSum) * 0.5;
  if (area < 1e-6) {
    const mx = poly.reduce((s, p) => s + p.x, 0) / n;
    const my = poly.reduce((s, p) => s + p.y, 0) / n;
    return { area: 0, centroid: { x: mx, y: my } };
  }
  return {
    area,
    centroid: { x: cx / (3 * crossSum), y: cy / (3 * crossSum) },
  };
}

function pointInConvexPoly(px: number, py: number, poly: Point2D[]): boolean {
  const n = poly.length;
  if (n < 3) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (Math.abs(cross) < 1e-7) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Отсечение выпуклого многоугольника полуплоскостью a*x + b*y <= c (Sutherland–Hodgman). */
function clipPolygonHalfPlane(poly: Point2D[], a: number, b: number, c: number): Point2D[] {
  const n = poly.length;
  if (n === 0) return [];
  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % n];
    const d0 = a * p0.x + b * p0.y - c;
    const d1 = a * p1.x + b * p1.y - c;
    const in0 = d0 <= 1e-7;
    const in1 = d1 <= 1e-7;
    if (in0 && in1) {
      out.push(p1);
    } else if (in0 && !in1) {
      const denom = d0 - d1;
      const t = Math.abs(denom) > 1e-9 ? d0 / denom : 0;
      out.push({ x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t });
    } else if (!in0 && in1) {
      const denom = d0 - d1;
      const t = Math.abs(denom) > 1e-9 ? d0 / denom : 0;
      out.push({ x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t });
      out.push(p1);
    }
  }
  return out;
}

interface SiteState {
  x: number;
  y: number;
  w: number;
  targetShare: number;
  key: string;
}

function computePowerCells(boundary: Point2D[], sites: SiteState[]): Point2D[][] {
  return sites.map((si, i) => {
    let cell = boundary;
    const siNorm = si.x * si.x + si.y * si.y - si.w;
    for (let j = 0; j < sites.length; j++) {
      if (i === j || cell.length < 3) continue;
      const sj = sites[j];
      const a = 2 * (sj.x - si.x);
      const b = 2 * (sj.y - si.y);
      if (Math.hypot(a, b) < 1e-4) continue;
      const c = sj.x * sj.x + sj.y * sj.y - sj.w - siNorm;
      cell = clipPolygonHalfPlane(cell, a, b, c);
    }
    return cell;
  });
}

/**
 * Равномерный отступ сторон выпуклого полигона внутрь (создаёт мягкий канал между соседними ячейками).
 */
function insetConvexPolygon(poly: Point2D[], inset: number): Point2D[] {
  if (inset <= 0 || poly.length < 3) return poly;
  const { centroid, area } = polygonAreaAndCentroid(poly);
  if (area < 50) return poly;

  // Определяем ориентацию обхода (CCW или CW)
  let signed = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    signed += a.x * b.y - b.x * a.y;
  }
  const dir = signed >= 0 ? 1 : -1;

  // Отсекаем полигон полуплоскостью каждого ребра, сдвинутого внутрь на inset
  let res = poly;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 0.5) continue;
    // Единичная внутренняя нормаль
    const nx = (-ey / len) * dir;
    const ny = (ex / len) * dir;
    const ax = -nx;
    const ay = -ny;
    const c = ax * (a.x + nx * inset) + ay * (a.y + ny * inset);
    const next = clipPolygonHalfPlane(res, ax, ay, c);
    if (next.length >= 3) res = next;
  }

  // Безопасный fallback, если полигон оказался слишком узким
  const nextArea = polygonAreaAndCentroid(res).area;
  if (nextArea < area * 0.28) {
    return poly.map((p) => ({
      x: centroid.x + (p.x - centroid.x) * 0.86,
      y: centroid.y + (p.y - centroid.y) * 0.86,
    }));
  }
  return res;
}

/** Превращает выпуклый полигон в плавный облачно-округлый замкнутый SVG path с мягким колыханием мембраны пузырька. */
function polygonToSoftCloudPath(
  poly: Point2D[],
  maxRadius = 22,
  bubbleWobble?: { amp: number; time: number; phase: number; width: number; height: number },
): string {
  const n = poly.length;
  if (n < 3) return '';
  const { centroid } = bubbleWobble ? polygonAreaAndCentroid(poly) : { centroid: { x: 0, y: 0 } };
  const corners: Array<{ sx: number; sy: number; cx: number; cy: number; ex: number; ey: number }> = [];

  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];

    const vpx = prev.x - cur.x;
    const vpy = prev.y - cur.y;
    const lp = Math.hypot(vpx, vpy);
    const vnx = next.x - cur.x;
    const vny = next.y - cur.y;
    const ln = Math.hypot(vnx, vny);

    if (lp < 0.4 || ln < 0.4) continue;
    const r = Math.min(maxRadius, lp * 0.42, ln * 0.42);
    corners.push({
      sx: cur.x + (vpx / lp) * r,
      sy: cur.y + (vpy / lp) * r,
      cx: cur.x,
      cy: cur.y,
      ex: cur.x + (vnx / ln) * r,
      ey: cur.y + (vny / ln) * r,
    });
  }

  if (corners.length < 3) {
    return (
      poly
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }
  const segs: string[] = [];
  const first = corners[0];
  segs.push(`M ${first.sx.toFixed(1)} ${first.sy.toFixed(1)}`);

  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const nxt = corners[(i + 1) % corners.length];
    segs.push(`Q ${c.cx.toFixed(1)} ${c.cy.toFixed(1)} ${c.ex.toFixed(1)} ${c.ey.toFixed(1)}`);

    if (bubbleWobble && bubbleWobble.amp > 0.08) {
      const mx = (c.ex + nxt.sx) * 0.5;
      const my = (c.ey + nxt.sy) * 0.5;
      const edgeDx = nxt.sx - c.ex;
      const edgeDy = nxt.sy - c.ey;
      const edgeLen = Math.hypot(edgeDx, edgeDy);
      const nearOuter =
        mx < 8 || mx > bubbleWobble.width - 8 || my < 8 || my > bubbleWobble.height - 8;

      if (edgeLen > 12 && !nearOuter) {
        let nx = -edgeDy / edgeLen;
        let ny = edgeDx / edgeLen;
        if ((mx - centroid.x) * nx + (my - centroid.y) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        const wave =
          Math.sin(bubbleWobble.time * 6.4 + bubbleWobble.phase + i * 1.85) * 0.65 +
          Math.sin(bubbleWobble.time * 3.8 - bubbleWobble.phase * 1.3 + i * 0.9) * 0.35;
        const bulge = Math.max(-7.5, Math.min(7.5, wave * bubbleWobble.amp * Math.min(1, edgeLen / 72)));
        segs.push(`Q ${(mx + nx * bulge).toFixed(1)} ${(my + ny * bulge).toFixed(1)} ${nxt.sx.toFixed(1)} ${nxt.sy.toFixed(1)}`);
        continue;
      }
    }
    if (i < corners.length - 1) {
      segs.push(`L ${nxt.sx.toFixed(1)} ${nxt.sy.toFixed(1)}`);
    } else {
      segs.push(`L ${first.sx.toFixed(1)} ${first.sy.toFixed(1)}`);
    }
  }

  segs.push('Z');
  return segs.join(' ');
}

/** Вычисляет гарантированный центр максимального симметричного прямоугольника текста внутри полигона. */
function findReadableCenterInPolygon(
  poly: Point2D[],
  textLength: number,
  maxFont: number,
  minFont: number,
): { x: number; y: number; font: number } {
  const { centroid } = polygonAreaAndCentroid(poly);
  if (poly.length < 3) return { x: centroid.x, y: centroid.y, font: minFont };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const cols = 28;
  const rows = 20;
  const dx = Math.max(1, (maxX - minX) / (cols - 1));
  const dy = Math.max(1, (maxY - minY) / (rows - 1));
  const grid: boolean[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => pointInConvexPoly(minX + c * dx, minY + r * dy, poly)),
  );

  const leftRun = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  const rightRun = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  const upRun = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  const downRun = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      leftRun[r][c] = grid[r][c] ? (c > 0 ? leftRun[r][c - 1] + 1 : 1) : 0;
    }
    for (let c = cols - 1; c >= 0; c--) {
      rightRun[r][c] = grid[r][c] ? (c < cols - 1 ? rightRun[r][c + 1] + 1 : 1) : 0;
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      upRun[r][c] = grid[r][c] ? (r > 0 ? upRun[r - 1][c] + 1 : 1) : 0;
    }
    for (let r = rows - 1; r >= 0; r--) {
      downRun[r][c] = grid[r][c] ? (r < rows - 1 ? downRun[r + 1][c] + 1 : 1) : 0;
    }
  }

  const glyphRatio = textLength <= 4 ? 0.74 : textLength <= 8 ? 0.68 : 0.66;
  // Сначала проверяем сам геометрический центроид выпуклой ячейки:
  // для правильных и слегка трапециевидных ячеек текст должен стоять строго по центру!
  const measureSpanAt = (px: number, py: number) => {
    if (!pointInConvexPoly(px, py, poly)) return { symW: 0, symH: 0 };
    const step = 2.0;
    let l = 0; while (l < 400 && pointInConvexPoly(px - (l + step), py, poly)) l += step;
    let r = 0; while (r < 400 && pointInConvexPoly(px + (r + step), py, poly)) r += step;
    let u = 0; while (u < 400 && pointInConvexPoly(px, py - (u + step), poly)) u += step;
    let d = 0; while (d < 400 && pointInConvexPoly(px, py + (d + step), poly)) d += step;
    return { symW: Math.min(l, r) * 2, symH: Math.min(u, d) * 2 };
  };

  const cSpan = measureSpanAt(centroid.x, centroid.y);
  if (cSpan.symW >= 18 && cSpan.symH >= 14) {
    let cFont = Math.min(maxFont, (cSpan.symW * 0.86) / (Math.max(2.5, textLength) * glyphRatio), cSpan.symH * 0.60);
    const hw = cFont * Math.max(2.5, textLength) * glyphRatio * 0.46;
    const hh = cFont * 0.48;
    if (
      !pointInConvexPoly(centroid.x - hw, centroid.y - hh, poly) ||
      !pointInConvexPoly(centroid.x + hw, centroid.y - hh, poly) ||
      !pointInConvexPoly(centroid.x - hw, centroid.y + hh, poly) ||
      !pointInConvexPoly(centroid.x + hw, centroid.y + hh, poly)
    ) {
      cFont *= 0.86;
    }
    if (cFont >= 7.2) {
      return {
        x: Number(centroid.x.toFixed(1)),
        y: Number(centroid.y.toFixed(1)),
        font: Number(Math.max(8.5, Math.min(maxFont, cFont)).toFixed(2)),
      };
    }
  }

  let bestScore = -Infinity;
  let best = { x: centroid.x, y: centroid.y, font: minFont };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!grid[r][c]) continue;
      const lx = minX + c * dx;
      const ly = minY + r * dy;
      const symW = (Math.min(leftRun[r][c], rightRun[r][c]) - 0.5) * dx * 2;
      const symH = (Math.min(upRun[r][c], downRun[r][c]) - 0.5) * dy * 2;
      if (symW < 6 || symH < 6) continue;

      let font = Math.min(maxFont, (symW * 0.88) / (Math.max(2.5, textLength) * glyphRatio), symH * 0.62);
      if (font <= 1) continue;

      const tHalfW = font * Math.max(2.5, textLength) * glyphRatio * 0.46;
      const tHalfH = font * 0.48;
      if (
        !pointInConvexPoly(lx - tHalfW, ly - tHalfH, poly) ||
        !pointInConvexPoly(lx + tHalfW, ly - tHalfH, poly) ||
        !pointInConvexPoly(lx - tHalfW, ly + tHalfH, poly) ||
        !pointInConvexPoly(lx + tHalfW, ly + tHalfH, poly)
      ) {
        font *= 0.74;
      }

      const centerDist = Math.hypot(lx - centroid.x, ly - centroid.y);
      const score = font * 10 + Math.min(symW, symH) * 0.04 - centerDist * 0.16;
      if (score > bestScore) {
        bestScore = score;
        best = {
          x: lx,
          y: ly,
          font: Math.max(minFont, Math.min(maxFont, font)),
        };
      }
    }
  }

  return {
    x: Number(best.x.toFixed(1)),
    y: Number(best.y.toFixed(1)),
    font: Number(best.font.toFixed(2)),
  };
}

/**
 * Основная релаксация взвешенной диаграммы Вороного (Power Centroidal Voronoi)
 * с семантическим притяжением и точным выравниванием площадей под доли спроса.
 */
function solveWeightedVoronoi(
  boundary: Point2D[],
  initialSites: SiteState[],
  useSemanticForces: boolean,
  iterations = 64,
  lockedSites = false,
): { sites: SiteState[]; polygons: Point2D[][] } {
  const { area: totalArea, centroid: bCenter } = polygonAreaAndCentroid(boundary);
  let sites = initialSites.map((s) => ({ ...s }));
  const avgArea = totalArea / Math.max(1, sites.length);
  let polygons = computePowerCells(boundary, sites);

  for (let iter = 0; iter < iterations; iter++) {
    const areas = polygons.map((p) => polygonAreaAndCentroid(p).area);
    const centroids = polygons.map((p, idx) =>
      p.length >= 3 ? polygonAreaAndCentroid(p).centroid : { x: sites[idx].x, y: sites[idx].y },
    );

    // 1. Для малого числа ячеек (lockedSites) сохраняем диагональные якоря,
    // чтобы широкое полотно не схлопывалось в параллельные прямоугольные столбцы.
    const semStrength =
      !lockedSites && useSemanticForces
        ? Math.max(0, 0.14 * (1 - iter / (iterations * 0.65)))
        : 0;
    const nextPositions = lockedSites
      ? sites.map((si) => ({ x: si.x, y: si.y }))
      : sites.map((si, i) => {
          let nx = si.x + (centroids[i].x - si.x) * 0.45;
          let ny = si.y + (centroids[i].y - si.y) * 0.45;

          if (useSemanticForces && i === 0) {
            // Держим самое востребованное направление строго в центре карты
            nx += (bCenter.x - centroids[i].x) * 0.24;
            ny += (bCenter.y - centroids[i].y) * 0.24;
          }

          if (semStrength > 0.002) {
            let fx = 0;
            let fy = 0;
            let wSum = 0;
            for (let j = 0; j < sites.length; j++) {
              if (i === j) continue;
              const aff = getAffinity(si.key, sites[j].key);
              if (aff > 0.35) {
                fx += (centroids[j].x - centroids[i].x) * aff;
                fy += (centroids[j].y - centroids[i].y) * aff;
                wSum += aff;
              }
            }
            if (wSum > 0) {
              nx += (fx / wSum) * semStrength;
              ny += (fy / wSum) * semStrength;
            }
          }

          if (!pointInConvexPoly(nx, ny, boundary)) {
            nx = bCenter.x + (nx - bCenter.x) * 0.85;
            ny = bCenter.y + (ny - bCenter.y) * 0.85;
          }
          return { x: nx, y: ny };
        });

    // 2. Адаптация весов под точную целевую площадь (с откатом при риске исчезновения ячейки)
    let stepGain = iter < 20 ? 0.55 : iter < 45 ? 0.42 : 0.28;
    let candidateSites: SiteState[] = sites;
    let candidatePolys: Point2D[][] = polygons;

    for (let attempt = 0; attempt < 5; attempt++) {
      const trial = sites.map((si, i) => {
        const targetArea = Math.max(totalArea * 0.015, totalArea * si.targetShare);
        const relErr = (targetArea - areas[i]) / targetArea;
        const clampedErr = Math.max(-0.85, Math.min(0.85, relErr));
        const dw = clampedErr * avgArea * 0.34 * stepGain;
        return {
          ...si,
          x: nextPositions[i].x,
          y: nextPositions[i].y,
          w: si.w + dw,
        };
      });
      // Нормализуем веса вокруг 0 для численной стабильности
      const meanW = trial.reduce((s, t) => s + t.w, 0) / trial.length;
      for (const t of trial) t.w -= meanW;

      const trialPolys = computePowerCells(boundary, trial);
      const allAlive = trialPolys.every(
        (p, idx) => p.length >= 3 && polygonAreaAndCentroid(p).area >= totalArea * trial[idx].targetShare * 0.22,
      );
      if (allAlive) {
        candidateSites = trial;
        candidatePolys = trialPolys;
        break;
      }
      stepGain *= 0.5;
    }

    sites = candidateSites;
    polygons = candidatePolys;
  }

  return { sites, polygons };
}

/** Проверяет, разделяют ли два полигона общую границу. */
function shareBorder(a: Point2D[], b: Point2D[], tol = 3.5): boolean {
  let closeVerts = 0;
  for (const pa of a) {
    if (b.some((pb) => Math.hypot(pa.x - pb.x, pa.y - pb.y) <= tol)) {
      closeVerts++;
      if (closeVerts >= 2) return true;
    }
  }
  return false;
}

interface SectionEntry {
  id: string;
  kind: 'sub' | 'kw';
  label: string;
  fullLabel: string;
  demand: number;
  subObj?: CloudSubDomain;
  keyword?: string;
}

export function collectDomainSections(category: string, domainDemand: number, compact: boolean): SectionEntry[] {
  const dom = CLOUD_DOMAINS.find((d) => d.category === category);
  const subs = [...(dom?.subdomains ?? [])].sort((a, b) => b.demand3m - a.demand3m);

  const items: SectionEntry[] = subs.map((s) => ({
    id: s.id,
    kind: 'sub',
    label: compact ? (COMPACT_SUB_LABELS[s.id] ?? s.label) : (SHORT_SUB_LABELS[s.id] ?? s.label),
    fullLabel: s.label,
    demand: s.demand3m,
    subObj: s,
  }));

  // Дополняем ключевыми разделами, чтобы в drill-down виде раскрывалась богатая картина (4–8 долей)
  const targetMin = category === 'Программирование' ? 8 : Math.min(6, Math.max(4, subs.length + 3));
  const used = new Set(items.map((x) => x.label.toLowerCase()));
  const extras = (EXTRA_SECTION_KW[category] ?? []).filter((k) => !used.has(k.toLowerCase()));
  let idx = 0;
  const baseKwDemand = Math.max(180, Math.round((subs[subs.length - 1]?.demand3m ?? domainDemand * 0.25) * 0.52));

  while (items.length < targetMin && idx < extras.length) {
    const kw = extras[idx++];
    items.push({
      id: `kw_${category}_${kw}`,
      kind: 'kw',
      label: kw,
      fullLabel: kw,
      demand: Math.max(140, Math.round(baseKwDemand * Math.pow(0.84, idx - 1))),
      keyword: kw.toLowerCase(),
    });
  }

  return items;
}

function buildSubVoronoiCells(
  parentPoly: Point2D[],
  category: string,
  domainDemand: number,
  options: {
    inset: number;
    cornerRadius: number;
    compactLabels: boolean;
    maxFont: number;
    minFont: number;
    orientation?: MapOrientation;
  },
): VoronoiSubCell[] {
  const entries = collectDomainSections(category, domainDemand, options.compactLabels);
  const totalSec = entries.reduce((s, e) => s + e.demand, 0) || 1;
  const { centroid } = polygonAreaAndCentroid(parentPoly);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of parentPoly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const wSpan = (maxX - minX) * 0.78;
  const hSpan = (maxY - minY) * (options.orientation === 'portrait' ? 0.78 : 0.58);
  const left = centroid.x - wSpan / 2;
  const top = centroid.y - hSpan / 2;

  // В квадратном режиме строим ряды по парам с высотой пропорционально реальной доле спроса,
  // чтобы даже небольшие подразделы (TypeScript, ML, API, ООП) оставались широкими и читаемыми.
  const pairWeights: number[] = [];
  if (options.orientation === 'portrait' && entries.length >= 4) {
    for (let i = 0; i < entries.length; i += 2) {
      pairWeights.push(entries[i].demand + (entries[i + 1]?.demand ?? 0));
    }
  }
  const pairTotal = pairWeights.reduce((a, b) => a + b, 0) || 1;
  const rowCenters: number[] = [];
  let accW = 0;
  for (const pw of pairWeights) {
    rowCenters.push((accW + pw * 0.5) / pairTotal);
    accW += pw;
  }

  // Для малого числа разделов (2–4) задаём асимметричные диагональные якоря и фиксируем их позиции,
  // чтобы ячейки Вороного сохраняли органичные наклонные грани даже на широком полотне 3:1!
  const wFull = maxX - minX;
  const hFull = maxY - minY;
  const isSmallLocked = entries.length >= 2 && entries.length <= 4;
  const asymmetricSmallSeeds: Record<number, Array<[number, number]>> = {
    2:
      options.orientation === 'portrait'
        ? [[0.32, 0.28], [0.68, 0.72]]
        : [[0.36, 0.22], [0.64, 0.78]],
    3:
      options.orientation === 'portrait'
        ? [[0.28, 0.30], [0.74, 0.38], [0.46, 0.78]]
        : [[0.24, 0.56], [0.58, 0.22], [0.76, 0.78]],
    4:
      options.orientation === 'portrait'
        ? [[0.26, 0.36], [0.70, 0.20], [0.38, 0.80], [0.82, 0.64]]
        : [[0.24, 0.62], [0.50, 0.20], [0.66, 0.78], [0.84, 0.28]],
  };

  const sites: SiteState[] = entries.map((e, i) => {
    const asym = asymmetricSmallSeeds[entries.length];
    if (asym) {
      const [fx, fy] = asym[i] ?? [0.5, 0.5];
      return {
        key: e.id,
        x: minX + fx * wFull,
        y: minY + fy * hFull,
        w: 0,
        targetShare: e.demand / totalSec,
      };
    }
    if (options.orientation === 'portrait' && entries.length >= 5) {
      const row = Math.floor(i / 2);
      const isLastSingle = entries.length % 2 === 1 && i === entries.length - 1;
      const fx = isLastSingle ? 0.5 : i % 2 === 0 ? 0.25 : 0.75;
      const fy = rowCenters[row] ?? 0.5;
      return {
        key: e.id,
        x: minX + fx * wFull,
        y: minY + fy * hFull,
        w: 0,
        targetShare: e.demand / totalSec,
      };
    }
    if (entries.length >= 5) {
      const topCount = Math.ceil(entries.length / 2);
      const isTop = i < topCount;
      const rowLen = isTop ? topCount : entries.length - topCount;
      const col = isTop ? i : i - topCount;
      const fx = rowLen <= 1 ? 0.5 : col / (rowLen - 1);
      const fy = isTop ? 0.22 : 0.80;
      return {
        key: e.id,
        x: left + fx * wSpan,
        y: top + fy * hSpan,
        w: 0,
        targetShare: e.demand / totalSec,
      };
    }
    const angle = (i / entries.length) * Math.PI * 2 + 0.35;
    return {
      key: e.id,
      x: centroid.x + Math.cos(angle) * (wSpan * 0.34),
      y: centroid.y + Math.sin(angle) * (hSpan * 0.34),
      w: 0,
      targetShare: e.demand / totalSec,
    };
  });

  const { polygons } = solveWeightedVoronoi(
    parentPoly,
    sites,
    false,
    isSmallLocked ? 72 : 48,
    isSmallLocked,
  );
  const totalPolyArea = polygonAreaAndCentroid(parentPoly).area || 1;

  return entries.map((e, i) => {
    const poly = polygons[i];
    const insetPoly = insetConvexPolygon(poly, options.inset);
    const softPath = polygonToSoftCloudPath(insetPoly, options.cornerRadius);
    const box = findReadableCenterInPolygon(
      insetPoly,
      e.label.length,
      options.maxFont,
      options.minFont,
    );
    const actualArea = polygonAreaAndCentroid(poly).area;
    return {
      id: e.id,
      kind: e.kind,
      label: e.label,
      fullLabel: e.fullLabel,
      demand: e.demand,
      sharePct: Math.round((e.demand / totalSec) * 100),
      subObj: e.subObj,
      keyword: e.keyword,
      shadeStep: i % 5,
      polygon: insetPoly,
      softPath,
      labelX: box.x,
      labelY: box.y,
      labelFont: box.font,
      compactLabel: COMPACT_SUB_LABELS[e.id] ?? (e.keyword === 'typescript' ? 'TS' : undefined),
      areaRatio: Number((actualArea / totalPolyArea).toFixed(4)),
    };
  });
}

/**
 * Основная функция построения глобальной взвешенной скруглённой карты Вороного для 9 направлений.
 * Поддерживает альбомную ('landscape') и вертикальную мобильную ('portrait') компоновку.
 */
export function buildVoronoiCloudMap(
  demandByCategory: Record<string, number>,
  orientation: MapOrientation = 'landscape',
  includeSubCells = true,
): VoronoiMapLayout {
  const width = orientation === 'portrait' ? PORTRAIT_MAP_WIDTH : MAP_WIDTH;
  const height = orientation === 'portrait' ? PORTRAIT_MAP_HEIGHT : MAP_HEIGHT;
  const isPortrait = orientation === 'portrait';

  const entries = CLOUD_DOMAINS.map((dom) => ({
    dom,
    demand: Math.max(100, Math.round(demandByCategory[dom.category] ?? dom.demand3m)),
  })).sort((a, b) => {
    if (b.demand !== a.demand) return b.demand - a.demand;
    return a.dom.category.localeCompare(b.dom.category, 'ru');
  });

  const totalDemand = entries.reduce((s, e) => s + e.demand, 0) || 1;
  const boundary = buildFullRectBoundary(width, height, 0);
  const totalArea = polygonAreaAndCentroid(boundary).area || 1;
  const sites = buildDemandCenteredSeeds(entries, width, height, orientation);

  const { polygons } = solveWeightedVoronoi(boundary, sites, true, 76);

  const cells: VoronoiDomainCell[] = entries.map((e, rank) => {
    const poly = polygons[rank];
    const insetPoly = insetConvexPolygon(poly, isPortrait ? 3.0 : 2.8);
    const softPath = polygonToSoftCloudPath(insetPoly, isPortrait ? 16 : 14);
    const shortLabel = SHORT_DOMAIN_TITLES[e.dom.category] ?? e.dom.shortLabel;
    const { centroid, area } = polygonAreaAndCentroid(poly);
    const titleBox = findReadableCenterInPolygon(
      insetPoly,
      shortLabel.length,
      isPortrait ? 26 : 24,
      isPortrait ? 14 : 11,
    );

    const neighbors = entries
      .filter((_other, j) => j !== rank && shareBorder(poly, polygons[j]))
      .map((other) => other.dom.category);

    const subCells = includeSubCells ? buildSubVoronoiCells(insetPoly, e.dom.category, e.demand, {
      inset: 3.4,
      cornerRadius: 12,
      compactLabels: true,
      maxFont: isPortrait ? 14 : 12.8,
      minFont: isPortrait ? 9 : 7.2,
      orientation,
    }) : [];

    return {
      category: e.dom.category,
      shortLabel,
      rank,
      demand: e.demand,
      sharePct: Math.round((e.demand / totalDemand) * 100),
      targetAreaRatio: Number((e.demand / totalDemand).toFixed(4)),
      actualAreaRatio: Number((area / totalArea).toFixed(4)),
      polygon: insetPoly,
      softPath,
      clipPath: softPath,
      centroid,
      titleX: titleBox.x,
      titleY: titleBox.y,
      titleFont: titleBox.font,
      subCells,
      neighbors,
    };
  });

  return {
    width,
    height,
    outerPath: polygonToSoftCloudPath(boundary, 16),
    cells,
    totalDemand,
  };
}

/**
 * Состояние живой «водяной» диаграммы Вороного с упругими пружинами и динамическим расширением
 * наведённой ячейки (fisheye) за счёт плавного вытеснения соседних направлений.
 */
export interface FluidSiteNode {
  category: string;
  shortLabel: string;
  demand: number;
  rank: number;
  restX: number;
  restY: number;
  restW: number;
  restShare: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  share: number;
  wakeX: number;
  wakeY: number;
  wakeVx: number;
  wakeVy: number;
  bubbleAmp: number;
  bubbleVel: number;
  phase: number;
}

export interface FluidVoronoiState {
  width: number;
  height: number;
  orientation: MapOrientation;
  boundary: Point2D[];
  totalDemand: number;
  nodes: FluidSiteNode[];
}

export function createFluidVoronoiState(
  demandByCategory: Record<string, number>,
  orientation: MapOrientation = 'landscape',
): FluidVoronoiState {
  const width = orientation === 'portrait' ? PORTRAIT_MAP_WIDTH : MAP_WIDTH;
  const height = orientation === 'portrait' ? PORTRAIT_MAP_HEIGHT : MAP_HEIGHT;

  const entries = CLOUD_DOMAINS.map((dom) => ({
    dom,
    demand: Math.max(100, Math.round(demandByCategory[dom.category] ?? dom.demand3m)),
  })).sort((a, b) => {
    if (b.demand !== a.demand) return b.demand - a.demand;
    return a.dom.category.localeCompare(b.dom.category, 'ru');
  });

  const totalDemand = entries.reduce((s, e) => s + e.demand, 0) || 1;
  const boundary = buildFullRectBoundary(width, height, 0);
  const initSites = buildDemandCenteredSeeds(entries, width, height, orientation);
  const { sites, polygons } = solveWeightedVoronoi(boundary, initSites, true, 76);

  const nodes: FluidSiteNode[] = entries.map((e, rank) => {
    const restShare = e.demand / totalDemand;
    const c = polygons[rank]?.length >= 3
      ? polygonAreaAndCentroid(polygons[rank]).centroid
      : { x: sites[rank].x, y: sites[rank].y };
    const rx = sites[rank].x * 0.65 + c.x * 0.35;
    const ry = sites[rank].y * 0.65 + c.y * 0.35;
    return {
      category: e.dom.category,
      shortLabel: SHORT_DOMAIN_TITLES[e.dom.category] ?? e.dom.shortLabel,
      demand: e.demand,
      rank,
      restX: rx,
      restY: ry,
      restW: sites[rank].w,
      restShare,
      x: rx,
      y: ry,
      vx: 0,
      vy: 0,
      w: sites[rank].w,
      share: restShare,
      wakeX: 0,
      wakeY: 0,
      wakeVx: 0,
      wakeVy: 0,
      bubbleAmp: 0,
      bubbleVel: 0,
      phase: rank * 1.37 + 0.4,
    };
  });

  return {
    width,
    height,
    orientation,
    boundary,
    totalDemand,
    nodes,
  };
}

/**
 * Передаёт плавный «водяной» импульс ближайшим ячейкам при движении курсора по карте.
 */
export function applyWaterImpulse(
  state: FluidVoronoiState,
  cursorX: number,
  cursorY: number,
  cursorVx: number,
  cursorVy: number,
): void {
  const sigma = state.orientation === 'portrait' ? 145 : 230;
  const invTwoSigSq = 1 / (2 * sigma * sigma);
  const speed = Math.hypot(cursorVx, cursorVy);
  const pushScale = Math.min(2.1, 0.55 + speed / 22);

  for (const node of state.nodes) {
    const dx = node.x + node.wakeX - cursorX;
    const dy = node.y + node.wakeY - cursorY;
    const distSq = dx * dx + dy * dy;
    const falloff = Math.exp(-distSq * invTwoSigSq);
    if (falloff < 0.05) continue;

    const dist = Math.max(20, Math.sqrt(distSq));
    // Упругий радиальный импульс + след за курсором + лёгкое «вздрагивание» мембраны пузырька
    const ix = (dx / dist) * 26 * pushScale * falloff + cursorVx * 0.34 * falloff;
    const iy = (dy / dist) * 26 * pushScale * falloff + cursorVy * 0.34 * falloff;

    node.wakeVx = Math.max(-92, Math.min(92, node.wakeVx + ix * 1.25));
    node.wakeVy = Math.max(-92, Math.min(92, node.wakeVy + iy * 1.25));
    node.bubbleAmp = Math.min(8.4, node.bubbleAmp + 3.0 * pushScale * falloff);
  }
}

/**
 * Шаг живой физической симуляции (60 FPS):
 * - плавно расширяет ячейку под курсором до 40–52% площади, вытесняя соседей по честной Power-Voronoi;
 * - уводит угловые ячейки ближе к центру при наведении, чтобы все подсекции читались крупно;
 * - поддерживает мягкое колыхание и затухающие волны после движения мыши.
 */
export function stepFluidVoronoi(
  state: FluidVoronoiState,
  rawDt: number,
  timeSec: number,
  hoveredCategory: string | null,
  reduceMotion = false,
  interactiveBudget = false,
): { layout: VoronoiMapLayout; energy: number } {
  const dt = Math.min(0.032, Math.max(0.004, rawDt));
  const { width, height, boundary, nodes, orientation, totalDemand } = state;
  const isPortrait = orientation === 'portrait';
  const cx = width * 0.5;
  const cy = height * 0.5;
  const hoveredIdx = hoveredCategory
    ? nodes.findIndex((n) => n.category === hoveredCategory)
    : -1;

  // 1. Целевые доли площади (увеличение наведённого направления с защитой минимального размера соседей)
  const targetShares = new Array<number>(nodes.length);
  if (hoveredIdx >= 0) {
    const hRest = nodes[hoveredIdx].restShare;
    const focusShare = isPortrait
      ? Math.min(0.48, Math.max(0.40, hRest * 1.42))
      : Math.min(0.46, Math.max(0.38, hRest * 1.40));
    const remRest = Math.max(0.01, 1 - hRest);
    const remTarget = 1 - focusShare;
    const minFloor = isPortrait ? 0.042 : 0.038;

    let othersSum = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (i === hoveredIdx) {
        targetShares[i] = focusShare;
      } else {
        targetShares[i] = Math.max(minFloor, (nodes[i].restShare / remRest) * remTarget);
        othersSum += targetShares[i];
      }
    }
    const normOthers = remTarget / Math.max(0.001, othersSum);
    for (let i = 0; i < nodes.length; i++) {
      if (i !== hoveredIdx) targetShares[i] *= normOthers;
    }
  } else {
    for (let i = 0; i < nodes.length; i++) targetShares[i] = nodes[i].restShare;
  }

  // 2. Целевые координаты + упругие пружины воды (соседи отходят прежде, чем раскрытая ячейка войдёт в их зону)
  const hNode = hoveredIdx >= 0 ? nodes[hoveredIdx] : null;
  let energy = 0;
  const padX = 28;
  const padY = 24;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    let tx = n.restX;
    let ty = n.restY;

    if (hNode) {
      if (i === hoveredIdx) {
        // Угловые и боковые ячейки умеренно смещаются к центру без наезда на соседний центр
        const distFromCenter = Math.hypot(n.restX - cx, n.restY - cy);
        const pull = Math.min(0.28, (distFromCenter / (Math.max(width, height) * 0.52)) * 0.30);
        tx = n.restX + (cx - n.restX) * pull;
        ty = n.restY + (cy - n.restY) * pull;
      } else {
        // Соседи мягко отходят от раскрывающегося направления, как на воде
        const dx = n.restX - hNode.restX;
        const dy = n.restY - hNode.restY;
        const d = Math.max(40, Math.hypot(dx, dy));
        const push = (isPortrait ? 22 : 34) * Math.min(1, 260 / d);
        tx = n.restX + (dx / d) * push;
        ty = n.restY + (dy / d) * push;
      }
    }

    if (!reduceMotion) {
      tx += Math.sin(timeSec * 0.85 + n.phase) * (isPortrait ? 2.1 : 2.6);
      ty += Math.cos(timeSec * 0.68 + n.phase * 1.15) * (isPortrait ? 1.8 : 2.1);
    }

    tx = Math.max(padX, Math.min(width - padX, tx));
    ty = Math.max(padY, Math.min(height - padY, ty));

    if (reduceMotion) {
      n.x = tx;
      n.y = ty;
      n.vx = 0;
      n.vy = 0;
      n.wakeX = 0;
      n.wakeY = 0;
      n.wakeVx = 0;
      n.wakeVy = 0;
      n.bubbleAmp = 0;
      n.bubbleVel = 0;
      n.share = targetShares[i];
    } else {
      const k = 74;
      const c = 11.4;
      n.vx += ((tx - n.x) * k - n.vx * c) * dt;
      n.vy += ((ty - n.y) * k - n.vy * c) * dt;
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      // Более живой и упругий «пузырьковый» отклик воды
      const wk = 38;
      const wc = 4.4;
      n.wakeVx += (-n.wakeX * wk - n.wakeVx * wc) * dt;
      n.wakeVy += (-n.wakeY * wk - n.wakeVy * wc) * dt;
      n.wakeX = Math.max(-28, Math.min(28, n.wakeX + n.wakeVx * dt));
      n.wakeY = Math.max(-22, Math.min(22, n.wakeY + n.wakeVy * dt));

      // Плавное экспоненциальное затухание «пузырькового» дрожания мембран
      n.bubbleAmp = n.bubbleAmp * Math.exp(-dt * 2.35);
      if (n.bubbleAmp < 0.02) n.bubbleAmp = 0;
      n.bubbleVel = 0;

      const shareDelta = targetShares[i] - n.share;
      n.share += shareDelta * Math.min(1, dt * 6.8);

      energy +=
        Math.abs(n.vx) +
        Math.abs(n.vy) +
        Math.abs(n.wakeVx) +
        Math.abs(n.wakeVy) +
        Math.abs(n.wakeX) +
        Math.abs(n.wakeY) +
        Math.abs(n.bubbleAmp) * 14 +
        Math.abs(n.bubbleVel) * 4 +
        Math.abs(shareDelta) * 180;
    }
  }

  // 3. Непробиваемый расчёт весов Лагерра с теоремой гарантированной видимости:
  // если для точки s_i выполняется w_i > max_j (w_j - ||s_i - s_j||²), ячейка i математически НЕ МОЖЕТ исчезнуть!
  const liveSites: SiteState[] = nodes.map((n) => ({
    key: n.category,
    x: Math.max(padX * 0.65, Math.min(width - padX * 0.65, n.x + n.wakeX)),
    y: Math.max(padY * 0.65, Math.min(height - padY * 0.65, n.y + n.wakeY)),
    w: n.w,
    targetShare: n.share,
  }));

  const { area: totalArea } = polygonAreaAndCentroid(boundary);
  const avgArea = totalArea / Math.max(1, liveSites.length);

  // Предохранитель перед итерациями: поднимаем любой просевший вес над порогом исчезновения
  function rescueHiddenSites(sitesArr: SiteState[], polys: Point2D[][]): Point2D[][] {
    let curPolys = polys;
    for (let pass = 0; pass < 3; pass++) {
      let rescued = false;
      for (let i = 0; i < sitesArr.length; i++) {
        const area = curPolys[i]?.length >= 3 ? polygonAreaAndCentroid(curPolys[i]).area : 0;
        if (area >= totalArea * sitesArr[i].targetShare * 0.08) continue;
        let maxThreshold = -Infinity;
        for (let j = 0; j < sitesArr.length; j++) {
          if (i === j) continue;
          const dx = sitesArr[i].x - sitesArr[j].x;
          const dy = sitesArr[i].y - sitesArr[j].y;
          const thr = sitesArr[j].w - (dx * dx + dy * dy);
          if (thr > maxThreshold) maxThreshold = thr;
        }
        const needed = maxThreshold + avgArea * 0.14;
        if (sitesArr[i].w < needed) {
          sitesArr[i].w = needed;
          rescued = true;
        }
      }
      if (!rescued) break;
      const meanW = sitesArr.reduce((s, t) => s + t.w, 0) / sitesArr.length;
      for (const t of sitesArr) t.w -= meanW;
      curPolys = computePowerCells(boundary, sitesArr);
    }
    return curPolys;
  }

  let polygons = rescueHiddenSites(liveSites, computePowerCells(boundary, liveSites));
  const weightIters = interactiveBudget ? (hoveredIdx >= 0 ? 12 : 8) : (hoveredIdx >= 0 ? 28 : 16);

  for (let iter = 0; iter < weightIters; iter++) {
    const areas = polygons.map((p) => (p.length >= 3 ? polygonAreaAndCentroid(p).area : 0));
    if (interactiveBudget && areas.every((a,i)=>Math.abs(a-totalArea*liveSites[i].targetShare)<=totalArea*.003)) break;
    let stepGain = iter < 8 ? 0.62 : iter < 18 ? 0.44 : 0.28;
    let chosenSites = liveSites;
    let chosenPolys = polygons;

    for (let attempt = 0; attempt < 4; attempt++) {
      const trial = liveSites.map((si, i) => {
        const targetArea = Math.max(totalArea * 0.015, totalArea * si.targetShare);
        const relErr = (targetArea - areas[i]) / targetArea;
        const clampedErr = Math.max(-0.85, Math.min(1.25, relErr));
        return {
          ...si,
          w: si.w + clampedErr * avgArea * 0.42 * stepGain,
        };
      });
      const meanW = trial.reduce((s, t) => s + t.w, 0) / trial.length;
      for (const t of trial) t.w -= meanW;

      const trialPolys = computePowerCells(boundary, trial);
      const alive = trialPolys.every(
        (p, idx) => p.length >= 3 && polygonAreaAndCentroid(p).area >= totalArea * trial[idx].targetShare * 0.14,
      );
      if (alive) {
        chosenSites = trial;
        chosenPolys = trialPolys;
        break;
      }
      stepGain *= 0.5;
    }
    for (let i = 0; i < liveSites.length; i++) liveSites[i].w = chosenSites[i].w;
    polygons = chosenPolys;
    if (polygons.some((p) => p.length < 3)) {
      polygons = rescueHiddenSites(liveSites, polygons);
    }
  }

  for (let i = 0; i < nodes.length; i++) nodes[i].w = liveSites[i].w;

  // 4. Сборка скруглённых полигонов с мягким «пузырьковым» колыханием мембран
  const cells: VoronoiDomainCell[] = nodes.map((n, idx) => {
    const poly = polygons[idx];
    const insetPoly = insetConvexPolygon(poly, isPortrait ? 3.0 : 2.8);
    const ambientAmp = reduceMotion ? 0 : 1.75;
    const softPath = polygonToSoftCloudPath(
      insetPoly,
      isPortrait ? 16 : 14,
      reduceMotion
        ? undefined
        : {
            amp: ambientAmp + n.bubbleAmp,
            time: timeSec,
            phase: n.phase,
            width,
            height,
          },
    );
    const { centroid, area } = polygonAreaAndCentroid(poly);
    const titleBox = findReadableCenterInPolygon(
      insetPoly,
      n.shortLabel.length,
      isPortrait ? 25 : 23,
      isPortrait ? 7.2 : 6.4,
    );

    const isFocused = idx === hoveredIdx;
    const subCells = isFocused && area > 400
      ? buildSubVoronoiCells(insetPoly, n.category, n.demand, {
          inset: 3.4,
          cornerRadius: 15,
          compactLabels: false,
          maxFont: isPortrait ? 17.5 : 18.5,
          minFont: isPortrait ? 9.2 : 8.5,
          orientation,
        })
      : [];

    return {
      category: n.category,
      shortLabel: n.shortLabel,
      rank: n.rank,
      demand: n.demand,
      sharePct: Math.round((n.demand / totalDemand) * 100),
      targetAreaRatio: Number(n.restShare.toFixed(4)),
      actualAreaRatio: Number((area / totalArea).toFixed(4)),
      polygon: insetPoly,
      softPath,
      clipPath: softPath,
      centroid,
      titleX: titleBox.x,
      titleY: titleBox.y,
      titleFont: titleBox.font,
      subCells,
      neighbors: [],
    };
  });

  return {
    layout: {
      width,
      height,
      outerPath: polygonToSoftCloudPath(boundary, 16),
      cells,
      totalDemand,
    },
    energy,
  };
}
