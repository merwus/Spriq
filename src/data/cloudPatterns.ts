/**
 * Библиотека из 24 паттернов облаков с разбиением на 3–8 частей
 * (равномерные, асимметричные и с выделенным крупным ядром).
 * Все координаты нормализованы в локальный прямоугольник 200 × 110 (основание y = 110),
 * чтобы любое облако масштабировалось пропорционально востребованности направления.
 */

export type CloudPartCount = 3 | 4 | 5 | 6 | 7 | 8;
export type CloudBalanceKind = 'equal' | 'varied' | 'hero';

export interface CloudPatternPart {
  id: string;
  /** Регион части (обрезается clipPath-контуром всего облака для идеальной посадки). */
  path: string;
  /** Относительный оттенок внутри облака (0 = самый светлый/основной, 1..4 = более глубокий). */
  shadeStep: number;
  /** Безопасный центр для подписи внутри данной части (в координатах 0..200 × 0..110). */
  labelX: number;
  labelY: number;
  /** Безопасная ширина и высота текстового контейнера внутри данной части (в координатах 200×110). */
  boxW: number;
  boxH: number;
  /** Относительный вес площади (крупным подразделам отдаём самые большие части). */
  sizeWeight: number;
}

export interface CloudPattern {
  id: string;
  name: string;
  partCount: CloudPartCount;
  balance: CloudBalanceKind;
  /** Единый непрерывный внешний контур пышного облака с мягким основанием. */
  outlinePath: string;
  /** Внутренние дуги-разделители и складки между клубами облака. */
  seams: string[];
  parts: CloudPatternPart[];
}

interface BillowSpec {
  id: string;
  name: string;
  balance: CloudBalanceKind;
  /** Нормализованные высоты вершин дуг сверху (слева направо), доля от 110. */
  crests: number[];
  /** Доли ширины каждой вертикальной/изогнутой секции (сумма автоматически нормируется). */
  sliceWeights: number[];
  /** Изгиб внутренних швов (px в координатах 200×110) для живого «клубящегося» вида. */
  seamCurve: number;
  /** Если задано — горизонтальное разбиение (верхний ряд + нижнее основание) для 5–8 частей. */
  twoTier?: {
    splitRatio: number; // доля высоты верхнего ряда (0.42..0.54)
    topWeights: number[];
    bottomWeights: number[];
  };
  /** Порядок оттенков для разнообразия соседних частей. */
  shadeOrder?: number[];
}

function sampleCubic(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  steps = 12,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function buildOutlineFromCrests(crests: number[]): {
  outlinePath: string;
  contour: Array<[number, number]>;
} {
  const n = crests.length;
  const xStart = 10;
  const xEnd = 190;
  const yBase = 106;
  const span = xEnd - xStart;
  const step = span / n;
  const rCorner = 16;

  const segs: string[] = [];
  const contour: Array<[number, number]> = [];
  let cur: [number, number] = [xStart + rCorner, yBase];
  segs.push(`M ${cur[0]} ${cur[1]}`);

  const pLeft: [number, number] = [xStart + 1, yBase - crests[0] * 50];
  segs.push(`Q ${xStart - 2} ${yBase} ${pLeft[0]} ${pLeft[1]}`);
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const u = 1 - t;
    const x = u * u * cur[0] + 2 * u * t * (xStart - 2) + t * t * pLeft[0];
    const y = u * u * cur[1] + 2 * u * t * yBase + t * t * pLeft[1];
    contour.push([x, y]);
  }
  cur = pLeft;

  for (let i = 0; i < n; i++) {
    const cx0 = xStart + i * step;
    const cx1 = xStart + (i + 1) * step;
    const h = crests[i] * 88;
    const yPeak = yBase - h;
    const xPeak = (cx0 + cx1) / 2;
    const yRightDip =
      i === n - 1
        ? yBase - crests[i] * 48
        : yBase - Math.min(crests[i], crests[i + 1]) * 68 - 4;
    const cp1x = cx0 + step * 0.14;
    const cp1y = yPeak - 9;
    const cp2x = cx1 - step * 0.14;
    const cp2y = yPeak - 9;

    if (i === 0) {
      const c1: [number, number] = [cx0 - 4, yPeak + 8];
      const c2: [number, number] = [cp1x, cp1y];
      const pEnd1: [number, number] = [xPeak, yPeak + 2];
      segs.push(`C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${pEnd1[0]} ${pEnd1[1]}`);
      contour.push(...sampleCubic(cur, c1, c2, pEnd1));
      cur = pEnd1;

      const c3: [number, number] = [cp2x, cp2y];
      const c4: [number, number] = [cx1 + 2, yRightDip - 8];
      const pEnd2: [number, number] = [cx1, yRightDip];
      segs.push(`C ${c3[0]} ${c3[1]} ${c4[0]} ${c4[1]} ${pEnd2[0]} ${pEnd2[1]}`);
      contour.push(...sampleCubic(cur, c3, c4, pEnd2));
      cur = pEnd2;
    } else if (i === n - 1) {
      const c1: [number, number] = [cp1x, cp1y];
      const c2: [number, number] = [cx1 + 5, yPeak + 10];
      const pEnd: [number, number] = [cx1 - 1, yRightDip];
      segs.push(`C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${pEnd[0]} ${pEnd[1]}`);
      contour.push(...sampleCubic(cur, c1, c2, pEnd));
      cur = pEnd;
    } else {
      const c1: [number, number] = [cp1x, cp1y];
      const c2: [number, number] = [cp2x, cp2y];
      const pEnd: [number, number] = [cx1, yRightDip];
      segs.push(`C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${pEnd[0]} ${pEnd[1]}`);
      contour.push(...sampleCubic(cur, c1, c2, pEnd));
      cur = pEnd;
    }
  }

  segs.push(`Q ${xEnd + 2} ${yBase} ${xEnd - rCorner} ${yBase}`);
  segs.push('Z');
  return { outlinePath: segs.join(' '), contour };
}

/** Находит самую нижнюю безопасную границу верхнего контура облака (минимальный y, т.е. потолок) на заданном x. */
function sampleRoofY(contour: Array<[number, number]>, xTarget: number): number {
  let best = 104;
  for (const [x, y] of contour) {
    if (Math.abs(x - xTarget) <= 4.5 && y < best) best = y;
  }
  return best;
}

/**
 * Вычисляет гарантированно внутренний прямоугольник для подписи части облака,
 * проверяя реальные координаты крыши и боковых стенок контура облака.
 */
function fitSafeBox(
  contour: Array<[number, number]>,
  xl: number,
  xr: number,
  yTopLimit: number,
  yBotLimit: number,
): { labelX: number; labelY: number; boxW: number; boxH: number } {
  const padX = 5;
  const padY = 4;
  let safeL = Math.max(14, xl + padX);
  let safeR = Math.min(186, xr - padX);
  const yBot = Math.min(101, yBotLimit - padY);

  // Сужаем левый/правый края внутрь от скатов облака, чтобы подпись не выходила за контур
  const minHeadroom = 15;
  while (safeR - safeL > 16 && sampleRoofY(contour, safeL) > yBot - minHeadroom) {
    safeL += 2.5;
  }
  while (safeR - safeL > 16 && sampleRoofY(contour, safeR) > yBot - minHeadroom) {
    safeR -= 2.5;
  }
  // Для правых верхних куполов страхуем края от попадания в шов или ниспадающую дугу
  if (xr > 180 && yBotLimit < 78) {
    safeR = Math.min(safeR, 180);
    safeL = Math.max(safeL, xl + 7);
  }
  if (xl < 20 && yBotLimit < 78) {
    safeL = Math.max(safeL, 22);
    safeR = Math.min(safeR, xr - 7);
  }

  // Также проверяем реальный максимум крыши по всей ширине [safeL, safeR] (с учётом выемок между дугами!)
  const yMidTarget = Math.max(yTopLimit, 0);
  let worstRoof = Math.max(yMidTarget + padY, sampleRoofY(contour, (safeL + safeR) / 2) + padY);
  const checkStep = Math.max(4, (safeR - safeL) / 8);
  for (let x = safeL + 2; x <= safeR - 2; x += checkStep) {
    const r = sampleRoofY(contour, x) + padY;
    if (r > worstRoof && r < yBot - 12) {
      worstRoof = Math.max(worstRoof, r);
    }
  }

  const safeTop = Math.min(yBot - 14, Math.max(yTopLimit + padY, worstRoof + 2));
  const boxW = Math.max(16, safeR - safeL);
  const boxH = Math.max(14, yBot - safeTop);
  return {
    labelX: Number(((safeL + safeR) / 2).toFixed(1)),
    labelY: Number(((safeTop + yBot) / 2).toFixed(1)),
    boxW: Number(boxW.toFixed(1)),
    boxH: Number(boxH.toFixed(1)),
  };
}

function compilePattern(spec: BillowSpec): CloudPattern {
  const { outlinePath, contour } = buildOutlineFromCrests(spec.crests);
  const parts: CloudPatternPart[] = [];
  const seams: string[] = [];
  const xMin = 4;
  const xMax = 196;
  const totalW = xMax - xMin;
  const shadeList = spec.shadeOrder ?? [0, 2, 1, 3, 0, 2, 4, 1];

  if (!spec.twoTier) {
    // Одноярусное плавное разбиение облака на вертикальные изогнутые клубы
    const sumW = spec.sliceWeights.reduce((a, b) => a + b, 0);
    const bounds: number[] = [xMin];
    let acc = xMin;
    for (const w of spec.sliceWeights) {
      acc += (w / sumW) * totalW;
      bounds.push(acc);
    }

    for (let i = 0; i < spec.sliceWeights.length; i++) {
      const xl = bounds[i];
      const xr = bounds[i + 1];
      const curveL = i === 0 ? 0 : spec.seamCurve * (i % 2 === 0 ? -1 : 1);
      const curveR =
        i === spec.sliceWeights.length - 1 ? 0 : spec.seamCurve * ((i + 1) % 2 === 0 ? -1 : 1);
      const leftEdge =
        i === 0 ? `L ${xl.toFixed(1)} -10` : `Q ${(xl + curveL).toFixed(1)} 56 ${xl.toFixed(1)} -10`;
      const rightEdge =
        i === spec.sliceWeights.length - 1
          ? `L ${xr.toFixed(1)} 114`
          : `Q ${(xr + curveR).toFixed(1)} 56 ${xr.toFixed(1)} 114`;

      const pPath = [
        `M ${xl.toFixed(1)} 114`,
        leftEdge,
        `L ${xr.toFixed(1)} -10`,
        rightEdge,
        'Z',
      ].join(' ');

      const curveShift = (curveL + curveR) * 0.25;
      const box = fitSafeBox(contour, xl + Math.max(0, curveL * 0.35), xr + Math.min(0, curveR * 0.35), 14, 104);

      parts.push({
        id: `${spec.id}_p${i}`,
        path: pPath,
        shadeStep: shadeList[i % shadeList.length],
        labelX: Number(Math.max(20, Math.min(180, box.labelX + curveShift * 0.4)).toFixed(1)),
        labelY: Number((box.labelY + 3).toFixed(1)),
        boxW: box.boxW,
        boxH: box.boxH,
        sizeWeight: Number(((box.boxW * box.boxH) / 14000).toFixed(3)),
      });

      if (i > 0) {
        seams.push(
          `M ${xl.toFixed(1)} 112 Q ${(xl + curveL).toFixed(1)} 56 ${xl.toFixed(1)} -8`,
        );
      }
    }
  } else {
    // Двухъярусное разбиение облака (единая волна по x — 0px зазора между разными сетками!)
    const splitY = Math.round(108 * spec.twoTier.splitRatio);
    const waveY = (x: number) =>
      Number((splitY + Math.sin(((x - 10) / 180) * Math.PI * 2) * 3.8).toFixed(2));
    const waveSegsBetween = (x0: number, x1: number): string => {
      const step = 8;
      const pts: string[] = [];
      if (x1 > x0) {
        for (let x = x0 + step; x < x1 - 0.5; x += step) {
          pts.push(`L ${x.toFixed(1)} ${waveY(x).toFixed(2)}`);
        }
        pts.push(`L ${x1.toFixed(1)} ${waveY(x1).toFixed(2)}`);
      } else {
        for (let x = x0 - step; x > x1 + 0.5; x -= step) {
          pts.push(`L ${x.toFixed(1)} ${waveY(x).toFixed(2)}`);
        }
        pts.push(`L ${x1.toFixed(1)} ${waveY(x1).toFixed(2)}`);
      }
      return pts.join(' ');
    };

    const addRow = (
      weights: number[],
      isTop: boolean,
      shadeOffset: number,
    ) => {
      const rowTag = isTop ? 't' : 'b';
      const sumW = weights.reduce((a, b) => a + b, 0);
      const bounds: number[] = [xMin];
      let acc = xMin;
      for (const w of weights) {
        acc += (w / sumW) * totalW;
        bounds.push(acc);
      }
      for (let i = 0; i < weights.length; i++) {
        const xl = bounds[i];
        const xr = bounds[i + 1];
        const yBotL = isTop ? waveY(xl) : 114;
        const yBotR = isTop ? waveY(xr) : 114;
        const yTopL = isTop ? -10 : waveY(xl);
        const yTopR = isTop ? -10 : waveY(xr);
        const curve = i === 0 ? 0 : spec.seamCurve * (isTop ? 0.65 : -0.65);
        const curveR = i === weights.length - 1 ? 0 : spec.seamCurve * (isTop ? 0.65 : -0.65);
        const yMidL = (yTopL + yBotL) / 2;
        const yMidR = (yTopR + yBotR) / 2;

        const pPath = [
          `M ${xl.toFixed(1)} ${yBotL.toFixed(2)}`,
          i === 0
            ? `L ${xl.toFixed(1)} ${yTopL.toFixed(2)}`
            : `Q ${(xl + curve).toFixed(1)} ${yMidL.toFixed(1)} ${xl.toFixed(1)} ${yTopL.toFixed(2)}`,
          isTop
            ? `L ${xr.toFixed(1)} ${yTopR.toFixed(2)}`
            : waveSegsBetween(xl, xr),
          i === weights.length - 1
            ? `L ${xr.toFixed(1)} ${yBotR.toFixed(2)}`
            : `Q ${(xr + curveR).toFixed(1)} ${yMidR.toFixed(1)} ${xr.toFixed(1)} ${yBotR.toFixed(2)}`,
          isTop ? waveSegsBetween(xr, xl) : '',
          'Z',
        ]
          .filter(Boolean)
          .join(' ');

        const safeSplitL = Math.max(waveY(xl), waveY((xl + xr) / 2), waveY(xr));
        const safeSplitMin = Math.min(waveY(xl), waveY((xl + xr) / 2), waveY(xr));
        const innerXl = xl + Math.max(0, curve * 0.45);
        const innerXr = xr + Math.min(0, curveR * 0.45);
        const box = isTop
          ? fitSafeBox(contour, innerXl, innerXr, 14, safeSplitMin)
          : fitSafeBox(contour, innerXl, innerXr, safeSplitL, 104);

        parts.push({
          id: `${spec.id}_${rowTag}${i}`,
          path: pPath,
          shadeStep: shadeList[(i + shadeOffset) % shadeList.length],
          labelX: box.labelX,
          labelY: box.labelY,
          boxW: box.boxW,
          boxH: box.boxH,
          sizeWeight: Number(((box.boxW * box.boxH) / 14000).toFixed(3)),
        });
        if (i > 0) {
          seams.push(
            `M ${xl.toFixed(1)} ${yBotL.toFixed(2)} Q ${(xl + curve).toFixed(1)} ${yMidL.toFixed(1)} ${xl.toFixed(1)} ${yTopL.toFixed(2)}`,
          );
        }
      }
    };

    addRow(spec.twoTier.topWeights, true, 1);
    addRow(spec.twoTier.bottomWeights, false, 0);
    // Единый волнистый горизонтальный шов строго по тем же узлам waveY
    seams.push(`M ${xMin.toFixed(1)} ${waveY(xMin).toFixed(2)} ${waveSegsBetween(xMin, xMax)}`);
  }

  return {
    id: spec.id,
    name: spec.name,
    partCount: parts.length as CloudPartCount,
    balance: spec.balance,
    outlinePath,
    seams,
    parts,
  };
}

/** 24 уникальных паттерна облаков (по 4 на каждую группу 3, 4, 5, 6, 7 и 8 частей). */
const PATTERN_SPECS: BillowSpec[] = [
  // === 3 ЧАСТИ (4 паттерна) ===
  {
    id: 'p3_equal_dome',
    name: 'Тройной купол',
    balance: 'equal',
    crests: [0.68, 0.96, 0.72],
    sliceWeights: [1, 1, 1],
    seamCurve: 10,
    shadeOrder: [1, 0, 2],
  },
  {
    id: 'p3_right_wing',
    name: 'Правое крыло',
    balance: 'hero',
    crests: [0.68, 0.99, 0.80],
    sliceWeights: [0.85, 2.05, 1.0],
    seamCurve: 9,
    shadeOrder: [1, 0, 3],
  },
  {
    id: 'p3_left_hero',
    name: 'Левый фронт',
    balance: 'hero',
    crests: [0.94, 0.78, 0.58],
    sliceWeights: [1.95, 1.0, 0.82],
    seamCurve: -11,
    shadeOrder: [0, 2, 3],
  },
  {
    id: 'p3_classic_sketch',
    name: 'Классика',
    balance: 'hero',
    crests: [0.68, 0.99, 0.74],
    sliceWeights: [1.95, 1.0, 0.88],
    seamCurve: 12,
    shadeOrder: [0, 3, 2],
  },

  // === 4 ЧАСТИ (4 паттерна) ===
  {
    id: 'p4_equal_row',
    name: 'Четыре равных',
    balance: 'equal',
    crests: [0.64, 0.92, 0.88, 0.62],
    sliceWeights: [1, 1, 1, 1],
    seamCurve: 9,
    shadeOrder: [1, 0, 2, 3],
  },
  {
    id: 'p4_center_twin',
    name: 'Высокий центр',
    balance: 'hero',
    crests: [0.54, 0.96, 0.90, 0.58],
    sliceWeights: [0.75, 1.45, 1.35, 0.8],
    seamCurve: 11,
    shadeOrder: [2, 0, 1, 3],
  },
  {
    id: 'p4_two_tier',
    name: 'Крона + два крыла',
    balance: 'varied',
    crests: [0.76, 0.98, 0.90, 0.74],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.50, topWeights: [1, 1], bottomWeights: [1.3, 1.1] },
    shadeOrder: [0, 2, 1, 3],
  },
  {
    id: 'p4_step_slope',
    name: 'Восходящая волна',
    balance: 'varied',
    crests: [0.48, 0.68, 0.86, 0.99],
    sliceWeights: [0.85, 1.0, 1.15, 1.4],
    seamCurve: -10,
    shadeOrder: [3, 2, 1, 0],
  },

  // === 5 ЧАСТЕЙ (4 паттерна) ===
  {
    id: 'p5_equal_fan',
    name: 'Пять волн',
    balance: 'equal',
    crests: [0.58, 0.80, 0.98, 0.82, 0.58],
    sliceWeights: [1, 1, 1, 1, 1],
    seamCurve: 8,
    shadeOrder: [2, 1, 0, 2, 3],
  },
  {
    id: 'p5_hero_core',
    name: 'Ядро + 4 секции',
    balance: 'hero',
    crests: [0.56, 0.84, 1.0, 0.84, 0.58],
    sliceWeights: [0.8, 1.05, 1.75, 1.05, 0.8],
    seamCurve: 10,
    shadeOrder: [2, 1, 0, 3, 2],
  },
  {
    id: 'p5_tier_2_3',
    name: 'Ярус 2 + 3',
    balance: 'varied',
    crests: [0.76, 0.96, 0.96, 0.82],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.50, topWeights: [1.05, 1.0], bottomWeights: [1.0, 1.45, 1.0] },
    shadeOrder: [0, 2, 1, 3, 2],
  },
  {
    id: 'p5_tier_3_2',
    name: 'Ярус 3 + 2',
    balance: 'varied',
    crests: [0.62, 0.90, 0.98, 0.86, 0.62],
    sliceWeights: [1],
    seamCurve: -7,
    twoTier: { splitRatio: 0.50, topWeights: [1, 1.2, 1], bottomWeights: [1.35, 1.15] },
    shadeOrder: [1, 0, 2, 3, 1],
  },

  // === 6 ЧАСТЕЙ (4 паттерна) ===
  {
    id: 'p6_equal_arc',
    name: 'Шесть арок',
    balance: 'equal',
    crests: [0.58, 0.78, 0.96, 0.96, 0.78, 0.58],
    sliceWeights: [1, 1, 1, 1, 1, 1],
    seamCurve: 7,
    shadeOrder: [3, 1, 0, 2, 1, 3],
  },
  {
    id: 'p6_grid_3_3',
    name: 'Сетка 3 × 2',
    balance: 'equal',
    crests: [0.66, 0.92, 0.98, 0.88, 0.66],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.49, topWeights: [1, 1, 1], bottomWeights: [1, 1, 1] },
    shadeOrder: [0, 2, 1, 3, 1, 2],
  },
  {
    id: 'p6_hero_2_4',
    name: 'Ярус 2 + 4',
    balance: 'hero',
    crests: [0.74, 0.92, 1.0, 0.94, 0.76],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.50, topWeights: [1.15, 1.1], bottomWeights: [0.9, 1.35, 1.15, 0.9] },
    shadeOrder: [0, 2, 3, 1, 2, 0],
  },
  {
    id: 'p6_cascade_4_2',
    name: 'Крона 4 + база 2',
    balance: 'hero',
    crests: [0.62, 0.86, 0.98, 0.84, 0.60],
    sliceWeights: [1],
    seamCurve: -6,
    twoTier: { splitRatio: 0.52, topWeights: [0.9, 1.1, 1.1, 0.9], bottomWeights: [1.45, 1.15] },
    shadeOrder: [0, 2, 1, 3, 2, 1],
  },

  // === 7 ЧАСТЕЙ (4 паттерна) ===
  {
    id: 'p7_tier_3_4',
    name: 'Крыло 3 + 4',
    balance: 'varied',
    crests: [0.60, 0.84, 1.0, 0.94, 0.78, 0.58],
    sliceWeights: [1],
    seamCurve: 7,
    twoTier: { splitRatio: 0.47, topWeights: [1, 1.3, 1], bottomWeights: [0.85, 1.15, 1.15, 0.85] },
    shadeOrder: [0, 2, 1, 3, 0, 2, 4],
  },
  {
    id: 'p7_tier_4_3',
    name: 'Корона 4 + 3',
    balance: 'varied',
    crests: [0.58, 0.82, 0.98, 0.96, 0.82, 0.58],
    sliceWeights: [1],
    seamCurve: -6,
    twoTier: { splitRatio: 0.50, topWeights: [0.9, 1.1, 1.1, 0.9], bottomWeights: [1.1, 1.6, 1.0] },
    shadeOrder: [1, 3, 0, 2, 4, 1, 2],
  },
  {
    id: 'p7_hero_ridge',
    name: 'Хребет 7 секций',
    balance: 'hero',
    crests: [0.50, 0.70, 0.88, 1.0, 0.86, 0.70, 0.52],
    sliceWeights: [0.75, 0.9, 1.05, 1.65, 1.05, 0.9, 0.75],
    seamCurve: 6,
    shadeOrder: [3, 2, 1, 0, 1, 2, 3],
  },
  {
    id: 'p7_asymmetric',
    name: 'Асимметрия 2 + 5',
    balance: 'varied',
    crests: [0.64, 0.96, 0.98, 0.84, 0.64],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.45, topWeights: [1.35, 1.0], bottomWeights: [0.85, 1.05, 1.15, 0.95, 0.8] },
    shadeOrder: [0, 3, 1, 2, 0, 4, 2],
  },

  // === 8 ЧАСТЕЙ (4 паттерна) ===
  {
    id: 'p8_grid_4_4',
    name: 'Атлас 4 × 2',
    balance: 'equal',
    crests: [0.62, 0.84, 0.98, 0.98, 0.84, 0.62],
    sliceWeights: [1],
    seamCurve: 6,
    twoTier: { splitRatio: 0.49, topWeights: [1, 1, 1, 1], bottomWeights: [1, 1, 1, 1] },
    shadeOrder: [0, 2, 1, 3, 4, 1, 2, 0],
  },
  {
    id: 'p8_cathedral',
    name: 'Гранд-купол',
    balance: 'hero',
    crests: [0.80, 0.96, 1.0, 0.98, 0.96, 0.86],
    sliceWeights: [1],
    seamCurve: 4,
    twoTier: {
      splitRatio: 0.59,
      topWeights: [1.1, 1.9, 1.1],
      bottomWeights: [0.92, 1.15, 1.32, 1.28, 1.02],
    },
    shadeOrder: [0, 2, 1, 3, 2, 0, 4, 1],
  },
  {
    id: 'p8_panorama',
    name: 'Панорама 5 + 3',
    balance: 'hero',
    crests: [0.56, 0.78, 0.96, 0.96, 0.78, 0.56],
    sliceWeights: [1],
    seamCurve: -6,
    twoTier: {
      splitRatio: 0.51,
      topWeights: [0.8, 1.05, 1.25, 1.05, 0.8],
      bottomWeights: [1.1, 1.6, 1.1],
    },
    shadeOrder: [1, 0, 2, 3, 1, 4, 0, 2],
  },
  {
    id: 'p8_mosaic',
    name: 'Мозаика 8',
    balance: 'varied',
    crests: [0.52, 0.74, 0.90, 1.0, 0.90, 0.74, 0.54],
    sliceWeights: [0.75, 0.9, 1.0, 1.35, 1.15, 0.95, 0.8, 0.7],
    seamCurve: 7,
    shadeOrder: [4, 2, 1, 0, 2, 3, 1, 4],
  },
];

export const CLOUD_PATTERNS: CloudPattern[] = PATTERN_SPECS.map(compilePattern);

export function getCloudPatternById(id: string): CloudPattern {
  return CLOUD_PATTERNS.find((p) => p.id === id) ?? CLOUD_PATTERNS[0];
}
