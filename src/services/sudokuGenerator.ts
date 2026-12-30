/**
 * Генератор классических судоку 9×9 с гарантией:
 * 1. Ровно одно решение (проверка битовым MRV-решателем countSolutions(board, 2) === 1).
 * 2. Честная логическая решаемость без угадывания (симулятор человеческих стратегий:
 *    голые и скрытые одиночки → пересечения блок/линия и голые пары → скрытые пары,
 *    голые тройки и X-Wing).
 * 3. Симметричное (180°) удаление подсказок под целевое число начальных цифр для каждого уровня.
 */

import type { LogicDifficulty, SudokuPuzzle } from '../data/logicBank';

const ALL_DIGITS = 0b1111111110; // биты 1..9

interface DifficultySpec {
  title: string;
  minClues: number;
  maxClues: number;
  targetClues: number;
  maxTier: 1 | 2 | 3;
  minPreferredTier: 1 | 2 | 3;
  solverNote: string;
}

export const SUDOKU_DIFFICULTY_SPECS: Record<LogicDifficulty, DifficultySpec> = {
  easy: {
    title: 'Судоку 9×9 — Лёгкий',
    minClues: 38,
    maxClues: 42,
    targetClues: 40,
    maxTier: 1,
    minPreferredTier: 1,
    solverNote: 'Решается одиночными ходами • 1 решение',
  },
  medium: {
    title: 'Судоку 9×9 — Средний',
    minClues: 30,
    maxClues: 34,
    targetClues: 32,
    maxTier: 2,
    minPreferredTier: 2,
    solverNote: 'Одиночки, пары и пересечения • 1 решение',
  },
  hard: {
    title: 'Судоку 9×9 — Сложный',
    minClues: 24,
    maxClues: 27,
    targetClues: 26,
    maxTier: 3,
    minPreferredTier: 2,
    solverNote: 'Продвинутая логика (пары, тройки, X-Wing) • 1 решение',
  },
};

const ROW_OF = new Int8Array(81);
const COL_OF = new Int8Array(81);
const BOX_OF = new Int8Array(81);
const PEERS: number[][] = Array.from({ length: 81 }, () => []);
const UNITS: number[][] = []; // 9 строк + 9 столбцов + 9 блоков 3×3

(function initGeometry() {
  const rows: number[][] = Array.from({ length: 9 }, () => []);
  const cols: number[][] = Array.from({ length: 9 }, () => []);
  const boxes: number[][] = Array.from({ length: 9 }, () => []);

  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    ROW_OF[i] = r;
    COL_OF[i] = c;
    BOX_OF[i] = b;
    rows[r].push(i);
    cols[c].push(i);
    boxes[b].push(i);
  }
  UNITS.push(...rows, ...cols, ...boxes);

  for (let i = 0; i < 81; i++) {
    const set = new Set<number>([
      ...rows[ROW_OF[i]],
      ...cols[COL_OF[i]],
      ...boxes[BOX_OF[i]],
    ]);
    set.delete(i);
    PEERS[i] = Array.from(set);
  }
})();

function popcount(mask: number): number {
  let x = mask;
  let count = 0;
  while (x) {
    x &= x - 1;
    count++;
  }
  return count;
}

function firstDigit(mask: number): number {
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << d)) return d;
  }
  return 0;
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

function toGrid(flat: Int8Array | number[]): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < 9; r++) {
    const row: number[] = [];
    for (let c = 0; c < 9; c++) {
      row.push(flat[r * 9 + c]);
    }
    out.push(row);
  }
  return out;
}

function countClues(flat: Int8Array | number[]): number {
  let n = 0;
  for (let i = 0; i < 81; i++) if (flat[i] !== 0) n++;
  return n;
}

function buildMasks(flat: Int8Array | number[]): {
  ok: boolean;
  rowMask: Int32Array;
  colMask: Int32Array;
  boxMask: Int32Array;
} {
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);
  for (let i = 0; i < 81; i++) {
    const d = flat[i];
    if (d === 0) continue;
    const bit = 1 << d;
    const r = ROW_OF[i];
    const c = COL_OF[i];
    const b = BOX_OF[i];
    if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
      return { ok: false, rowMask, colMask, boxMask };
    }
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;
  }
  return { ok: true, rowMask, colMask, boxMask };
}

/** Генерирует случайное полностью заполненное валидное поле 9×9. */
function generateSolvedGrid(): Int8Array {
  const flat = new Int8Array(81);
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);

  // Независимые диагональные блоки 3×3 заполняем сразу случайными перестановками 1..9
  for (const boxStart of [0, 3, 6]) {
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let k = 0;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const r = boxStart + dr;
        const c = boxStart + dc;
        const idx = r * 9 + c;
        const d = nums[k++];
        const bit = 1 << d;
        flat[idx] = d;
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[BOX_OF[idx]] |= bit;
      }
    }
  }

  function fill(): boolean {
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (flat[i] !== 0) continue;
      const mask = ALL_DIGITS & ~(rowMask[ROW_OF[i]] | colMask[COL_OF[i]] | boxMask[BOX_OF[i]]);
      const cnt = popcount(mask);
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) return true;

    const r = ROW_OF[bestIdx];
    const c = COL_OF[bestIdx];
    const b = BOX_OF[bestIdx];
    const digits: number[] = [];
    for (let d = 1; d <= 9; d++) {
      if (bestMask & (1 << d)) digits.push(d);
    }
    const order = digits.length > 1 ? shuffle(digits) : digits;

    for (const d of order) {
      const bit = 1 << d;
      flat[bestIdx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
      if (fill()) return true;
      flat[bestIdx] = 0;
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      boxMask[b] &= ~bit;
    }
    return false;
  }

  fill();
  return flat;
}

/**
 * Считает количество решений поля до порога limit (обычно 2 для проверки единственности).
 * Как только найдено limit решений, рекурсия мгновенно завершается.
 */
export function countSudokuSolutions(flat: Int8Array | number[], limit = 2): number {
  const board = Int8Array.from(flat);
  const { ok, rowMask, colMask, boxMask } = buildMasks(board);
  if (!ok) return 0;

  let count = 0;

  function dfs(): void {
    if (count >= limit) return;

    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const mask = ALL_DIGITS & ~(rowMask[ROW_OF[i]] | colMask[COL_OF[i]] | boxMask[BOX_OF[i]]);
      const cnt = popcount(mask);
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      count++;
      return;
    }

    const r = ROW_OF[bestIdx];
    const c = COL_OF[bestIdx];
    const b = BOX_OF[bestIdx];

    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      board[bestIdx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
      dfs();
      board[bestIdx] = 0;
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      boxMask[b] &= ~bit;
      if (count >= limit) return;
    }
  }

  dfs();
  return count;
}

export interface LogicalSolveResult {
  solved: boolean;
  maxTierUsed: 1 | 2 | 3;
}

/**
 * Симулятор логического решения человеком без перебора и угадывания:
 * - Tier 1: Naked Singles + Hidden Singles.
 * - Tier 2: + Pointing Pairs/Triples, Box-Line Reduction, Naked Pairs.
 * - Tier 3: + Hidden Pairs, Naked Triples, X-Wing.
 */
export function solveSudokuLogically(
  initial: Int8Array | number[],
  maxTier: 1 | 2 | 3 = 3,
): LogicalSolveResult {
  const board = Int8Array.from(initial);
  const { ok, rowMask, colMask, boxMask } = buildMasks(board);
  if (!ok) return { solved: false, maxTierUsed: 1 };

  const cand = new Int32Array(81);
  let remaining = 0;
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0) {
      cand[i] = ALL_DIGITS & ~(rowMask[ROW_OF[i]] | colMask[COL_OF[i]] | boxMask[BOX_OF[i]]);
      if (cand[i] === 0) return { solved: false, maxTierUsed: 1 };
      remaining++;
    }
  }

  function place(idx: number, d: number): boolean {
    const bit = 1 << d;
    if (board[idx] !== 0) return board[idx] === d;
    if (!(cand[idx] & bit)) return false;
    board[idx] = d;
    cand[idx] = 0;
    remaining--;
    for (const p of PEERS[idx]) {
      if (board[p] === 0 && (cand[p] & bit)) {
        cand[p] &= ~bit;
        if (cand[p] === 0) return false;
      }
    }
    return true;
  }

  function eliminate(idx: number, removeMask: number): boolean {
    if (board[idx] !== 0) return false;
    const before = cand[idx];
    const after = before & ~removeMask;
    if (after !== before) {
      cand[idx] = after;
      return true;
    }
    return false;
  }

  let maxTierUsed: 1 | 2 | 3 = 1;

  while (remaining > 0) {
    let progress = false;

    // --- Tier 1a: Naked Singles ---
    for (let i = 0; i < 81; i++) {
      if (board[i] === 0 && popcount(cand[i]) === 1) {
        if (!place(i, firstDigit(cand[i]))) return { solved: false, maxTierUsed };
        progress = true;
      }
    }
    if (progress) continue;

    // --- Tier 1b: Hidden Singles ---
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let foundIdx = -1;
        let hits = 0;
        let alreadyPlaced = false;
        for (const i of unit) {
          if (board[i] === d) {
            alreadyPlaced = true;
            break;
          }
          if (board[i] === 0 && (cand[i] & bit)) {
            foundIdx = i;
            hits++;
            if (hits > 1) break;
          }
        }
        if (!alreadyPlaced && hits === 1 && foundIdx !== -1) {
          if (!place(foundIdx, d)) return { solved: false, maxTierUsed };
          progress = true;
        }
      }
    }
    if (progress) continue;
    if (maxTier < 2) break;

    // --- Tier 2a: Pointing Pairs/Triples & Box-Line Reduction ---
    for (let b = 0; b < 9; b++) {
      const boxCells = UNITS[18 + b];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let rSame = -1;
        let cSame = -1;
        let rOk = true;
        let cOk = true;
        let hits = 0;
        for (const i of boxCells) {
          if (board[i] !== 0 || !(cand[i] & bit)) continue;
          hits++;
          if (rSame === -1) rSame = ROW_OF[i];
          else if (ROW_OF[i] !== rSame) rOk = false;
          if (cSame === -1) cSame = COL_OF[i];
          else if (COL_OF[i] !== cSame) cOk = false;
        }
        if (hits >= 2 && rOk && rSame !== -1) {
          for (const i of UNITS[rSame]) {
            if (BOX_OF[i] !== b && eliminate(i, bit)) progress = true;
          }
        }
        if (hits >= 2 && cOk && cSame !== -1) {
          for (const i of UNITS[9 + cSame]) {
            if (BOX_OF[i] !== b && eliminate(i, bit)) progress = true;
          }
        }
      }
    }
    if (!progress) {
      // Box-Line Reduction: если в строке/столбце цифра возможна только в одном блоке
      for (let u = 0; u < 18; u++) {
        const line = UNITS[u];
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << d;
          let bSame = -1;
          let bOk = true;
          let hits = 0;
          for (const i of line) {
            if (board[i] !== 0 || !(cand[i] & bit)) continue;
            hits++;
            if (bSame === -1) bSame = BOX_OF[i];
            else if (BOX_OF[i] !== bSame) bOk = false;
          }
          if (hits >= 2 && bOk && bSame !== -1) {
            for (const i of UNITS[18 + bSame]) {
              const inLine = u < 9 ? ROW_OF[i] === u : COL_OF[i] === u - 9;
              if (!inLine && eliminate(i, bit)) progress = true;
            }
          }
        }
      }
    }
    if (progress) {
      if (maxTierUsed < 2) maxTierUsed = 2;
      continue;
    }

    // --- Tier 2b: Naked Pairs ---
    for (const unit of UNITS) {
      const pairs = unit.filter((i) => board[i] === 0 && popcount(cand[i]) === 2);
      for (let a = 0; a < pairs.length; a++) {
        for (let b = a + 1; b < pairs.length; b++) {
          const mask = cand[pairs[a]];
          if (mask === cand[pairs[b]]) {
            for (const i of unit) {
              if (i !== pairs[a] && i !== pairs[b] && eliminate(i, mask)) {
                progress = true;
              }
            }
          }
        }
      }
    }
    if (progress) {
      if (maxTierUsed < 2) maxTierUsed = 2;
      continue;
    }
    if (maxTier < 3) break;

    // --- Tier 3a: Hidden Pairs ---
    for (const unit of UNITS) {
      const digitCells: number[][] = Array.from({ length: 10 }, () => []);
      for (const i of unit) {
        if (board[i] !== 0) continue;
        for (let d = 1; d <= 9; d++) {
          if (cand[i] & (1 << d)) digitCells[d].push(i);
        }
      }
      for (let d1 = 1; d1 <= 9; d1++) {
        if (digitCells[d1].length !== 2) continue;
        for (let d2 = d1 + 1; d2 <= 9; d2++) {
          if (
            digitCells[d2].length === 2 &&
            digitCells[d1][0] === digitCells[d2][0] &&
            digitCells[d1][1] === digitCells[d2][1]
          ) {
            const keep = (1 << d1) | (1 << d2);
            for (const i of digitCells[d1]) {
              if (cand[i] & ~keep) {
                cand[i] &= keep;
                progress = true;
              }
            }
          }
        }
      }
    }
    if (progress) {
      maxTierUsed = 3;
      continue;
    }

    // --- Tier 3b: Naked Triples ---
    for (const unit of UNITS) {
      const elig = unit.filter((i) => {
        const pc = board[i] === 0 ? popcount(cand[i]) : 0;
        return pc >= 2 && pc <= 3;
      });
      for (let a = 0; a < elig.length; a++) {
        for (let b = a + 1; b < elig.length; b++) {
          const ab = cand[elig[a]] | cand[elig[b]];
          if (popcount(ab) > 3) continue;
          for (let c = b + 1; c < elig.length; c++) {
            const abc = ab | cand[elig[c]];
            if (popcount(abc) === 3) {
              for (const i of unit) {
                if (i !== elig[a] && i !== elig[b] && i !== elig[c] && eliminate(i, abc)) {
                  progress = true;
                }
              }
            }
          }
        }
      }
    }
    if (progress) {
      maxTierUsed = 3;
      continue;
    }

    // --- Tier 3c: X-Wing (по строкам и по столбцам) ---
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const rowPairs: Array<{ r: number; c1: number; c2: number }> = [];
      for (let r = 0; r < 9; r++) {
        const cols: number[] = [];
        for (const i of UNITS[r]) {
          if (board[i] === 0 && (cand[i] & bit)) cols.push(COL_OF[i]);
        }
        if (cols.length === 2) rowPairs.push({ r, c1: cols[0], c2: cols[1] });
      }
      for (let a = 0; a < rowPairs.length; a++) {
        for (let b = a + 1; b < rowPairs.length; b++) {
          if (rowPairs[a].c1 === rowPairs[b].c1 && rowPairs[a].c2 === rowPairs[b].c2) {
            for (const col of [rowPairs[a].c1, rowPairs[a].c2]) {
              for (const i of UNITS[9 + col]) {
                const rr = ROW_OF[i];
                if (rr !== rowPairs[a].r && rr !== rowPairs[b].r && eliminate(i, bit)) {
                  progress = true;
                }
              }
            }
          }
        }
      }

      const colPairs: Array<{ c: number; r1: number; r2: number }> = [];
      for (let c = 0; c < 9; c++) {
        const rows: number[] = [];
        for (const i of UNITS[9 + c]) {
          if (board[i] === 0 && (cand[i] & bit)) rows.push(ROW_OF[i]);
        }
        if (rows.length === 2) colPairs.push({ c, r1: rows[0], r2: rows[1] });
      }
      for (let a = 0; a < colPairs.length; a++) {
        for (let b = a + 1; b < colPairs.length; b++) {
          if (colPairs[a].r1 === colPairs[b].r1 && colPairs[a].r2 === colPairs[b].r2) {
            for (const row of [colPairs[a].r1, colPairs[a].r2]) {
              for (const i of UNITS[row]) {
                const cc = COL_OF[i];
                if (cc !== colPairs[a].c && cc !== colPairs[b].c && eliminate(i, bit)) {
                  progress = true;
                }
              }
            }
          }
        }
      }
    }
    if (progress) {
      maxTierUsed = 3;
      continue;
    }

    break;
  }

  return { solved: remaining === 0, maxTierUsed };
}

/**
 * Проверяет корректность готового решения 9×9 (все строки, столбцы, блоки 3×3 содержат 1..9).
 */
export function isValidSolvedSudoku9x9(grid: number[][]): boolean {
  if (grid.length !== 9) return false;
  const full = ALL_DIGITS;
  for (let r = 0; r < 9; r++) {
    if (grid[r].length !== 9) return false;
    let rm = 0;
    let cm = 0;
    for (let c = 0; c < 9; c++) {
      const rv = grid[r][c];
      const cv = grid[c][r];
      if (rv < 1 || rv > 9 || cv < 1 || cv > 9) return false;
      rm |= 1 << rv;
      cm |= 1 << cv;
    }
    if (rm !== full || cm !== full) return false;
  }
  for (let br = 0; br < 9; br += 3) {
    for (let bc = 0; bc < 9; bc += 3) {
      let bm = 0;
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          bm |= 1 << grid[br + dr][bc + dc];
        }
      }
      if (bm !== full) return false;
    }
  }
  return true;
}

/**
 * Строит одно гарантированно решаемое классическое судоку 9×9 нужной сложности.
 * - Лёгкий: 38–42 начальных числа (чистые одиночки)
 * - Средний: 31–34 начальных числа (одиночки, пересечения, голые пары)
 * - Сложный: 25–28 начальных чисел (скрытые пары, тройки, X-Wing)
 */
export function generateSudoku9x9(difficulty: LogicDifficulty): SudokuPuzzle {
  const spec = SUDOKU_DIFFICULTY_SPECS[difficulty];
  const targetClues =
    spec.minClues + Math.floor(Math.random() * (spec.maxClues - spec.minClues + 1));
  let bestCandidate: {
    puzzle: Int8Array;
    solution: Int8Array;
    clues: number;
    tier: 1 | 2 | 3;
    score: number;
  } | null = null;

  const maxAttempts = difficulty === 'hard' ? 40 : 20;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = generateSolvedGrid();
    const puzzle = Int8Array.from(solution);
    let clues = 81;

    // 180°-симметричные пары клеток (плюс центральная клетка 40)
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < 40; i++) pairs.push([i, 80 - i]);
    const shuffledPairs = shuffle(pairs);
    shuffledPairs.push([40, 40]);

    // Фаза 1: симметричное удаление
    for (const [a, b] of shuffledPairs) {
      if (clues <= targetClues) break;
      const removeCount = a === b ? 1 : 2;
      if (clues - removeCount < spec.minClues) continue;

      const bakA = puzzle[a];
      const bakB = puzzle[b];
      puzzle[a] = 0;
      puzzle[b] = 0;

      const unique = countSudokuSolutions(puzzle, 2) === 1;
      const logical = unique ? solveSudokuLogically(puzzle, spec.maxTier) : { solved: false, maxTierUsed: 1 as const };

      if (unique && logical.solved) {
        clues -= removeCount;
      } else {
        puzzle[a] = bakA;
        puzzle[b] = bakB;
      }
    }

    // Фаза 2: если симметрия не дотянула до maxClues, добираем по одной клетке
    if (clues > spec.maxClues) {
      const singles = shuffle(Array.from({ length: 81 }, (_, i) => i));
      for (const i of singles) {
        if (clues <= targetClues) break;
        if (puzzle[i] === 0) continue;
        const bak = puzzle[i];
        puzzle[i] = 0;
        const unique = countSudokuSolutions(puzzle, 2) === 1;
        const logical = unique ? solveSudokuLogically(puzzle, spec.maxTier) : { solved: false, maxTierUsed: 1 as const };
        if (unique && logical.solved) {
          clues--;
        } else {
          puzzle[i] = bak;
        }
      }
    }

    const finalCheck = solveSudokuLogically(puzzle, spec.maxTier);
    if (!finalCheck.solved || countSudokuSolutions(puzzle, 2) !== 1) continue;

    // Оценка качества: попадание в диапазон подсказок + достижение нужной логической глубины
    const inRange = clues >= spec.minClues && clues <= spec.maxClues;
    const dist = Math.abs(clues - targetClues);
    const meetsTier = finalCheck.maxTierUsed >= spec.minPreferredTier;
    const score = (inRange ? 100 : 0) + (meetsTier ? 50 : 0) + finalCheck.maxTierUsed * 10 - dist * 3;

    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = {
        puzzle,
        solution,
        clues,
        tier: finalCheck.maxTierUsed,
        score,
      };
    }

    // Идеальный вариант найден — выходим сразу!
    if (inRange && meetsTier && dist <= 2) break;
  }

  // Надёжный резерв (тоже строго 9×9, 1 решение), если все попытки оказались слишком жёсткими
  if (!bestCandidate) {
    const solution = generateSolvedGrid();
    const puzzle = Int8Array.from(solution);
    let clues = 81;
    const order = shuffle(Array.from({ length: 81 }, (_, i) => i));
    for (const i of order) {
      if (clues <= spec.maxClues) break;
      const bak = puzzle[i];
      puzzle[i] = 0;
      if (countSudokuSolutions(puzzle, 2) === 1 && solveSudokuLogically(puzzle, 3).solved) {
        clues--;
      } else {
        puzzle[i] = bak;
      }
    }
    bestCandidate = {
      puzzle,
      solution,
      clues: countClues(puzzle),
      tier: solveSudokuLogically(puzzle, 3).maxTierUsed,
      score: 0,
    };
  }

  const finalClues = countClues(bestCandidate.puzzle);
  const tierLabel =
    bestCandidate.tier === 1
      ? 'Одиночки'
      : bestCandidate.tier === 2
        ? 'Одиночки, пары и пересечения'
        : 'Продвинутая логика (пары, тройки, X-Wing)';

  return {
    id: `sdk9_${difficulty}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    difficulty,
    size: 9,
    boxRows: 3,
    boxCols: 3,
    title: spec.title,
    cluesCount: finalClues,
    solverNote: `${tierLabel} • 1 решение`,
    initial: toGrid(bestCandidate.puzzle),
    solution: toGrid(bestCandidate.solution),
  };
}
