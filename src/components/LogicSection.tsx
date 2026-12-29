import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import {
  LOGIC_QUIZ_BANK,
  LOGIC_TYPE_META,
  VERIFIED_SUDOKU_LIST,
  type LogicDifficulty,
  type LogicTaskType,
  type SudokuPuzzle,
} from '../data/logicBank';

interface LogicSectionProps {
  onResult: (correct: boolean) => void;
}

// 7-сегментный SVG-рендер спичек для цифр 0..9 и знаков +, -, =
const SEG_MAP: Record<string, string[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '1': ['b', 'c'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '4': ['f', 'g', 'b', 'c'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  '7': ['a', 'b', 'c'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'c', 'd', 'f', 'g'],
};

function MatchStickChar({ ch }: { ch: string }) {
  if (ch === ' ') return <div style={{ width: 10 }} />;
  if (ch === '+' || ch === '−' || ch === '-' || ch === '=') {
    return (
      <svg width="32" height="58" viewBox="0 0 32 58" aria-label={ch}>
        {(ch === '+' || ch === '−' || ch === '-') && (
          <line x1="6" y1="29" x2="26" y2="29" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
        )}
        {ch === '+' && (
          <line x1="16" y1="19" x2="16" y2="39" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
        )}
        {ch === '=' && (
          <>
            <line x1="6" y1="23" x2="26" y2="23" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
            <line x1="6" y1="35" x2="26" y2="35" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
          </>
        )}
      </svg>
    );
  }
  const active = new Set(SEG_MAP[ch] ?? []);
  const seg = (on: boolean) => (on ? '#b45309' : 'rgba(148,163,184,0.16)');
  return (
    <svg width="36" height="58" viewBox="0 0 36 58" aria-label={ch}>
      <line x1="8" y1="6" x2="28" y2="6" stroke={seg(active.has('a'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="30" y1="9" x2="30" y2="26" stroke={seg(active.has('b'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="30" y1="32" x2="30" y2="49" stroke={seg(active.has('c'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="8" y1="52" x2="28" y2="52" stroke={seg(active.has('d'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="6" y1="32" x2="6" y2="49" stroke={seg(active.has('e'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="6" y1="9" x2="6" y2="26" stroke={seg(active.has('f'))} strokeWidth="5" strokeLinecap="round" />
      <line x1="8" y1="29" x2="28" y2="29" stroke={seg(active.has('g'))} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function SudokuWidget({
  puzzle,
  onSolved,
}: {
  puzzle: SudokuPuzzle;
  onSolved: (ok: boolean) => void;
}) {
  const [board, setBoard] = useState<number[][]>(() => puzzle.initial.map((r) => [...r]));
  const [checked, setChecked] = useState<'idle' | 'ok' | 'err'>('idle');
  const [activeCell, setActiveCell] = useState<[number, number] | null>(null);

  function setValue(val: number) {
    if (!activeCell) return;
    const [r, c] = activeCell;
    if (puzzle.initial[r][c] !== 0) return;
    setBoard((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? val : v)) : row)));
    setChecked('idle');
  }

  function getBoxDims(size: number): [number, number] {
    if (size === 4) return [2, 2];
    if (size === 6) return [2, 3];
    return [3, 3];
  }

  function hasConflict(r: number, c: number, val: number): boolean {
    if (val === 0) return false;
    for (let i = 0; i < puzzle.size; i++) {
      if (i !== c && board[r][i] === val) return true;
      if (i !== r && board[i][c] === val) return true;
    }
    const [boxRows, boxCols] = getBoxDims(puzzle.size);
    const startR = Math.floor(r / boxRows) * boxRows;
    const startC = Math.floor(c / boxCols) * boxCols;
    for (let rr = startR; rr < startR + boxRows; rr++) {
      for (let cc = startC; cc < startC + boxCols; cc++) {
        if ((rr !== r || cc !== c) && board[rr][cc] === val) return true;
      }
    }
    return false;
  }

  function checkBoard() {
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        const val = board[r][c];
        if (val === 0 || hasConflict(r, c, val)) {
          setChecked('err');
          onSolved(false);
          return;
        }
      }
    }
    setChecked('ok');
    onSolved(true);
  }

  const [boxRows, boxCols] = getBoxDims(puzzle.size);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <span className="badge badge-accent" style={{ marginRight: 8 }}>Судоку</span>
          <strong>{puzzle.title}</strong>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setBoard(puzzle.initial.map((r) => [...r]));
            setChecked('idle');
            setActiveCell(null);
          }}
        >
          <RotateCcw size={13} /> Сбросить
        </button>
      </div>

      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
        Заполните пустые клетки цифрами от 1 до {puzzle.size} без повторов в строках, столбцах и
        блоках {boxRows}×{boxCols}.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`,
          gap: 1,
          background: 'var(--border-strong)',
          padding: 2,
          borderRadius: 'var(--radius-sm)',
          maxWidth: puzzle.size === 9 ? 430 : 320,
          margin: '0 auto 14px',
        }}
      >
        {board.map((row, r) =>
          row.map((val, c) => {
            const locked = puzzle.initial[r][c] !== 0;
            const selected = activeCell?.[0] === r && activeCell?.[1] === c;
            const conflict = !locked && hasConflict(r, c, val);
            const borderBottom =
              (r + 1) % boxRows === 0 && r !== puzzle.size - 1
                ? '2px solid var(--text-muted)'
                : 'none';
            const borderRight =
              (c + 1) % boxCols === 0 && c !== puzzle.size - 1
                ? '2px solid var(--text-muted)'
                : 'none';
            return (
              <button
                key={`${r}_${c}`}
                type="button"
                onClick={() => !locked && setActiveCell([r, c])}
                className="mono"
                style={{
                  aspectRatio: '1',
                  border: selected ? '2px solid var(--accent)' : 'none',
                  borderBottom: selected ? '2px solid var(--accent)' : borderBottom,
                  borderRight: selected ? '2px solid var(--accent)' : borderRight,
                  background: conflict
                    ? 'var(--danger-soft)'
                    : selected
                      ? 'var(--accent-soft)'
                      : locked
                        ? 'var(--surface-subtle)'
                        : 'var(--surface)',
                  color: conflict ? 'var(--danger)' : locked ? 'var(--text)' : 'var(--accent)',
                  fontWeight: locked ? 800 : 600,
                  fontSize: puzzle.size === 9 ? 14 : 18,
                  cursor: locked ? 'default' : 'pointer',
                  padding: 0,
                }}
              >
                {val === 0 ? '' : val}
              </button>
            );
          }),
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {Array.from({ length: puzzle.size }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" className="btn btn-secondary btn-sm mono" onClick={() => setValue(n)}>
            {n}
          </button>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setValue(0)}>
          Стереть
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button type="button" className="btn btn-primary" onClick={checkBoard}>
          Проверить судоку
        </button>
      </div>

      {checked === 'ok' && (
        <div className="card-subtle" style={{ marginTop: 12, background: 'var(--success-soft)', borderColor: 'var(--success-border)', fontSize: 13.5 }}>
          <CheckCircle2 size={16} color="var(--success)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Отлично! Поле заполнено без конфликтов.
        </div>
      )}
      {checked === 'err' && (
        <div className="card-subtle" style={{ marginTop: 12, background: 'var(--danger-soft)', borderColor: 'var(--danger-border)', fontSize: 13.5 }}>
          <XCircle size={16} color="var(--danger)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Есть пустые клетки или повторы в строке/столбце.
        </div>
      )}
    </div>
  );
}

export function LogicSection({ onResult }: LogicSectionProps) {
  const [difficulty, setDifficulty] = useState<LogicDifficulty>('easy');
  const [taskType, setTaskType] = useState<LogicTaskType | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const sudokuForDiff = useMemo(
    () => VERIFIED_SUDOKU_LIST.find((p) => p.difficulty === difficulty) ?? VERIFIED_SUDOKU_LIST[0],
    [difficulty],
  );

  const quizItems = useMemo(() => {
    return LOGIC_QUIZ_BANK.filter(
      (item) =>
        item.difficulty === difficulty &&
        (taskType === 'all' || item.type === taskType),
    );
  }, [difficulty, taskType]);

  const current = quizItems[index % Math.max(1, quizItems.length)] ?? null;

  return (
    <div>
      {/* 3 уровня сложности */}
      <div className="segmented" style={{ marginBottom: 12 }}>
        {(
          [
            ['easy', '1. Лёгкий'],
            ['medium', '2. Средний'],
            ['hard', '3. Сложный'],
          ] as Array<[LogicDifficulty, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`segmented-btn ${difficulty === id ? 'active' : ''}`}
            onClick={() => {
              setDifficulty(id);
              setIndex(0);
              setSelected(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Выбор из 10 видов логических заданий */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {LOGIC_TYPE_META.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm ${taskType === t.id ? 'btn-ink' : 'btn-secondary'}`}
            onClick={() => {
              setTaskType(t.id);
              setIndex(0);
              setSelected(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* По умолчанию — выбор вида задания */}
      {!taskType && (
        <div className="card" style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Выберите уровень сложности и вид логического задания выше, чтобы начать.
        </div>
      )}

      {/* Интерактивный Судоку */}
      {taskType === 'sudoku' && (
        <SudokuWidget key={sudokuForDiff.id} puzzle={sudokuForDiff} onSolved={onResult} />
      )}

      {/* Остальные 9 видов задач */}
      {taskType !== null && taskType !== 'sudoku' && current && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="badge badge-accent">
                {LOGIC_TYPE_META.find((t) => t.id === current.type)?.label}
              </span>
              <span className="badge">{current.title}</span>
            </div>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {(index % quizItems.length) + 1} / {quizItems.length}
            </span>
          </div>

          {/* Визуальная формула из спичек (SVG) */}
          {current.matchEquation && (
            <div
              className="card-subtle"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '18px 12px',
                marginBottom: 16,
                flexWrap: 'wrap',
              }}
            >
              {current.matchEquation.split('').map((ch, idx) => (
                <MatchStickChar key={`${ch}_${idx}`} ch={ch} />
              ))}
            </div>
          )}

          {/* Магический квадрат 3×3 */}
          {current.square && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 64px)',
                gap: 6,
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              {current.square.flat().map((v, i) => (
                <div
                  key={i}
                  className="mono"
                  style={{
                    height: 64,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 10,
                    fontSize: 22,
                    fontWeight: 700,
                    border: `1.5px solid ${v === null ? 'var(--accent)' : 'var(--border)'}`,
                    background: v === null ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                    color: v === null ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  {v === null ? '?' : v}
                </div>
              ))}
            </div>
          )}

          <h2 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 16px', lineHeight: 1.45 }}>
            {current.question}
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {current.options.map((opt, idx) => {
              const done = selected !== null;
              let borderColor = 'var(--border)';
              let bg = 'var(--surface)';
              if (done) {
                if (idx === current.correctIndex) {
                  borderColor = 'var(--success)';
                  bg = 'var(--success-soft)';
                } else if (idx === selected) {
                  borderColor = 'var(--danger)';
                  bg = 'var(--danger-soft)';
                }
              }
              return (
                <button
                  key={`${current.id}_${idx}`}
                  type="button"
                  disabled={done}
                  onClick={() => {
                    setSelected(idx);
                    onResult(idx === current.correctIndex);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    padding: '13px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: `1.5px solid ${borderColor}`,
                    background: bg,
                    fontSize: 15,
                    cursor: done ? 'default' : 'pointer',
                  }}
                >
                  <span>{opt}</span>
                  {done && idx === current.correctIndex && <CheckCircle2 size={18} color="var(--success)" />}
                  {done && idx === selected && idx !== current.correctIndex && <XCircle size={18} color="var(--danger)" />}
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div
              style={{
                marginTop: 16,
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: selected === current.correctIndex ? 'var(--success-soft)' : 'var(--danger-soft)',
                border: `1px solid ${selected === current.correctIndex ? 'var(--success-border)' : 'var(--danger-border)'}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                {selected === current.correctIndex ? 'Верно' : 'Неверно'}
              </div>
              <div style={{ fontSize: 13.5, marginBottom: 12 }}>{current.explanation}</div>
              {quizItems.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ink btn-sm"
                  onClick={() => {
                    setSelected(null);
                    setIndex((i) => (i + 1) % quizItems.length);
                  }}
                >
                  Следующая задача <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
