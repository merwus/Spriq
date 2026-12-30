/**
 * Детерминированный алгоритм плотной упаковки карты облаков (без случайного перемешивания).
 *
 * Шаги алгоритма:
 * 1. Ранжирование всех направлений по востребованности за 90 дней (убывание, при равенстве — по алфавиту).
 * 2. Пропорциональный масштаб scale = clamp(0.96, 2.22, 2.15 * (demand / maxDemand)^0.36)
 *    и подбор формы из библиотеки 14 пышных облаков по числу разделов и спросу.
 * 3. Посадка по золотой спирали (θ = k * 137.508°) с горизонтальным коэффициентом 1.56:1:
 *    каждое следующее облако притягивается вплотную к уже размещённым до перекрытия ~20–34 px
 *    (ноль пустого пространства между облаками!).
 * 4. Строгий порядок глубины zOrder: самые востребованные направления впереди, компактные — позади.
 * 5. Детекция перекрытия (occlusion pass): любая округлая доля, перекрытая впереди стоящим облаком
 *    более чем наполовину (≥ 50%), помечается occluded = true — она остаётся ПУСТОЙ и НЕКЛИКАБЕЛЬНОЙ.
 *    Заголовок облака и подписи частично видимых долей смещаются в центр их открытой видимой области.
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
  /** Координаты в локальной системе облака (200 × 116). */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Доля площади, перекрытая облаками с большим zOrder (0..1). */
  occludedFraction: number;
  /** true, если округлость перекрыта — остаётся пустой и некликабельной. */
  occluded: boolean;
  /** Центр подписи в локальных координатах (смещён в открытую видимую часть). */
  labelX: number;
  labelY: number;
  /** Эффективный вес видимой площади (крупным видимым долям — главные разделы). */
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
  /** Центр локального прямоугольника 200 × 116 в мировых координатах SVG. */
  worldCx: number;
  worldCy: number;
  /** Порядок отрисовки (больше = ближе к зрителю). */
  zOrder: number;
  pattern: CloudPattern;
  puffs: CloudPuffGeometry[];
  /** Позиция заголовка направления в локальных координатах (центр открытой части облака). */
  titleX: number;
  titleY: number;
  titleMaxW: number;
  /** Назначения только для НЕперекрытых видимых долей. */
  assignments: PuffSectionAssignment[];
  visibleCount: number;
  occludedCount: number;
  /** Сколько соседних облаков касается / перекрывает данное облако. */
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
  'Иностранные языки': ['CEFR', 'Слова', 'Речь', 'Аудио', 'B1–B2', 'A0–A2'],
  'Бизнес и финансы': ['KPI', 'Акции', 'Налоги', 'Риск', 'Рынок', 'Доход'],
  'Математика и наука': ['Стат.', 'Логика', 'Химия', 'Био', 'Предел'],
  'Подготовка к экзаменам': ['ФИПИ', 'Тесты', 'Баллы', 'Эссе', 'Темы'],
  'История и гуманитарные': ['Даты', 'Культ.', 'СССР', 'Войны', 'Эпохи'],
  'Личная эффективность': ['Фокус', 'SM-2', 'Цели', 'Ритм', 'План'],
  'Дизайн и творчество': ['Figma', 'Цвет', 'Сетка', 'Шрифт'],
  'Медицина и здоровье': ['Сон', 'Питание', 'Био', 'Псих.'],
};

const GOLDEN_ANGLE = 2.399963229728653; // ~137.508°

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
    const ecx = tx + p.cx * cloud.scale;
    const ecy = ty + p.cy * cloud.scale;
    const erx = p.rx * cloud.scale;
    const ery = p.ry * cloud.scale;
    if (ellipseContains(wx, wy, ecx, ecy, erx, ery, expandPx)) return true;
  }
  return false;
}

/** Расчёт максимального перекрытия (в px) и числа касающихся соседей для пары облаков. */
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

/**
 * Генерирует 13 детерминированных контрольных точек внутри овала (центр + 2 кольца)
 * для точной оценки перекрытия и поиска центра видимой области.
 */
function samplePuffPoints(cx: number, cy: number, rx: number, ry: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [[cx, cy]];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    pts.push([cx + Math.cos(a) * rx * 0.42, cy + Math.sin(a) * ry * 0.42]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    pts.push([cx + Math.cos(a) * rx * 0.68, cy + Math.sin(a) * ry * 0.68]);
  }
  return pts;
}

function estimateOcclusionStats(
  cand: RawPlaced,
  higherClouds: RawPlaced[],
): { occludedPuffs: number; titleCovered: boolean; maxOverlap: number; touches: number } {
  const tx = cand.worldCx - 100 * cand.scale;
  const ty = cand.worldCy - 60 * cand.scale;
  let maxOverlap = -Infinity;
  let touches = 0;
  for (const h of higherClouds) {
    const ov = measureCloudPairOverlap(cand, h);
    if (ov > maxOverlap) maxOverlap = ov;
    if (ov >= 8) touches++;
  }

  let occludedPuffs = 0;
  let visSumX = 0;
  let visSumY = 0;
  let visCount = 0;

  for (const p of cand.pattern.parts) {
    const pts = samplePuffPoints(p.cx, p.cy, p.rx, p.ry);
    let covered = 0;
    for (const [lx, ly] of pts) {
      const wx = tx + lx * cand.scale;
      const wy = ty + ly * cand.scale;
      const hit = higherClouds.some((h) => cloudContainsWorldPoint(wx, wy, h, 2));
      if (hit) covered++;
      else {
        visSumX += wx;
        visSumY += wy;
        visCount++;
      }
    }
    const frac = covered / pts.length;
    const centerHit = higherClouds.some((h) =>
      cloudContainsWorldPoint(tx + p.cx * cand.scale, ty + p.cy * cand.scale, h, 2),
    );
    if (frac >= 0.50 || (centerHit && frac >= 0.35)) occludedPuffs++;
  }

  // Проверяем не только центр, но и всю горизонтальную полосу заголовка,
  // чтобы буквы не задевали край впереди стоящего облака!
  const titleX = visCount > 0 ? visSumX / visCount : cand.worldCx;
  const titleY = visCount > 0 ? visSumY / visCount : cand.worldCy;
  const estHalfW = Math.max(24, cand.shortLabel.length * 4.1) * cand.scale;
  const stripOffsets: Array<[number, number]> = [
    [-estHalfW, -5 * cand.scale],
    [-estHalfW * 0.5, 0],
    [0, 0],
    [estHalfW * 0.5, 0],
    [estHalfW, -5 * cand.scale],
    [-estHalfW, 5 * cand.scale],
    [estHalfW, 5 * cand.scale],
  ];
  const titleStripHit = stripOffsets.some(([dx, dy]) =>
    higherClouds.some((h) => cloudContainsWorldPoint(titleX + dx, titleY + dy, h, 7)),
  );
  const titleCovered =
    visCount < Math.max(10, cand.pattern.parts.length * 4) || titleStripHit;

  return { occludedPuffs, titleCovered, maxOverlap, touches };
}

/**
 * Основная детерминированная функция построения карты облаков.
 * При одинаковом спросе всегда выдаёт идентичную, плотную, гармоничную композицию без зазоров.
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

  // Шаг 1–3: масштаб, подбор формы и плотная упаковка по золотой спирали (без пробелов!)
  const placed: RawPlaced[] = [];

  for (let rank = 0; rank < entries.length; rank++) {
    const { dom, demand } = entries[rank];
    const ratio = demand / maxDemand;
    const scale = Number(Math.max(0.96, Math.min(2.22, 2.16 * Math.pow(ratio, 0.36))).toFixed(3));
    const pattern = selectPatternForDomain(
      rank,
      ratio,
      dom.subdomains.length,
      patternOverrides?.[dom.category],
    );
    const shortLabel = SHORT_DOMAIN_TITLES[dom.category] ?? dom.shortLabel;
    // Более востребованные облака стоят выше по слою (впереди), компактные аккуратно подкладываются сзади.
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

    // Фиксированный набор детерминированных лучей вокруг золотого угла — строгая панорама 1.56 : 1
    const baseAngle = (rank - 1) * GOLDEN_ANGLE - 0.14;
    const candidateAngles = [
      baseAngle,
      baseAngle + 0.34,
      baseAngle - 0.34,
      baseAngle + 0.68,
      baseAngle - 0.68,
    ];

    let bestChoice: { cx: number; cy: number; score: number } | null = null;

    for (const angle of candidateAngles) {
      const ux = Math.cos(angle);
      const uy = Math.sin(angle) * 0.62; // Горизонтально-вытянутое небо

      // Шаг по радиусу от центра наружу: находим ПЕРВУЮ точку, где облако плотно перекрывает соседа,
      // но сохраняет открытым своё название и как минимум половину своих округлых долей!
      let chosenR: number | null = null;
      let chosenStats: ReturnType<typeof estimateOcclusionStats> | null = null;

      for (let r = 80; r <= 560; r += 6) {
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
        const stats = estimateOcclusionStats(cand, placed);

        // Гарантия плотного контакта: если мы уже «оторвались» от соседей, прекращаем поиск
        if (stats.maxOverlap < 14) {
          // Сделаем один шаг назад, чтобы облако точно соприкасалось без зазора
          if (chosenR === null) {
            const backR = Math.max(80, r - 6);
            chosenR = backR;
            chosenStats = estimateOcclusionStats(
              { ...cand, worldCx: ux * backR, worldCy: uy * backR },
              placed,
            );
          }
          break;
        }

        const maxAllowedOccluded = Math.max(
          0,
          Math.floor(pattern.parts.length * 0.35),
        );
        const targetOverlapMax = Math.min(72, 46 * scale);

        if (
          !stats.titleCovered &&
          stats.occludedPuffs <= maxAllowedOccluded &&
          stats.maxOverlap <= targetOverlapMax
        ) {
          chosenR = r;
          chosenStats = stats;
          break;
        }
      }

      if (chosenR !== null && chosenStats !== null) {
        const cx = ux * chosenR;
        const cy = uy * chosenR;
        // Оценка компактности: ближе к центру, горизонтальная гармония, бонус за касание 2+ соседей!
        const distScore = Math.hypot(cx * 0.84, cy * 1.18);
        const touchBonus = Math.min(2, chosenStats.touches) * 34;
        const occPenalty = chosenStats.occludedPuffs * 22;
        const score = distScore - touchBonus + occPenalty;
        if (!bestChoice || score < bestChoice.score) {
          bestChoice = { cx, cy, score };
        }
      }
    }

    const finalPos = bestChoice ?? {
      cx: Math.cos(baseAngle) * 260,
      cy: Math.sin(baseAngle) * 150,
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

  // Шаг 4–5: финальный проход перекрытий, смещение заголовков и назначение разделов только видимым долям!
  const finalClouds: PlacedCloud[] = placed.map((c) => {
    const higher = placed.filter((other) => other.zOrder > c.zOrder);
    const tx = c.worldCx - 100 * c.scale;
    const ty = c.worldCy - 60 * c.scale;
    const neighbors = placed.filter(
      (other) => other.category !== c.category && measureCloudPairOverlap(c, other) >= 8,
    );

    let allVisX = 0;
    let allVisY = 0;
    let allVisN = 0;

    const puffs: CloudPuffGeometry[] = c.pattern.parts.map((p, puffIndex) => {
      const pts = samplePuffPoints(p.cx, p.cy, p.rx, p.ry);
      let covered = 0;
      let visX = 0;
      let visY = 0;
      let visN = 0;

      for (const [lx, ly] of pts) {
        const wx = tx + lx * c.scale;
        const wy = ty + ly * c.scale;
        const isCovered = higher.some((h) => cloudContainsWorldPoint(wx, wy, h, 1.5));
        if (isCovered) covered++;
        else {
          visX += lx;
          visY += ly;
          visN++;
          allVisX += lx;
          allVisY += ly;
          allVisN++;
        }
      }

      const occludedFraction = Number((covered / pts.length).toFixed(3));
      const centerCovered = higher.some((h) =>
        cloudContainsWorldPoint(tx + p.cx * c.scale, ty + p.cy * c.scale, h, 1.5),
      );
      const occluded = occludedFraction >= 0.50 || (centerCovered && occludedFraction >= 0.35);

      // Если доля частично перекрыта, плавно сдвигаем подпись в центр открытой видимой части
      const labelX =
        visN > 0 && occludedFraction > 0.1
          ? Number((p.labelX * 0.3 + (visX / visN) * 0.7).toFixed(1))
          : p.labelX;
      const labelY =
        visN > 0 && occludedFraction > 0.1
          ? Number((p.labelY * 0.3 + (visY / visN) * 0.7).toFixed(1))
          : p.labelY;

      return {
        puffIndex,
        id: p.id,
        cx: p.cx,
        cy: p.cy,
        rx: p.rx,
        ry: p.ry,
        occludedFraction,
        occluded,
        labelX,
        labelY,
        visibleWeight: occluded ? 0 : Number((p.sizeWeight * (1 - occludedFraction)).toFixed(3)),
      };
    });

    // Центрируем заголовок направления по открытой видимой массе облака с запасом от краёв передних облаков
    let titleX =
      allVisN > 0 && higher.length > 0
        ? c.pattern.titleX * 0.2 + (allVisX / allVisN) * 0.8
        : c.pattern.titleX;
    let titleY =
      allVisN > 0 && higher.length > 0
        ? c.pattern.titleY * 0.2 + (allVisY / allVisN) * 0.8 + 1
        : c.pattern.titleY;

    // Небольшой детерминированный сдвиг (до 5 шагов), если край заголовка близок к соседнему переднему облаку
    if (higher.length > 0) {
      const localHalfW = Math.max(22, c.shortLabel.length * 3.8);
      for (let step = 0; step < 6; step++) {
        let pushX = 0;
        let pushY = 0;
        const probes: Array<[number, number]> = [
          [titleX - localHalfW, titleY],
          [titleX + localHalfW, titleY],
          [titleX, titleY - 7],
          [titleX, titleY + 7],
        ];
        for (const [px, py] of probes) {
          const wx = tx + px * c.scale;
          const wy = ty + py * c.scale;
          if (higher.some((h) => cloudContainsWorldPoint(wx, wy, h, 6))) {
            pushX += titleX - px;
            pushY += titleY - py;
          }
        }
        if (pushX === 0 && pushY === 0) break;
        const len = Math.hypot(pushX, pushY) || 1;
        const nx = titleX + (pushX / len) * 3.5;
        const ny = titleY + (pushY / len) * 3.5;
        if (cloudContainsWorldPoint(tx + nx * c.scale, ty + ny * c.scale, c, -4)) {
          titleX = nx;
          titleY = ny;
        } else {
          break;
        }
      }
    }
    titleX = Number(titleX.toFixed(1));
    titleY = Number(titleY.toFixed(1));

    // Назначаем разделы СТРОГО на неперекрытые видимые доли (перекрытые остаются пустыми и некликабельными!)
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

    const visibleCount = puffs.filter((p) => !p.occluded).length;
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

  // Вычисляем точный облегающий viewBox со скромными аккуратными полями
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
  const padX = 28;
  const padY = 24;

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
