import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  XCircle,
} from 'lucide-react';

export const BUBBLE_SORT_FILENAME = 'bubble_sort.py';

export const BUBBLE_SORT_CODE = `def bubble_sort(arr: list[int]) -> list[int]:
    """Сортировка пузырьком с ранним выходом."""
    nums = arr.copy()
    n = len(nums)

    for i in range(n - 1):
        swapped = False
        for j in range(n - 1 - i):
            if nums[j] > nums[j + 1]:
                nums[j], nums[j + 1] = nums[j + 1], nums[j]
                swapped = True
        if not swapped:
            break

    return nums


if __name__ == "__main__":
    data = [7, 3, 9, 2, 6, 4, 8, 1]
    print("Исходный:", data)
    print("Отсортирован:", bubble_sort(data))`;

interface SortStep {
  arr: number[];
  comparing: [number, number] | null;
  swapped: boolean;
  sortedFrom: number;
  pass: number;
  comparisons: number;
  swaps: number;
  note: string;
}

const INITIAL_DATA = [7, 3, 9, 2, 6, 4, 8, 1];

function buildBubbleSortSteps(initial: number[]): SortStep[] {
  const arr = [...initial];
  const n = arr.length;
  const steps: SortStep[] = [
    {
      arr: [...arr],
      comparing: null,
      swapped: false,
      sortedFrom: n,
      pass: 0,
      comparisons: 0,
      swaps: 0,
      note: 'Старт: начинаем сравнение соседних элементов',
    },
  ];
  let comparisons = 0;
  let swaps = 0;

  for (let i = 0; i < n - 1; i++) {
    let anySwap = false;
    for (let j = 0; j < n - 1 - i; j++) {
      comparisons += 1;
      const shouldSwap = arr[j] > arr[j + 1];
      steps.push({
        arr: [...arr],
        comparing: [j, j + 1],
        swapped: false,
        sortedFrom: n - i,
        pass: i + 1,
        comparisons,
        swaps,
        note: `Проход ${i + 1}: сравниваем ${arr[j]} и ${arr[j + 1]}`,
      });
      if (shouldSwap) {
        const left = arr[j];
        const right = arr[j + 1];
        arr[j] = right;
        arr[j + 1] = left;
        swaps += 1;
        anySwap = true;
        steps.push({
          arr: [...arr],
          comparing: [j, j + 1],
          swapped: true,
          sortedFrom: n - i,
          pass: i + 1,
          comparisons,
          swaps,
          note: `Обмен: ${left} > ${right} → меняем местами`,
        });
      }
    }
    if (!anySwap) break;
  }

  steps.push({
    arr: [...arr],
    comparing: null,
    swapped: false,
    sortedFrom: 0,
    pass: n - 1,
    comparisons,
    swaps,
    note: 'Готово: массив полностью отсортирован!',
  });

  return steps;
}

interface DemoQuestion {
  q: string;
  options: string[];
  correctIdx: number;
  demoPickIdx: number; // чередуем: правильный -> неправильный -> правильный -> неправильный
  explanation: string;
}

const PRESET_QA: DemoQuestion[] = [
  {
    q: 'Какова временная сложность алгоритма в худшем случае?',
    options: ['O(n log n)', 'O(n²)', 'O(n)', 'O(log n)'],
    correctIdx: 1,
    demoPickIdx: 1, // Правильный ответ
    explanation: 'Два вложенных цикла выполняют до n·(n−1)/2 сравнений — квадратичная сложность O(n²).',
  },
  {
    q: 'Зачем в функции используется флаг swapped?',
    options: [
      'Чтобы сортировать массив по убыванию',
      'Для досрочного выхода, если массив уже отсортирован',
      'Для выделения памяти под копию списка',
      'Чтобы ускорить худший случай до O(n)',
    ],
    correctIdx: 1,
    demoPickIdx: 0, // Неправильный ответ
    explanation: 'Флаг swapped завершает цикл досрочно при отсутствии обменов — лучший случай становится O(n).',
  },
  {
    q: 'Сколько дополнительной памяти занимает arr.copy()?',
    options: ['O(1)', 'O(n)', 'O(n²)', 'O(log n)'],
    correctIdx: 1,
    demoPickIdx: 1, // Правильный ответ
    explanation: 'Копия списка из n элементов требует линейную дополнительную память O(n).',
  },
  {
    q: 'Что происходит после завершения каждого внешнего прохода i?',
    options: [
      'Минимальный элемент оказывается в начале массива',
      'Крупнейший элемент неотсортированной части встаёт на своё место справа',
      'Массив автоматически разбивается пополам',
      'Все элементы уже гарантированно упорядочены',
    ],
    correctIdx: 1,
    demoPickIdx: 2, // Неправильный ответ
    explanation: 'Как пузырёк воздуха, самый большой элемент «всплывает» к концу неотсортированной части.',
  },
];

function highlightPythonLine(line: string): React.ReactNode {
  const trimmed = line.trim();
  if (trimmed.startsWith('"""') || trimmed.startsWith('#')) {
    return <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>{line}</span>;
  }
  const kwRx = /\b(def|for|in|if|not|break|return|True|False|list|int|range|len|print)\b/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = kwRx.exec(line)) !== null) {
    if (m.index > last) {
      parts.push(<span key={`t_${last}`}>{line.slice(last, m.index)}</span>);
    }
    const word = m[0];
    const color = ['list', 'int', 'range', 'len', 'print'].includes(word)
      ? '#67e8f9'
      : ['True', 'False'].includes(word)
        ? '#fca5a5'
        : '#c4b5fd';
    parts.push(<span key={`k_${m.index}`} style={{ color, fontWeight: 600 }}>{word}</span>);
    last = m.index + word.length;
  }
  if (last < line.length) parts.push(<span key="tail">{line.slice(last)}</span>);
  return parts;
}

interface DefenseBubbleDemoProps {
  docName: string;
  text: string;
  onChangeDocName: (name: string) => void;
  onChangeText: (text: string) => void;
}

export function DefenseBubbleDemo({
  docName,
  text,
  onChangeDocName,
  onChangeText,
}: DefenseBubbleDemoProps) {
  const [editingManual, setEditingManual] = useState(false);

  // Визуализация сортировки пузырьком
  const steps = useMemo(() => buildBubbleSortSteps(INITIAL_DATA), []);
  const [stepIdx, setStepIdx] = useState(0);
  const [sortPlaying, setSortPlaying] = useState(true);

  useEffect(() => {
    if (!sortPlaying) return;
    const isLast = stepIdx >= steps.length - 1;
    const delay = isLast ? 1800 : steps[stepIdx].swapped ? 520 : 380;
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => (prev + 1 >= steps.length ? 0 : prev + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [sortPlaying, stepIdx, steps]);

  const curStep = steps[stepIdx] ?? steps[0];

  // Заготовленная анимация вопросов и ответов (по очереди: верный -> неверный)
  const [qaIdx, setQaIdx] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [qaPhase, setQaPhase] = useState<'typing' | 'options' | 'answered'>('typing');

  const curQa = PRESET_QA[qaIdx];
  const isCorrectDemo = curQa.demoPickIdx === curQa.correctIdx;

  useEffect(() => {
    if (qaPhase === 'typing') {
      if (typedLen < curQa.q.length) {
        const t = window.setTimeout(() => setTypedLen((n) => n + 1), 36);
        return () => window.clearTimeout(t);
      }
      const t = window.setTimeout(() => setQaPhase('options'), 420);
      return () => window.clearTimeout(t);
    }

    if (qaPhase === 'options') {
      const t = window.setTimeout(() => setQaPhase('answered'), 1050);
      return () => window.clearTimeout(t);
    }

    const t = window.setTimeout(() => {
      setQaIdx((i) => (i + 1) % PRESET_QA.length);
      setTypedLen(0);
      setQaPhase('typing');
    }, 2900);
    return () => window.clearTimeout(t);
  }, [qaPhase, typedLen, curQa.q.length]);

  const isCustomContent = docName !== BUBBLE_SORT_FILENAME || text !== BUBBLE_SORT_CODE;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 1. Терминал с кодом сортировки пузырьком (или загруженным текстом) */}
      <div
        style={{
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          border: '1px solid #262b33',
          background: '#0d1117',
          color: '#e6edf3',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            padding: '9px 14px',
            background: '#161b22',
            borderBottom: '1px solid #262b33',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ display: 'inline-flex', gap: 5 }} aria-hidden="true">
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f59e0b' }} />
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#10b981' }} />
            </span>
            <Terminal size={13} color="#34d399" />
            <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
              {docName}
            </span>
            {!isCustomContent && (
              <span className="mono" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 999, background: 'rgba(20,184,166,0.18)', color: '#5eead4' }}>
                пример Python
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              onClick={() => setEditingManual((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid #30363d',
                background: editingManual ? '#1f6feb' : '#21262d',
                color: '#e6edf3',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              <Edit3 size={11} /> {editingManual ? 'Просмотр' : 'Править'}
            </button>
            {isCustomContent && (
              <button
                type="button"
                onClick={() => {
                  onChangeDocName(BUBBLE_SORT_FILENAME);
                  onChangeText(BUBBLE_SORT_CODE);
                  setEditingManual(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 6,
                  border: '1px solid #30363d',
                  background: '#21262d',
                  color: '#cbd5e1',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={11} /> К примеру
              </button>
            )}
          </div>
        </div>

        {editingManual ? (
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              value={docName}
              onChange={(e) => onChangeDocName(e.target.value)}
              placeholder="Название документа"
              className="mono"
              style={{
                background: '#010409',
                color: '#e6edf3',
                border: '1px solid #30363d',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 12,
              }}
            />
            <textarea
              value={text}
              onChange={(e) => onChangeText(e.target.value)}
              className="mono"
              rows={11}
              style={{
                background: '#010409',
                color: '#e6edf3',
                border: '1px solid #30363d',
                borderRadius: 6,
                padding: '10px 12px',
                fontSize: 12,
                lineHeight: 1.55,
                resize: 'vertical',
              }}
            />
          </div>
        ) : (
          <div style={{ padding: '12px 0', overflowX: 'auto' }}>
            <div className="mono" style={{ fontSize: 12, lineHeight: 1.58 }}>
              {text.split('\n').slice(0, 22).map((line, i) => (
                <div
                  key={i}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '38px 1fr',
                    padding: '0 14px 0 0',
                  }}
                >
                  <span style={{ textAlign: 'right', paddingRight: 12, color: '#484f58', userSelect: 'none' }}>
                    {i + 1}
                  </span>
                  <span style={{ whiteSpace: 'pre' }}>
                    {docName.endsWith('.py') ? highlightPythonLine(line) : line}
                  </span>
                </div>
              ))}
              {text.split('\n').length > 22 && (
                <div style={{ padding: '4px 14px 0 38px', color: '#8b949e', fontSize: 11 }}>
                  … ещё {text.split('\n').length - 22} строк (нажмите «Править» для полного текста)
                </div>
              )}
            </div>
            <div style={{ marginTop: 10, padding: '8px 14px 0', borderTop: '1px dashed #262b33', fontSize: 11.5, color: '#34d399' }} className="mono">
              $ python3 bubble_sort.py → [1, 2, 3, 4, 6, 7, 8, 9]
            </div>
          </div>
        )}
      </div>

      {/* 2. Анимация-визуализация сортировки пузырьком */}
      <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 13.5 }}>Визуализация bubble_sort</strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{curStep.note}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="badge mono" style={{ fontSize: 10.5 }}>
              Сравн.: {curStep.comparisons} • Обм.: {curStep.swaps}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 7px' }}
              onClick={() => setSortPlaying((p) => !p)}
              aria-label={sortPlaying ? 'Пауза' : 'Пуск'}
            >
              {sortPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '4px 7px' }}
              onClick={() => {
                setStepIdx(0);
                setSortPlaying(true);
              }}
              aria-label="Сначала"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        <div
          style={{
            height: 116,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 8,
            padding: '10px 10px 6px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          {curStep.arr.map((val, idx) => {
            const isComparing =
              curStep.comparing !== null &&
              (curStep.comparing[0] === idx || curStep.comparing[1] === idx);
            const isSwapping = isComparing && curStep.swapped;
            const isSorted = idx >= curStep.sortedFrom;
            const heightPct = Math.round((val / 9) * 86) + 14;

            let bg = 'linear-gradient(180deg, #0d9488 0%, #0f766e 100%)';
            if (isSorted) bg = 'linear-gradient(180deg, #10b981 0%, #059669 100%)';
            if (isComparing) bg = 'linear-gradient(180deg, #fbbf24 0%, #d97706 100%)';
            if (isSwapping) bg = 'linear-gradient(180deg, #fb7185 0%, #e11d48 100%)';

            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  gap: 3,
                }}
              >
                <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: isSwapping ? 'var(--danger)' : isComparing ? 'var(--warning)' : 'var(--text-secondary)' }}>
                  {val}
                </span>
                <div
                  style={{
                    width: '100%',
                    height: `${heightPct}%`,
                    borderRadius: '6px 6px 3px 3px',
                    background: bg,
                    transform: isSwapping
                      ? 'translateY(-6px) scaleX(1.06)'
                      : isComparing
                        ? 'translateY(-3px)'
                        : 'translateY(0)',
                    boxShadow: isSwapping
                      ? '0 6px 14px rgba(225, 29, 72, 0.35)'
                      : isComparing
                        ? '0 4px 10px rgba(217, 119, 6, 0.28)'
                        : 'none',
                    transition: 'height 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms ease, background 200ms ease',
                  }}
                />
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: '#0f766e' }} /> Не отсортирован
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: '#d97706' }} /> Сравнение
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: '#e11d48' }} /> Обмен
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: '#059669' }} /> На месте
          </span>
        </div>
      </div>

      {/* 3. Заготовленная анимация вопросов и автоответов (правильный ↔ неправильный) */}
      <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent mono" style={{ fontSize: 10.5 }}>
            Демо защиты • вопрос {qaIdx + 1}/{PRESET_QA.length}
          </span>
          {qaPhase === 'answered' && (
            <span
              className={`badge ${isCorrectDemo ? 'badge-success' : 'badge-warning'}`}
              style={{
                fontSize: 10.5,
                color: isCorrectDemo ? 'var(--success)' : 'var(--danger)',
              }}
            >
              {isCorrectDemo ? 'Пример: верный ответ' : 'Пример: ошибка и разбор'}
            </span>
          )}
        </div>

        {/* Печатающийся вопрос */}
        <div style={{ fontSize: 14.5, fontWeight: 700, minHeight: 42, lineHeight: 1.45 }}>
          <span>{curQa.q.slice(0, typedLen)}</span>
          {qaPhase === 'typing' && <span className="typing-cursor">|</span>}
        </div>

        {/* Варианты ответа */}
        {qaPhase !== 'typing' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, animation: 'fadeSlide 0.2s ease' }}>
            {curQa.options.map((opt, idx) => {
              const isPicked = qaPhase === 'answered' && idx === curQa.demoPickIdx;
              const isCorrect = qaPhase === 'answered' && idx === curQa.correctIdx;
              const isWrongPicked = isPicked && !isCorrect;

              return (
                <div
                  key={`${qaIdx}_${idx}`}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 12.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    border: `1.5px solid ${
                      isCorrect
                        ? 'var(--success)'
                        : isWrongPicked
                          ? 'var(--danger)'
                          : 'var(--border)'
                    }`,
                    background: isCorrect
                      ? 'var(--success-soft)'
                      : isWrongPicked
                        ? 'var(--danger-soft)'
                        : 'var(--surface-subtle)',
                    fontWeight: isCorrect || isWrongPicked ? 600 : 400,
                    transform: isPicked ? 'translateX(4px)' : 'none',
                    transition: 'all 220ms ease',
                  }}
                >
                  <span>
                    <strong className="mono" style={{ marginRight: 6, opacity: 0.7 }}>
                      {String.fromCharCode(65 + idx)}.
                    </strong>
                    {opt}
                  </span>
                  {isCorrect && <CheckCircle2 size={15} color="var(--success)" style={{ flexShrink: 0 }} />}
                  {isWrongPicked && <XCircle size={15} color="var(--danger)" style={{ flexShrink: 0 }} />}
                </div>
              );
            })}
          </div>
        )}

        {/* Пояснение после автоответа */}
        {qaPhase === 'answered' && (
          <div
            style={{
              padding: '8px 11px',
              borderRadius: 'var(--radius-sm)',
              background: isCorrectDemo ? 'var(--success-soft)' : 'var(--danger-soft)',
              border: `1px solid ${isCorrectDemo ? 'var(--success-border)' : 'var(--danger-border)'}`,
              fontSize: 12,
              lineHeight: 1.5,
              color: 'var(--text)',
              animation: 'fadeSlide 0.22s ease',
            }}
          >
            <strong>{isCorrectDemo ? 'Верно! ' : 'Неверно — разбор: '}</strong>
            {curQa.explanation}
          </div>
        )}
      </div>
    </div>
  );
}
