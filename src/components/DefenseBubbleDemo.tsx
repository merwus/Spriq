import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMotionEnvironment } from './useMotionEnvironment';
import {
  CheckCircle2,
  Terminal,
  XCircle,
} from 'lucide-react';

export const BUBBLE_SORT_FILENAME = 'bubble_sort.py';

export const BUBBLE_SORT_CODE = `def bubble_sort(arr: list[int]) -> list[int]:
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
print(bubble_sort([7, 3, 9, 2, 6, 4, 8, 1]))`;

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
}

export function DefenseBubbleDemo({
  docName,
  text,
}: DefenseBubbleDemoProps) {
  // Визуализация сортировки пузырьком (только просмотр, без интерактива)
  const steps = useMemo(() => buildBubbleSortSteps(INITIAL_DATA), []);
  const [stepIdx, setStepIdx] = useState(0);

  const previewRef=useRef<HTMLDivElement>(null);
  const {visible,reduced}=useMotionEnvironment(previewRef);
  const [playing,setPlaying]=useState(false);
  const running=playing&&visible&&!reduced;
  useEffect(()=>{
    const mq=window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop=(event:MediaQueryListEvent)=>{if(event.matches)setPlaying(false);};
    mq.addEventListener('change',stop);
    return ()=>mq.removeEventListener('change',stop);
  },[]);
  useEffect(()=>{
    if(!running||stepIdx>=steps.length-1)return;
    const timer=window.setTimeout(()=>{
      if(stepIdx+1>=steps.length-1)setPlaying(false);
      setStepIdx(prev=>Math.min(steps.length-1,prev+1));
    },steps[stepIdx].swapped?560:420);
    return ()=>window.clearTimeout(timer);
  },[running,stepIdx,steps]);
  function move(delta:number) {
    setPlaying(false);
    setStepIdx(i=>Math.max(0,Math.min(steps.length-1,i+delta)));
  }
  function toggle() {
    if(reduced)return;
    if(playing){setPlaying(false);return;}
    if(stepIdx>=steps.length-1)setStepIdx(0);
    setPlaying(true);
  }

  const curStep = steps[stepIdx] ?? steps[0];
  // FLIP for the bars that genuinely change positions. Values and algorithm
  // steps are never interpolated; the motion simply carries each value to its new slot.
  const barNodes=useRef(new Map<number,HTMLDivElement>());
  const barLayout=useRef<{width:number;left:Map<number,number>}>({width:0,left:new Map()});
  useLayoutEffect(()=>{
    const width=previewRef.current?.getBoundingClientRect().width??0;
    const next=new Map<number,number>();
    const previous=barLayout.current;
    const animations:Animation[]=[];
    const styles=getComputedStyle(document.documentElement);
    const raw=styles.getPropertyValue('--motion-state').trim();
    const duration=raw.endsWith('ms')?parseFloat(raw):raw.endsWith('s')?parseFloat(raw)*1000:200;
    const easing=styles.getPropertyValue('--motion-ease').trim()||'cubic-bezier(.2,.8,.2,1)';
    for(const [value,node] of barNodes.current){
      const left=node.getBoundingClientRect().left;next.set(value,left);
      const old=previous.left.get(value);
      if(visible&&!reduced&&Math.abs(width-previous.width)<1&&old!==undefined&&Math.abs(old-left)>1&&typeof node.animate==='function'){
        animations.push(node.animate([{transform:`translateX(${old-left}px)`},{transform:'translateX(0px)'}],{duration:Number.isFinite(duration)?duration:200,easing}));
      }
    }
    barLayout.current={width,left:next};
    return()=>animations.forEach(animation=>animation.cancel());
  },[curStep.arr,reduced,visible]);

  // Разбор примеров вопросов по запросу ученика
  const [qaIdx, setQaIdx] = useState(0);
  const [qaPhase, setQaPhase] = useState<'options' | 'answered'>('options');

  const curQa = PRESET_QA[qaIdx];
  const isCorrectDemo = curQa.demoPickIdx === curQa.correctIdx;

  function moveQuestion(delta:number) {
    setQaPhase('options');
    setQaIdx(i=>Math.max(0,Math.min(PRESET_QA.length-1,i+delta)));
  }

  const isCustomContent = docName !== BUBBLE_SORT_FILENAME || text !== BUBBLE_SORT_CODE;

  return (
    <div className="tools-defense-demo" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* 1. Компактный терминал с кодом сортировки пузырьком (или загруженным текстом) */}
      <div
        style={{
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
          border: '1px solid #262b33',
          background: '#0d1117',
          color: '#e6edf3',
          boxShadow: 'var(--shadow-xs)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            padding: '5px 11px',
            background: '#161b22',
            borderBottom: '1px solid #262b33',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ display: 'inline-flex', gap: 4 }} aria-hidden="true">
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
            </span>
            <Terminal size={12} color="#34d399" />
            <span className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
              {docName}
            </span>
            {!isCustomContent && (
              <span className="mono" style={{ fontSize: 9.5, padding: '0 5px', borderRadius: 999, background: 'rgba(20,184,166,0.18)', color: '#5eead4' }}>
                Python
              </span>
            )}
          </div>
          <span className="mono" style={{ fontSize: 9.5, color: '#8b949e' }}>
            Предпросмотр
          </span>
        </div>

        <div style={{ padding: '6px 0 5px', overflowX: 'hidden', userSelect: 'none' }}>
          <div className="mono" style={{ fontSize: 10.6, lineHeight: 1.3 }}>
            {text.split('\n').slice(0, 14).map((line, i) => (
              <div
                key={i}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '28px 1fr',
                  padding: '0 10px 0 0',
                }}
              >
                <span style={{ textAlign: 'right', paddingRight: 9, color: '#8b949e', userSelect: 'none' }}>
                  {i + 1}
                </span>
                <span style={{ whiteSpace: 'pre', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {docName.endsWith('.py') ? highlightPythonLine(line) : line}
                </span>
              </div>
            ))}
            {text.split('\n').length > 14 && (
              <div style={{ padding: '2px 10px 0 28px', color: '#8b949e', fontSize: 10 }}>
                … ещё {text.split('\n').length - 14} строк
              </div>
            )}
          </div>
          <div style={{ marginTop: 5, padding: '4px 10px 0', borderTop: '1px dashed #262b33', fontSize: 10.5, color: '#34d399' }} className="mono">
            $ python3 bubble_sort.py → [1, 2, 3, 4, 6, 7, 8, 9]
          </div>
        </div>
      </div>

      {/* 2. Управляемая пошаговая визуализация сортировки пузырьком */}
      <div ref={previewRef} className="card" data-testid="defense-sort-preview" data-playing={running?'true':'false'} data-step={stepIdx} style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.5 }}>Визуализация</strong>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{curStep.note}</span>
          </div>
          <span className="badge mono" style={{ fontSize: 10, padding: '1px 6px' }}>
            {curStep.comparisons} / {curStep.swaps}
          </span>
        </div>
        <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:6}}>
          <button type="button" className="btn btn-secondary btn-sm" aria-label="Предыдущий шаг сортировки" disabled={stepIdx===0} onClick={()=>move(-1)}>Назад</button>
          {!reduced&&<button type="button" className="btn btn-secondary btn-sm" aria-pressed={playing} onClick={toggle}>{playing?'Пауза':'Воспроизвести'}</button>}
          <button type="button" className="btn btn-secondary btn-sm" aria-label="Следующий шаг сортировки" disabled={stepIdx===steps.length-1} onClick={()=>move(1)}>Далее</button>
          <span className="badge mono">Шаг {stepIdx+1}/{steps.length}</span>
        </div>
        <div
          style={{
            height: 68,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 7,
            padding: '10px 9px 4px',
            borderRadius: 'var(--radius-sm)',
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
            const heightPct = Math.round((val / 9) * 58) + 14;

            let bg = 'linear-gradient(180deg, #0d9488 0%, #0f766e 100%)';
            if (isSorted) bg = 'linear-gradient(180deg, #10b981 0%, #059669 100%)';
            if (isComparing) bg = 'linear-gradient(180deg, #fbbf24 0%, #d97706 100%)';
            if (isSwapping) bg = 'linear-gradient(180deg, #4ade80 0%, #16a34a 100%)';

            return (
              <div
                key={val}
                ref={node=>{if(node)barNodes.current.set(val,node);else barNodes.current.delete(val);}}
                data-sort-value={val}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  gap: 1,
                }}
              >
                <span className="mono" style={{ fontSize: 10, fontWeight: 700, lineHeight: 1, color: isSwapping ? 'var(--success)' : isComparing ? 'var(--warning)' : 'var(--text-secondary)' }}>
                  {val}
                </span>
                <div
                  style={{
                    width: '100%',
                    height: `${heightPct}%`,
                    borderRadius: '5px 5px 2px 2px',
                    background: bg,
                    // Discrete bar values carry the algorithm state. No layout interpolation.
                    transition: 'none',
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Разбор вопросов и ответов по выбору пользователя */}
      <div
        className="card"
        style={{
          padding: '8px 12px',
          minHeight: 136,
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent mono" style={{ fontSize: 10, padding: '1px 7px' }}>
            Демо защиты • вопрос {qaIdx + 1}/{PRESET_QA.length}
          </span>
          {qaPhase === 'answered' && (
            <span
              className="badge mono"
              style={{
                fontSize: 10,
                padding: '1px 7px',
                background: isCorrectDemo ? 'var(--success-soft)' : 'var(--danger-soft)',
                borderColor: isCorrectDemo ? 'var(--success-border)' : 'var(--danger-border)',
                color: isCorrectDemo ? 'var(--success)' : 'var(--danger)',
              }}
            >
              {isCorrectDemo ? '✓ Верный ответ' : '× Ошибка и разбор'}
            </span>
          )}
        </div>

        {/* Вопрос целиком, без декоративной печати */}
        <div key={'question_'+qaIdx} className="tools-reveal" style={{ fontSize: 13, fontWeight: 700, minHeight: 20, lineHeight: 1.3 }}>
          <span>{curQa.q}</span>
        </div>

        {/* Варианты ответа — компактная сетка 2×2 */}
        {(
          <div key={'options_'+qaIdx} className="tools-reveal"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 5,
            }}
          >
            {curQa.options.map((opt, idx) => {
              const isPicked = qaPhase === 'answered' && idx === curQa.demoPickIdx;
              const isCorrect = qaPhase === 'answered' && idx === curQa.correctIdx;
              const isWrongPicked = isPicked && !isCorrect;

              return (
                <div
                  key={`${qaIdx}_${idx}`}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 11.5,
                    lineHeight: 1.25,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 5,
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
                    transition: 'background-color var(--motion-feedback) ease, border-color var(--motion-feedback) ease',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <strong className="mono" style={{ marginRight: 4, opacity: 0.7 }}>
                      {String.fromCharCode(65 + idx)}.
                    </strong>
                    {opt}
                  </span>
                  {isCorrect && <CheckCircle2 size={13} color="var(--success)" style={{ flexShrink: 0 }} />}
                  {isWrongPicked && <XCircle size={13} color="var(--danger)" style={{ flexShrink: 0 }} />}
                </div>
              );
            })}
          </div>
        )}

        <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={qaIdx===0} onClick={()=>moveQuestion(-1)}>Предыдущий вопрос</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={()=>setQaPhase(p=>p==='answered'?'options':'answered')}>{qaPhase==='answered'?'Скрыть разбор':'Показать разбор'}</button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={qaIdx===PRESET_QA.length-1} onClick={()=>moveQuestion(1)}>Следующий вопрос</button>
        </div>
        {/* Компактное пояснение */}
        {qaPhase === 'answered' && (
          <div className="tools-reveal"
            style={{
              padding: '5px 9px',
              borderRadius: 'var(--radius-sm)',
              background: isCorrectDemo ? 'var(--success-soft)' : 'var(--danger-soft)',
              border: `1px solid ${isCorrectDemo ? 'var(--success-border)' : 'var(--danger-border)'}`,
              fontSize: 11,
              lineHeight: 1.35,
              color: 'var(--text)',
            }}
          >
            <strong>{isCorrectDemo ? 'Верно: ' : 'Неверно: '}</strong>
            {curQa.explanation}
          </div>
        )}
      </div>
    </div>
  );
}
