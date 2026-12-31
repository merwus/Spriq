import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import {
  LOGIC_QUIZ_BANK,
  LOGIC_TYPE_META,
  type LogicDifficulty,
  type LogicTaskType,
  type SudokuPuzzle,
} from '../data/logicBank';
import { generateSudoku9x9 } from '../services/sudokuGenerator';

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
  onNewPuzzle,
}: {
  puzzle: SudokuPuzzle;
  onSolved: (ok: boolean) => void;
  onNewPuzzle: () => void;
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        if (!activeCell) return;
        e.preventDefault();
        const [r, c] = activeCell;
        if (puzzle.initial[r][c] !== 0) return;
        const n = Number(e.key);
        setBoard((prev) =>
          prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? n : v)) : row)),
        );
        setChecked('idle');
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        if (!activeCell) return;
        const [r, c] = activeCell;
        if (puzzle.initial[r][c] !== 0) return;
        e.preventDefault();
        setBoard((prev) =>
          prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? 0 : v)) : row)),
        );
        setChecked('idle');
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveCell((prev) => {
          const [r, c] = prev ?? [0, 0];
          if (e.key === 'ArrowUp') return [(r + 8) % 9, c];
          if (e.key === 'ArrowDown') return [(r + 1) % 9, c];
          if (e.key === 'ArrowLeft') return [r, (c + 8) % 9];
          return [r, (c + 1) % 9];
        });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCell, puzzle.initial]);

  function hasConflict(r: number, c: number, val: number): boolean {
    if (val === 0) return false;
    for (let i = 0; i < 9; i++) {
      if (i !== c && board[r][i] === val) return true;
      if (i !== r && board[i][c] === val) return true;
    }
    const startR = Math.floor(r / 3) * 3;
    const startC = Math.floor(c / 3) * 3;
    for (let rr = startR; rr < startR + 3; rr++) {
      for (let cc = startC; cc < startC + 3; cc++) {
        if ((rr !== r || cc !== c) && board[rr][cc] === val) return true;
      }
    }
    return false;
  }

  function checkBoard() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = board[r][c];
        if (val === 0 || hasConflict(r, c, val) || val !== puzzle.solution[r][c]) {
          setChecked('err');
          onSolved(false);
          return;
        }
      }
    }
    setChecked('ok');
    onSolved(true);
  }

  const emptyCount = board.flat().filter((v) => v === 0).length;
  const activeVal = activeCell ? board[activeCell[0]][activeCell[1]] : 0;
  const activeBoxR = activeCell ? Math.floor(activeCell[0] / 3) : -1;
  const activeBoxC = activeCell ? Math.floor(activeCell[1] / 3) : -1;

  return (
    <div className="card tools-panel-enter">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent">Судоку 9×9</span>
          <strong>{puzzle.title}</strong>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onNewPuzzle}
          >
            <RefreshCw size={13} /> Новое поле
          </button>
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
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        <span className="badge mono">Дано чисел: {puzzle.cluesCount}</span>
        <span className="badge mono">Пустых: {emptyCount}</span>
        <span className="badge">{puzzle.solverNote}</span>
      </div>

      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
        Заполните пустые клетки цифрами от 1 до 9 без повторов в строках, столбцах и блоках 3×3.
        Можно использовать клавиши 1–9, стрелки и Backspace.
      </p>

      <div
        role="grid"
        aria-label={puzzle.title}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(9, minmax(0, 1fr))',
          gap: 1,
          background: 'var(--border-strong)',
          border: '2px solid var(--text-muted)',
          borderRadius: 'var(--radius-sm)',
          overflow: 'hidden',
          maxWidth: 448,
          margin: '0 auto 14px',
        }}
      >
        {board.map((row, r) =>
          row.map((val, c) => {
            const locked = puzzle.initial[r][c] !== 0;
            const selected = activeCell?.[0] === r && activeCell?.[1] === c;
            const inSameUnit =
              activeCell !== null &&
              (activeCell[0] === r ||
                activeCell[1] === c ||
                (Math.floor(r / 3) === activeBoxR && Math.floor(c / 3) === activeBoxC));
            const sameDigit = activeVal !== 0 && val === activeVal && !selected;
            const conflict = !locked && hasConflict(r, c, val);
            const wrongAfterCheck = checked === 'err' && !locked && val !== 0 && val !== puzzle.solution[r][c];
            const borderBottom =
              (r + 1) % 3 === 0 && r !== 8 ? '2px solid var(--text-muted)' : 'none';
            const borderRight =
              (c + 1) % 3 === 0 && c !== 8 ? '2px solid var(--text-muted)' : 'none';
            const bg = conflict || wrongAfterCheck
              ? 'var(--danger-soft)'
              : selected
                ? 'var(--accent-soft)'
                : sameDigit
                  ? 'var(--info-soft)'
                  : inSameUnit
                    ? 'var(--surface-hover)'
                    : locked
                      ? 'var(--surface-subtle)'
                      : 'var(--surface)';

            return (
              <button
                key={`${r}_${c}`}
                type="button"
                aria-label={`Строка ${r + 1}, столбец ${c + 1}${locked ? `, дано ${val}` : val ? `, введено ${val}` : ', пусто'}`}
                onClick={() => setActiveCell([r, c])}
                className="mono"
                style={{
                  aspectRatio: '1',
                  border: 'none',
                  borderBottom,
                  borderRight,
                  boxShadow: selected ? 'inset 0 0 0 2px var(--accent)' : 'none',
                  background: bg,
                  color: conflict || wrongAfterCheck ? 'var(--danger)' : locked ? 'var(--text)' : 'var(--accent)',
                  fontWeight: locked ? 800 : 600,
                  fontSize: 15,
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'background-color 100ms ease',
                }}
              >
                {val === 0 ? '' : val}
              </button>
            );
          }),
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            className="btn btn-secondary btn-sm mono"
            style={{ minWidth: 36 }}
            onClick={() => setValue(n)}
          >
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
        <div className="card-subtle tools-feedback" data-feedback="correct" style={{ marginTop: 12, background: 'var(--success-soft)', borderColor: 'var(--success-border)', fontSize: 13.5 }}>
          <CheckCircle2 size={16} color="var(--success)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Отлично! Поле 9×9 решено верно и полностью совпадает с единственным решением.
        </div>
      )}
      {checked === 'err' && (
        <div className="card-subtle tools-feedback" data-feedback="incorrect" style={{ marginTop: 12, background: 'var(--danger-soft)', borderColor: 'var(--danger-border)', fontSize: 13.5 }}>
          <XCircle size={16} color="var(--danger)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Есть пустые клетки, повторы или цифры, не совпадающие с единственным решением (подсвечены красным).
        </div>
      )}
    </div>
  );
}

export function LogicSection({ onResult }: LogicSectionProps) {
  const [difficulty, setDifficulty] = useState<LogicDifficulty>('easy');
  const [taskType, setTaskType] = useState<LogicTaskType | null>(null);
  const [sudokuSeed, setSudokuSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const sudokuForDiff = useMemo(() => {
    void sudokuSeed;
    return generateSudoku9x9(difficulty);
  }, [difficulty, sudokuSeed]);

  const quizItems = useMemo(() => {
    return LOGIC_QUIZ_BANK.filter(
      (item) =>
        item.difficulty === difficulty &&
        (taskType === 'all' || item.type === taskType),
    );
  }, [difficulty, taskType]);

  const current = quizItems[index % Math.max(1, quizItems.length)] ?? null;

  return (
    <div className="tools-logic">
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
            className={`segmented-btn ${difficulty === id ? 'active' : ''}`} aria-pressed={difficulty === id}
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
      <div className="tools-logic-filters" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {LOGIC_TYPE_META.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm ${taskType === t.id ? 'btn-ink' : 'btn-secondary'}`} aria-pressed={taskType === t.id}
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

      {/* Интерактивный Судоку 9×9 */}
      {taskType === 'sudoku' && (
        <SudokuWidget
          key={sudokuForDiff.id}
          puzzle={sudokuForDiff}
          onSolved={onResult}
          onNewPuzzle={() => setSudokuSeed((s) => s + 1)}
        />
      )}

      {/* Остальные 9 видов задач */}
      {taskType !== null && taskType !== 'sudoku' && current && (
        <div key={current.id} className="card tools-panel-enter">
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
                  className="tools-answer-motion"
                  data-answer-state={done?(idx===selected?(idx===current.correctIndex?'correct':'incorrect'):(idx===current.correctIndex?'reference':'idle')):'idle'}
                  aria-pressed={idx===selected}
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
                  {done && idx === current.correctIndex && <CheckCircle2 className="tools-answer-icon" size={18} color="var(--success)" />}
                  {done && idx === selected && idx !== current.correctIndex && <XCircle className="tools-answer-icon" size={18} color="var(--danger)" />}
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="tools-feedback" data-feedback={selected===current.correctIndex?'correct':'incorrect'}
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
