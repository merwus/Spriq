import { useMemo, useState } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';

const SORT_DEFAULT = [38, 14, 52, 9, 41, 27, 63, 19];
const BSEARCH_ARR = [4, 9, 14, 19, 27, 38, 41, 52, 63, 78, 91];

interface SortStep {
  arr: number[];
  i: number;
  j: number;
  note: string;
  done?: boolean;
}

interface SearchStep {
  l: number;
  r: number;
  mid: number;
  note: string;
  found?: boolean;
  done?: boolean;
}

function buildInsertionSteps(input: number[]): SortStep[] {
  const a = [...input];
  const steps: SortStep[] = [
    { arr: [...a], i: 0, j: -1, note: 'Исходный массив. Начинаем Insertion Sort (лучший случай O(n), худший O(n²)).' },
  ];
  for (let i = 1; i < a.length; i++) {
    let j = i;
    while (j > 0 && a[j - 1] > a[j]) {
      const left = a[j - 1];
      const right = a[j];
      a[j - 1] = right;
      a[j] = left;
      steps.push({
        arr: [...a],
        i,
        j: j - 1,
        note: `Обмен ${left} и ${right} — сдвигаем элемент в отсортированную левую часть.`,
      });
      j--;
    }
    steps.push({
      arr: [...a],
      i,
      j,
      note: `Префикс [0..${i}] теперь отсортирован.`,
    });
  }
  steps.push({ arr: [...a], i: a.length - 1, j: -1, note: 'Массив полностью отсортирован!', done: true });
  return steps;
}

function buildBinarySearchSteps(arr: number[], target: number): SearchStep[] {
  const steps: SearchStep[] = [];
  let l = 0;
  let r = arr.length - 1;
  while (l <= r) {
    const mid = l + Math.floor((r - l) / 2);
    if (arr[mid] === target) {
      steps.push({
        l,
        r,
        mid,
        note: `arr[${mid}] = ${arr[mid]} совпадает с целью ${target}! Найдено за ${steps.length + 1} шаг(а).`,
        found: true,
        done: true,
      });
      return steps;
    }
    if (arr[mid] < target) {
      steps.push({
        l,
        r,
        mid,
        note: `arr[${mid}] = ${arr[mid]} < ${target} → отбрасываем левую половину (l = ${mid + 1}).`,
      });
      l = mid + 1;
    } else {
      steps.push({
        l,
        r,
        mid,
        note: `arr[${mid}] = ${arr[mid]} > ${target} → отбрасываем правую половину (r = ${mid - 1}).`,
      });
      r = mid - 1;
    }
  }
  steps.push({ l, r, mid: -1, note: `Элемент ${target} не найден — диапазон пуст.`, done: true });
  return steps;
}

export function AlgoVisualizer() {
  const [mode, setMode] = useState<'bsearch' | 'sort'>('bsearch');
  const [target, setTarget] = useState(52);
  const [stepIdx, setStepIdx] = useState(0);

  const sortSteps = useMemo(() => buildInsertionSteps(SORT_DEFAULT), []);
  const searchSteps = useMemo(() => buildBinarySearchSteps(BSEARCH_ARR, target), [target]);

  const activeSteps = mode === 'bsearch' ? searchSteps : sortSteps;
  const clampedIdx = Math.min(stepIdx, activeSteps.length - 1);
  const curSearch = searchSteps[Math.min(clampedIdx, searchSteps.length - 1)];
  const curSort = sortSteps[Math.min(clampedIdx, sortSteps.length - 1)];

  return (
    <div className="card" style={{ borderColor: 'rgba(2, 132, 199, 0.36)', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <strong style={{ fontSize: 15 }}>Интерактивный визуализатор</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Пошаговый разбор инварианта {mode === 'bsearch' ? 'бинарного поиска O(log n)' : 'Insertion Sort'}
          </div>
        </div>
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === 'bsearch' ? 'active' : ''}`}
            onClick={() => {
              setMode('bsearch');
              setStepIdx(0);
            }}
          >
            Бинарный поиск
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'sort' ? 'active' : ''}`}
            onClick={() => {
              setMode('sort');
              setStepIdx(0);
            }}
          >
            Сортировка вставками
          </button>
        </div>
      </div>

      {mode === 'bsearch' ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap', fontSize: 12.5 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Цель поиска:</span>
            {[9, 27, 52, 78, 50].map((v) => (
              <button
                key={v}
                type="button"
                className={`btn btn-sm ${target === v ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setTarget(v);
                  setStepIdx(0);
                }}
              >
                {v}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {BSEARCH_ARR.map((val, idx) => {
              const inRange = idx >= curSearch.l && idx <= curSearch.r;
              const isMid = idx === curSearch.mid;
              return (
                <div
                  key={idx}
                  className="mono"
                  style={{
                    minWidth: 44,
                    padding: '8px 6px',
                    borderRadius: 8,
                    textAlign: 'center',
                    border: `1.5px solid ${
                      isMid
                        ? curSearch.found
                          ? 'var(--success)'
                          : '#0284c7'
                        : inRange
                          ? 'var(--border-strong)'
                          : 'var(--border)'
                    }`,
                    background: isMid
                      ? curSearch.found
                        ? 'var(--success-soft)'
                        : 'rgba(2, 132, 199, 0.14)'
                      : 'var(--surface-subtle)',
                    opacity: inRange ? 1 : 0.35,
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{val}</div>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>[{idx}]</div>
                </div>
              );
            })}
          </div>
          <div className="card-subtle" style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Шаг {clampedIdx + 1}/{searchSteps.length}:</strong> {curSearch.note}
          </div>
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 112, padding: '8px 4px', marginBottom: 10 }}>
            {curSort.arr.map((val, idx) => {
              const isActive = idx === curSort.j || idx === curSort.i;
              const sorted = idx <= curSort.i;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>{val}</span>
                  <div
                    style={{
                      width: '100%',
                      height: Math.max(14, val * 1.25),
                      borderRadius: '6px 6px 2px 2px',
                      background: curSort.done
                        ? 'var(--success)'
                        : isActive
                          ? '#0284c7'
                          : sorted
                            ? 'rgba(2, 132, 199, 0.38)'
                            : 'var(--border-strong)',
                      transition: 'height 0.18s ease, background 0.18s ease',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="card-subtle" style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Шаг {clampedIdx + 1}/{sortSteps.length}:</strong> {curSort.note}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={clampedIdx >= activeSteps.length - 1}
          onClick={() => setStepIdx((s) => Math.min(s + 1, activeSteps.length - 1))}
        >
          <StepForward size={14} /> Следующий шаг
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setStepIdx(0)}
        >
          <RotateCcw size={14} /> С начала
        </button>
      </div>
    </div>
  );
}
