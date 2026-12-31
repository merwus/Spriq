import { useMemo, useState } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';

const SORT_DEFAULT = [38, 14, 52, 9, 41, 27, 63, 19];
const BSEARCH_ARR = [4, 9, 14, 19, 27, 38, 41, 52, 63, 78, 91];

interface GraphNode {
  id: string;
  x: number;
  y: number;
}
interface GraphEdge {
  from: string;
  to: string;
  w: number;
}

const GRAPH_NODES: GraphNode[] = [
  { id: 'A', x: 70, y: 110 },
  { id: 'B', x: 185, y: 45 },
  { id: 'C', x: 185, y: 175 },
  { id: 'D', x: 325, y: 45 },
  { id: 'E', x: 325, y: 175 },
  { id: 'F', x: 440, y: 110 },
];

const GRAPH_EDGES: GraphEdge[] = [
  { from: 'A', to: 'B', w: 4 },
  { from: 'A', to: 'C', w: 2 },
  { from: 'C', to: 'B', w: 1 },
  { from: 'B', to: 'D', w: 5 },
  { from: 'C', to: 'E', w: 8 },
  { from: 'B', to: 'E', w: 10 },
  { from: 'D', to: 'F', w: 2 },
  { from: 'E', to: 'D', w: 2 },
  { from: 'E', to: 'F', w: 3 },
];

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
}

interface GraphStep {
  current: string | null;
  visited: string[];
  frontier: string[];
  distances?: Record<string, number>;
  note: string;
}

function buildAdj(): Record<string, Array<{ to: string; w: number }>> {
  const adj: Record<string, Array<{ to: string; w: number }>> = {};
  for (const n of GRAPH_NODES) adj[n.id] = [];
  for (const e of GRAPH_EDGES) {
    adj[e.from].push({ to: e.to, w: e.w });
  }
  return adj;
}

function buildBfsSteps(): GraphStep[] {
  const adj = buildAdj();
  const visited = new Set<string>(['A']);
  const queue = ['A'];
  const order: string[] = [];
  const steps: GraphStep[] = [
    { current: null, visited: [], frontier: ['A'], note: 'Старт BFS: кладём A в очередь (FIFO) и сразу помечаем visited.' },
  ];
  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    for (const edge of adj[u]) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push(edge.to);
      }
    }
    steps.push({
      current: u,
      visited: [...order],
      frontier: [...queue],
      note: `Обработана вершина ${u}. Очередь: [${queue.join(', ') || 'пусто'}].`,
    });
  }
  return steps;
}

function buildDfsSteps(): GraphStep[] {
  const adj = buildAdj();
  const visited = new Set<string>();
  const stack = ['A'];
  const order: string[] = [];
  const steps: GraphStep[] = [
    { current: null, visited: [], frontier: ['A'], note: 'Старт DFS: кладём A в стек (LIFO).' },
  ];
  while (stack.length > 0) {
    const u = stack.pop()!;
    if (visited.has(u)) continue;
    visited.add(u);
    order.push(u);
    for (const edge of [...adj[u]].reverse()) {
      if (!visited.has(edge.to)) stack.push(edge.to);
    }
    steps.push({
      current: u,
      visited: [...order],
      frontier: [...stack],
      note: `Погружаемся в ${u}. Стек: [${stack.join(', ') || 'пусто'}].`,
    });
  }
  return steps;
}

function buildDijkstraSteps(): GraphStep[] {
  const adj = buildAdj();
  const dist: Record<string, number> = {};
  for (const n of GRAPH_NODES) dist[n.id] = Infinity;
  dist.A = 0;
  const settled = new Set<string>();
  const pq: Array<{ id: string; d: number }> = [{ id: 'A', d: 0 }];
  const steps: GraphStep[] = [
    {
      current: null,
      visited: [],
      frontier: ['A(0)'],
      distances: { ...dist },
      note: 'Старт Дейкстры: dist[A] = 0, остальные ∞.',
    },
  ];
  while (pq.length > 0) {
    pq.sort((a, b) => a.d - b.d);
    const { id: u, d } = pq.shift()!;
    if (settled.has(u)) continue;
    settled.add(u);
    for (const e of adj[u]) {
      const nd = d + e.w;
      if (nd < dist[e.to]) {
        dist[e.to] = nd;
        pq.push({ id: e.to, d: nd });
      }
    }
    steps.push({
      current: u,
      visited: Array.from(settled),
      frontier: pq.filter((x) => !settled.has(x.id)).map((x) => `${x.id}(${x.d})`),
      distances: { ...dist },
      note: `Фиксируем кратчайшее расстояние до ${u} = ${d} и релаксируем исходящие рёбра.`,
    });
  }
  return steps;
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
      steps.push({ arr: [...a], i, j: j - 1, note: `Обмен ${left} и ${right}.` });
      j--;
    }
    steps.push({ arr: [...a], i, j, note: `Префикс [0..${i}] отсортирован.` });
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
      steps.push({ l, r, mid, note: `arr[${mid}] = ${arr[mid]} найдено за ${steps.length + 1} шаг(а)!`, found: true });
      return steps;
    }
    if (arr[mid] < target) {
      steps.push({ l, r, mid, note: `arr[${mid}] = ${arr[mid]} < ${target} → l = ${mid + 1}.` });
      l = mid + 1;
    } else {
      steps.push({ l, r, mid, note: `arr[${mid}] = ${arr[mid]} > ${target} → r = ${mid - 1}.` });
      r = mid - 1;
    }
  }
  steps.push({ l, r, mid: -1, note: `Элемент ${target} не найден.` });
  return steps;
}

type VizMode = 'bsearch' | 'sort' | 'bfs' | 'dfs' | 'dijkstra' | 'hashmap';

export function AlgoVisualizer() {
  const [mode, setMode] = useState<VizMode>('bsearch');
  const [target, setTarget] = useState(52);
  const [stepIdx, setStepIdx] = useState(0);
  const [hashInput, setHashInput] = useState('spriq');
  const [buckets, setBuckets] = useState<string[][]>(() => [[], ['sql'], ['go', 'py'], [], ['ts'], [], []]);

  const sortSteps = useMemo(() => buildInsertionSteps(SORT_DEFAULT), []);
  const searchSteps = useMemo(() => buildBinarySearchSteps(BSEARCH_ARR, target), [target]);
  const bfsSteps = useMemo(() => buildBfsSteps(), []);
  const dfsSteps = useMemo(() => buildDfsSteps(), []);
  const dijkstraSteps = useMemo(() => buildDijkstraSteps(), []);

  const stepListLen =
    mode === 'bsearch'
      ? searchSteps.length
      : mode === 'sort'
        ? sortSteps.length
        : mode === 'bfs'
          ? bfsSteps.length
          : mode === 'dfs'
            ? dfsSteps.length
            : mode === 'dijkstra'
              ? dijkstraSteps.length
              : 1;

  const clampedIdx = Math.min(stepIdx, stepListLen - 1);
  const curSearch = searchSteps[Math.min(clampedIdx, searchSteps.length - 1)];
  const curSort = sortSteps[Math.min(clampedIdx, sortSteps.length - 1)];
  const curGraph =
    mode === 'bfs'
      ? bfsSteps[Math.min(clampedIdx, bfsSteps.length - 1)]
      : mode === 'dfs'
        ? dfsSteps[Math.min(clampedIdx, dfsSteps.length - 1)]
        : dijkstraSteps[Math.min(clampedIdx, dijkstraSteps.length - 1)];

  function simpleHash(key: string): number {
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 7;
    return h;
  }

  function insertHashKey() {
    const k = hashInput.trim();
    if (!k) return;
    const idx = simpleHash(k);
    setBuckets((prev) =>
      prev.map((b, bi) => (bi === idx && !b.includes(k) ? [...b, k] : b)),
    );
    setHashInput('');
  }

  return (
    <div className="card learning-widget algo-visualizer">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="learning-kicker">ИНТЕРАКТИВНАЯ ПРАКТИКА</span><strong className="learning-widget-title">Интерактивный визуализатор</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Пошаговый разбор алгоритмов и структур данных
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(
            [
              ['bsearch', 'Бинарный поиск'],
              ['sort', 'Сортировка'],
              ['bfs', 'BFS'],
              ['dfs', 'DFS'],
              ['dijkstra', 'Дейкстра'],
              ['hashmap', 'HashMap'],
            ] as Array<[VizMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`btn btn-sm ${mode === id ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={mode===id}
              onClick={() => {
                setMode(id);
                setStepIdx(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'bsearch' && (
        <div className="learning-state-enter">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, flexWrap: 'wrap', fontSize: 12.5 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Цель:</span>
            {[9, 27, 52, 78, 50].map((v) => (
              <button
                key={v}
                type="button"
                className={`btn btn-sm ${target === v ? 'btn-ink' : 'btn-secondary'}`} aria-pressed={target===v}
                onClick={() => {
                  setTarget(v);
                  setStepIdx(0);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="algo-array" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {BSEARCH_ARR.map((val, idx) => {
              const inRange = idx >= curSearch.l && idx <= curSearch.r;
              const isMid = idx === curSearch.mid;
              return (
                <div
                  key={idx}
                  className="mono algo-cell" data-state={isMid?'current':inRange?'candidate':'excluded'} aria-label={`${val}, индекс ${idx}${isMid?', текущий':inRange?', в диапазоне':', исключён'}`}
                  style={{
                    minWidth: 42,
                    padding: '7px 6px',
                    borderRadius: 8,
                    textAlign: 'center',
                    border: `1.5px solid ${isMid ? (curSearch.found ? 'var(--success)' : '#0284c7') : 'var(--border)'}`,
                    background: isMid ? (curSearch.found ? 'var(--success-soft)' : 'rgba(2,132,199,0.14)') : 'var(--surface-subtle)',
                    opacity: 1,
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{val}</div>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>[{idx}]</div>
                </div>
              );
            })}
          </div>
          <div className="card-subtle algo-step-note" role="status" style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Шаг {clampedIdx + 1}/{searchSteps.length}:</strong> <span key={`${target}:${clampedIdx}`} className="learning-value-change">{curSearch.note}</span>
          </div>
        </div>
      )}

      {mode === 'sort' && (
        <div className="learning-state-enter">
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 112, padding: '8px 4px', marginBottom: 10 }}>
            {curSort.arr.map((val, idx) => (
              <div key={idx} className="algo-sort-column" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>{val}</span>
                <div
                  aria-hidden="true" className="algo-sort-bar"
                  style={{
                    width: '100%',
                    height: 80,
                    transform: `scaleY(${Math.min(1, Math.max(14, val * 1.25) / 80)})`,
                    borderRadius: '6px 6px 2px 2px',
                    background: curSort.done
                      ? 'var(--success)'
                      : idx === curSort.j || idx === curSort.i
                        ? '#0284c7'
                        : idx <= curSort.i
                          ? 'rgba(2,132,199,0.38)'
                          : 'var(--border-strong)',
                  }}
                />
              </div>
            ))}
          </div>
          <div className="card-subtle algo-step-note" role="status" style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Шаг {clampedIdx + 1}/{sortSteps.length}:</strong> <span key={clampedIdx} className="learning-value-change">{curSort.note}</span>
          </div>
        </div>
      )}

      {(mode === 'bfs' || mode === 'dfs' || mode === 'dijkstra') && (
        <div className="learning-state-enter" key={mode}>
          <div style={{ overflowX: 'auto', marginBottom: 10 }}>
            <svg viewBox="0 0 510 220" role="img" aria-label={`Граф ${mode}: текущая вершина ${curGraph.current??'нет'}, посещены ${curGraph.visited.join(', ')||'нет'}`} className="algo-graph" style={{ display: 'block', margin: '0 auto', width: '100%', maxWidth: 510, height: 'auto' }}>
              {GRAPH_EDGES.map((e) => {
                const n1 = GRAPH_NODES.find((n) => n.id === e.from)!;
                const n2 = GRAPH_NODES.find((n) => n.id === e.to)!;
                const mx = (n1.x + n2.x) / 2;
                const my = (n1.y + n2.y) / 2;
                const active = curGraph.visited.includes(e.from) && curGraph.visited.includes(e.to);
                return (
                  <g key={`${e.from}_${e.to}`}>
                    <line
                      x1={n1.x}
                      y1={n1.y}
                      x2={n2.x}
                      y2={n2.y}
                      stroke={active ? '#0284c7' : 'var(--border-strong)'}
                      strokeWidth={active ? 2.6 : 1.7}
                    />
                    {mode === 'dijkstra' && (
                      <g>
                        <circle cx={mx} cy={my} r={11} fill="var(--surface)" stroke="var(--border-strong)" />
                        <text x={mx} y={my + 4} textAnchor="middle" fontSize="11" fill="var(--text)" className="mono">
                          {e.w}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {GRAPH_NODES.map((n) => {
                const isCur = curGraph.current === n.id;
                const isVisited = curGraph.visited.includes(n.id);
                const dVal = curGraph.distances?.[n.id];
                return (
                  <g key={n.id}>
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={24}
                      fill={isCur ? '#0284c7' : isVisited ? 'rgba(2,132,199,0.22)' : 'var(--surface)'}
                      stroke={isCur || isVisited ? '#0284c7' : 'var(--border-strong)'}
                      strokeWidth={isCur ? 3 : 2}
                    />
                    <text
                      x={n.x}
                      y={n.y + 5}
                      textAnchor="middle"
                      fontSize="14"
                      fontWeight="700"
                      fill={isCur ? '#fff' : 'var(--text)'}
                      className="mono"
                    >
                      {n.id}
                    </text>
                    {mode === 'dijkstra' && dVal !== undefined && (
                      <text x={n.x} y={n.y + 40} textAnchor="middle" fontSize="11" fill="var(--accent)" className="mono">
                        d={Number.isFinite(dVal) ? dVal : '∞'}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="card-subtle algo-step-note" role="status" style={{ fontSize: 13, marginBottom: 12 }}>
            <strong>Шаг {clampedIdx + 1}/{stepListLen}:</strong> <span key={`${mode}:${clampedIdx}`} className="learning-value-change">{curGraph.note}</span>
          </div>
        </div>
      )}

      {mode === 'hashmap' && (
        <div className="learning-state-enter">
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <input
              className="input mono"
              style={{ maxWidth: 200 }}
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && insertHashKey()}
              aria-label="Ключ для хэш-таблицы" placeholder="Новый ключ…"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={insertHashKey}>
              Вставить (hash % 7)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setBuckets([[], [], [], [], [], [], []])}
            >
              Очистить
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {buckets.map((b, bi) => (
              <div key={bi} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge mono" style={{ minWidth: 36, justifyContent: 'center' }}>[{bi}]</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {b.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>empty</span>
                  ) : (
                    b.map((key, ki) => (
                      <span
                        key={key}
                        className="mono algo-hash-key"
                        style={{
                          padding: '3px 9px',
                          borderRadius: 6,
                          fontSize: 12,
                          background: ki > 0 ? 'var(--warning-soft)' : 'rgba(2,132,199,0.14)',
                          border: `1px solid ${ki > 0 ? 'var(--warning-border)' : 'rgba(2,132,199,0.36)'}`,
                        }}
                      >
                        {key} {ki > 0 ? '(коллизия)' : ''}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode !== 'hashmap' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={clampedIdx >= stepListLen - 1}
            onClick={() => setStepIdx((s) => Math.min(s + 1, stepListLen - 1))}
          >
            <StepForward size={14} /> Следующий шаг
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStepIdx(0)}>
            <RotateCcw size={14} /> С начала
          </button>
        </div>
      )}
    </div>
  );
}
