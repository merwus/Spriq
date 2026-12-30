/**
 * Библиотека из 14 пышных облаков, составленных из перекрывающихся округлых долей (от 2 до 8 частей).
 * Внешний контур образуется геометрическим объединением всех овалов без внутренних линий,
 * а при наведении мышью подсвечивается конкретная округлая доля с полным плавным контуром.
 * Все координаты нормализованы в локальный прямоугольник 200 × 116.
 */

export type CloudPartCount = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface CloudPuffPart {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Безопасный центр подписи внутри доли (по умолчанию совпадает с центром овала). */
  labelX: number;
  labelY: number;
  /** Приблизительный вес площади (крупным долям отдаём самые востребованные разделы). */
  sizeWeight: number;
}

export interface CloudPattern {
  id: string;
  name: string;
  partCount: CloudPartCount;
  /** Центр надписи основного направления, отображаемой по умолчанию на всём облаке. */
  titleX: number;
  titleY: number;
  /** Безопасная ширина для названия направления по умолчанию. */
  titleMaxW: number;
  /** Набор округлых частей (овалов), объединение которых образует форму облака. */
  parts: CloudPuffPart[];
}

interface PuffSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  lx?: number;
  ly?: number;
}

interface RawCloudShape {
  id: string;
  name: string;
  titleX?: number;
  titleY?: number;
  titleMaxW?: number;
  puffs: PuffSpec[];
}

function compilePuffyCloud(raw: RawCloudShape): CloudPattern {
  const parts: CloudPuffPart[] = raw.puffs.map((p, idx) => ({
    id: `${raw.id}_p${idx}`,
    cx: p.cx,
    cy: p.cy,
    rx: p.rx,
    ry: p.ry,
    labelX: p.lx ?? p.cx,
    labelY: p.ly ?? p.cy,
    sizeWeight: Number(((Math.PI * p.rx * p.ry) / 3000).toFixed(3)),
  }));

  const minX = Math.min(...parts.map((p) => p.cx - p.rx));
  const maxX = Math.max(...parts.map((p) => p.cx + p.rx));
  const minY = Math.min(...parts.map((p) => p.cy - p.ry));
  const maxY = Math.max(...parts.map((p) => p.cy + p.ry));

  return {
    id: raw.id,
    name: raw.name,
    partCount: parts.length as CloudPartCount,
    titleX: raw.titleX ?? Number(((minX + maxX) / 2).toFixed(1)),
    titleY: raw.titleY ?? Number(((minY + maxY) / 2 + 4).toFixed(1)),
    titleMaxW: raw.titleMaxW ?? Number(((maxX - minX) * 0.72).toFixed(1)),
    parts,
  };
}

/**
 * 14 разновидностей облаков (по 2 на каждое количество округлых частей: 2, 3, 4, 5, 6, 7 и 8).
 */
const RAW_SHAPES: RawCloudShape[] = [
  // === 2 ЧАСТИ (2) ===
  {
    id: 'p2_soft_twin',
    name: 'Мягкая пара',
    titleY: 64,
    puffs: [
      { cx: 68, cy: 64, rx: 46, ry: 34, lx: 58 },
      { cx: 128, cy: 60, rx: 50, ry: 38, lx: 136 },
    ],
  },
  {
    id: 'p2_high_step',
    name: 'Высокий шаг',
    titleY: 62,
    puffs: [
      { cx: 66, cy: 70, rx: 42, ry: 30, lx: 56 },
      { cx: 126, cy: 56, rx: 54, ry: 44, lx: 134 },
    ],
  },

  // === 3 ЧАСТИ (2) ===
  {
    id: 'p3_classic_trio',
    name: 'Классическая тройка',
    titleY: 64,
    puffs: [
      { cx: 52, cy: 69, rx: 35, ry: 27, lx: 46 },
      { cx: 100, cy: 58, rx: 44, ry: 40 },
      { cx: 148, cy: 69, rx: 35, ry: 27, lx: 154 },
    ],
  },
  {
    id: 'p3_wave_right',
    name: 'Волна вправо',
    titleY: 64,
    puffs: [
      { cx: 48, cy: 73, rx: 31, ry: 23, lx: 42 },
      { cx: 92, cy: 65, rx: 38, ry: 33, lx: 88 },
      { cx: 142, cy: 56, rx: 44, ry: 40, lx: 148 },
    ],
  },

  // === 4 ЧАСТИ (2) — включая эталон с присланных фото 1–5! ===
  {
    id: 'p4_reference',
    name: 'Пышный эталон',
    titleX: 103,
    titleY: 64,
    titleMaxW: 122,
    puffs: [
      { cx: 36, cy: 72, rx: 25, ry: 22, lx: 25 },
      { cx: 74, cy: 62, rx: 33, ry: 34, lx: 73 },
      { cx: 121, cy: 56, rx: 38, ry: 45, lx: 128 },
      { cx: 162, cy: 68, rx: 27, ry: 27, lx: 168 },
    ],
  },
  {
    id: 'p4_balanced_arc',
    name: 'Ровная дуга',
    titleY: 64,
    puffs: [
      { cx: 40, cy: 68, rx: 29, ry: 25, lx: 35 },
      { cx: 79, cy: 58, rx: 35, ry: 36, lx: 78 },
      { cx: 122, cy: 58, rx: 35, ry: 37, lx: 124 },
      { cx: 160, cy: 69, rx: 29, ry: 25, lx: 165 },
    ],
  },

  // === 5 ЧАСТЕЙ (2) ===
  {
    id: 'p5_cumulus_wave',
    name: 'Кучевое облако',
    titleY: 64,
    puffs: [
      { cx: 34, cy: 72, rx: 23, ry: 21, lx: 30 },
      { cx: 66, cy: 60, rx: 28, ry: 31, lx: 63 },
      { cx: 103, cy: 54, rx: 33, ry: 40 },
      { cx: 141, cy: 62, rx: 28, ry: 31, lx: 144 },
      { cx: 169, cy: 72, rx: 22, ry: 22, lx: 173 },
    ],
  },
  {
    id: 'p5_double_peak',
    name: 'Две вершины',
    titleY: 64,
    puffs: [
      { cx: 34, cy: 70, rx: 24, ry: 22, lx: 30 },
      { cx: 71, cy: 55, rx: 31, ry: 36, lx: 69 },
      { cx: 102, cy: 72, rx: 32, ry: 27, ly: 76 },
      { cx: 132, cy: 54, rx: 32, ry: 38, lx: 134 },
      { cx: 168, cy: 69, rx: 23, ry: 23, lx: 172 },
    ],
  },

  // === 6 ЧАСТЕЙ (2) ===
  {
    id: 'p6_cluster_crown',
    name: 'Пышная корона',
    titleX: 100,
    titleY: 62,
    titleMaxW: 132,
    puffs: [
      { cx: 38, cy: 73, rx: 26, ry: 22, lx: 33 },
      { cx: 79, cy: 76, rx: 31, ry: 25, ly: 80 },
      { cx: 124, cy: 76, rx: 32, ry: 25, ly: 80 },
      { cx: 163, cy: 72, rx: 26, ry: 23, lx: 167 },
      { cx: 72, cy: 48, rx: 31, ry: 26, lx: 69, ly: 43 },
      { cx: 126, cy: 45, rx: 34, ry: 29, lx: 128, ly: 40 },
    ],
  },
  {
    id: 'p6_long_horizon',
    name: 'Широкий горизонт',
    titleX: 100,
    titleY: 64,
    titleMaxW: 136,
    puffs: [
      { cx: 30, cy: 72, rx: 22, ry: 21, lx: 27 },
      { cx: 58, cy: 61, rx: 25, ry: 29, lx: 56 },
      { cx: 88, cy: 53, rx: 29, ry: 38, lx: 87 },
      { cx: 118, cy: 55, rx: 28, ry: 36, lx: 119 },
      { cx: 147, cy: 63, rx: 25, ry: 28, lx: 149 },
      { cx: 173, cy: 73, rx: 20, ry: 20, lx: 176 },
    ],
  },

  // === 7 ЧАСТЕЙ (2) ===
  {
    id: 'p7_grand_ridge',
    name: 'Высокий хребет',
    titleX: 100,
    titleY: 62,
    titleMaxW: 138,
    puffs: [
      { cx: 34, cy: 74, rx: 24, ry: 21, lx: 30 },
      { cx: 74, cy: 77, rx: 28, ry: 24, ly: 82 },
      { cx: 116, cy: 78, rx: 30, ry: 24, ly: 82 },
      { cx: 158, cy: 74, rx: 28, ry: 23, lx: 163 },
      { cx: 58, cy: 50, rx: 27, ry: 24, lx: 54, ly: 45 },
      { cx: 101, cy: 42, rx: 32, ry: 28, ly: 36 },
      { cx: 142, cy: 51, rx: 27, ry: 24, lx: 146, ly: 46 },
    ],
  },
  {
    id: 'p7_layered_sky',
    name: 'Многослойное',
    titleX: 100,
    titleY: 62,
    titleMaxW: 136,
    puffs: [
      { cx: 34, cy: 68, rx: 24, ry: 24, lx: 29 },
      { cx: 72, cy: 76, rx: 29, ry: 24, ly: 82 },
      { cx: 118, cy: 78, rx: 30, ry: 25, ly: 82 },
      { cx: 164, cy: 71, rx: 25, ry: 23, lx: 168 },
      { cx: 64, cy: 47, rx: 27, ry: 25, lx: 60, ly: 42 },
      { cx: 105, cy: 44, rx: 29, ry: 27, ly: 38 },
      { cx: 144, cy: 49, rx: 26, ry: 24, lx: 148, ly: 44 },
    ],
  },

  // === 8 ЧАСТЕЙ (2) ===
  {
    id: 'p8_atlas_wide',
    name: 'Гранд-атлас',
    titleX: 100,
    titleY: 60,
    titleMaxW: 144,
    puffs: [
      { cx: 33, cy: 75, rx: 24, ry: 22, lx: 28, ly: 77 },
      { cx: 72, cy: 79, rx: 27, ry: 24, lx: 70, ly: 82 },
      { cx: 112, cy: 80, rx: 29, ry: 24, ly: 83 },
      { cx: 151, cy: 77, rx: 26, ry: 23, lx: 154, ly: 80 },
      { cx: 175, cy: 66, rx: 20, ry: 21, lx: 178, ly: 66 },
      { cx: 52, cy: 50, rx: 26, ry: 23, lx: 49, ly: 45 },
      { cx: 94, cy: 41, rx: 31, ry: 27, ly: 35 },
      { cx: 138, cy: 47, rx: 29, ry: 25, lx: 141, ly: 42 },
    ],
  },
  {
    id: 'p8_billow_crown',
    name: 'Пышный купол',
    titleX: 100,
    titleY: 60,
    titleMaxW: 144,
    puffs: [
      { cx: 32, cy: 72, rx: 23, ry: 22, lx: 27, ly: 74 },
      { cx: 68, cy: 79, rx: 27, ry: 24, ly: 83 },
      { cx: 108, cy: 80, rx: 29, ry: 25, ly: 84 },
      { cx: 148, cy: 78, rx: 27, ry: 24, lx: 152, ly: 82 },
      { cx: 172, cy: 62, rx: 21, ry: 21, lx: 175, ly: 61 },
      { cx: 58, cy: 46, rx: 27, ry: 25, lx: 54, ly: 41 },
      { cx: 99, cy: 38, rx: 31, ry: 27, ly: 33 },
      { cx: 138, cy: 45, rx: 27, ry: 24, lx: 141, ly: 41 },
    ],
  },
];

export const CLOUD_PATTERNS: CloudPattern[] = RAW_SHAPES.map(compilePuffyCloud);

export function getCloudPatternById(id: string): CloudPattern {
  return CLOUD_PATTERNS.find((p) => p.id === id) ?? CLOUD_PATTERNS[0];
}
