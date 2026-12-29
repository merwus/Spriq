import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Crosshair, Crown, RotateCcw, Undo2 } from 'lucide-react';

interface GamesPageProps {
  gamesWon: number;
  gamesPlayed: number;
  onGameEnd: (won: boolean) => void;
}

const PIECE_UNICODE: Record<string, string> = {
  wp: '♙',
  wn: '♘',
  wb: '♗',
  wr: '♖',
  wq: '♕',
  wk: '♔',
  bp: '♟',
  bn: '♞',
  bb: '♝',
  br: '♜',
  bq: '♛',
  bk: '♚',
};

const PIECE_VALUE: Record<string, number> = {
  p: 10,
  n: 30,
  b: 32,
  r: 50,
  q: 90,
  k: 900,
};

function pickBotChessMove(game: Chess): string | null {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  let bestScore = -9999;
  let bestMoves: string[] = [];

  for (const m of moves) {
    let score = Math.random() * 4;
    if (m.captured) score += PIECE_VALUE[m.captured] ?? 10;
    if (m.promotion) score += 80;
    if (['d4', 'd5', 'e4', 'e5', 'c4', 'c5'].includes(m.to)) score += 6;
    game.move(m);
    if (game.isCheckmate()) score += 1000;
    else if (game.isCheck()) score += 12;
    game.undo();

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [m.san];
    } else if (Math.abs(score - bestScore) < 1) {
      bestMoves.push(m.san);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0].san;
}

function ChessGame({ onGameEnd }: { onGameEnd: (won: boolean) => void }) {
  const [game, setGame] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [reported, setReported] = useState(false);

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    const moves = game.moves({ square: selected, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [game, selected]);

  const statusText = useMemo(() => {
    if (game.isCheckmate()) {
      return game.turn() === 'w' ? 'Мат. Победа бота.' : 'Мат! Вы победили.';
    }
    if (game.isDraw()) return 'Ничья.';
    if (game.isCheck()) return game.turn() === 'w' ? 'Вам шах' : 'Шах боту';
    return game.turn() === 'w' ? 'Ваш ход (белые)' : 'Ход бота (чёрные)…';
  }, [game]);

  function finishIfNeeded(g: Chess) {
    if (reported || !g.isGameOver()) return;
    setReported(true);
    onGameEnd(g.isCheckmate() && g.turn() === 'b');
  }

  function handleSquareClick(sq: Square) {
    if (game.isGameOver() || game.turn() !== 'w') return;

    if (selected && legalTargets.has(sq)) {
      const next = new Chess(game.fen());
      const mv = next.move({ from: selected, to: sq, promotion: 'q' });
      if (mv) {
        setSelected(null);
        setLastMove({ from: mv.from, to: mv.to });
        setGame(next);
        finishIfNeeded(next);

        if (!next.isGameOver()) {
          window.setTimeout(() => {
            const afterBot = new Chess(next.fen());
            const san = pickBotChessMove(afterBot);
            if (san) {
              const botMv = afterBot.move(san);
              setLastMove({ from: botMv.from, to: botMv.to });
              setGame(afterBot);
              finishIfNeeded(afterBot);
            }
          }, 280);
        }
        return;
      }
    }

    const piece = game.get(sq);
    if (piece && piece.color === 'w') {
      setSelected(sq === selected ? null : sq);
    } else {
      setSelected(null);
    }
  }

  function resetGame() {
    setGame(new Chess());
    setSelected(null);
    setLastMove(null);
    setReported(false);
  }

  function undoMove() {
    const next = new Chess(game.fen());
    next.undo();
    next.undo();
    setSelected(null);
    setLastMove(null);
    setGame(next);
  }

  const history = game.history();

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <div className="card" style={{ padding: 14 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
            borderRadius: 'var(--radius-sm)',
            overflow: 'hidden',
            border: '1px solid var(--border-strong)',
            aspectRatio: '1',
          }}
        >
          {ranks.map((rank, rIdx) =>
            files.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const piece = game.get(sq);
              const isLight = (rIdx + fIdx) % 2 === 0;
              const isSelected = selected === sq;
              const isTarget = legalTargets.has(sq);
              const isLast = lastMove?.from === sq || lastMove?.to === sq;

              let bg = isLight ? '#f4f4f0' : '#b7c7c4';
              if (isLast) bg = isLight ? '#e8f4b8' : '#b7d08d';
              if (isSelected) bg = '#5eead4';

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareClick(sq)}
                  aria-label={`Клетка ${sq}`}
                  style={{
                    position: 'relative',
                    border: 'none',
                    padding: 0,
                    background: bg,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'clamp(22px, 5vw, 34px)',
                    lineHeight: 1,
                    color: piece?.color === 'w' ? '#111315' : '#111315',
                    userSelect: 'none',
                  }}
                >
                  {piece && (
                    <span
                      style={{
                        filter:
                          piece.color === 'w'
                            ? 'drop-shadow(0 1px 0 rgba(255,255,255,0.85))'
                            : 'none',
                      }}
                    >
                      {PIECE_UNICODE[`${piece.color}${piece.type}`]}
                    </span>
                  )}
                  {isTarget && !piece && (
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: 'rgba(15, 118, 110, 0.45)',
                      }}
                    />
                  )}
                  {isTarget && piece && (
                    <span
                      style={{
                        position: 'absolute',
                        inset: 3,
                        borderRadius: '50%',
                        border: '3px solid rgba(15, 118, 110, 0.6)',
                      }}
                    />
                  )}
                  {fIdx === 0 && (
                    <span
                      className="mono"
                      style={{
                        position: 'absolute',
                        top: 2,
                        left: 3,
                        fontSize: 9,
                        color: 'rgba(17,19,21,0.55)',
                      }}
                    >
                      {rank}
                    </span>
                  )}
                  {rIdx === 7 && (
                    <span
                      className="mono"
                      style={{
                        position: 'absolute',
                        bottom: 1,
                        right: 3,
                        fontSize: 9,
                        color: 'rgba(17,19,21,0.55)',
                      }}
                    >
                      {file}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <span className={`badge ${game.isCheck() ? 'badge-warning' : 'badge-accent'}`}>
            {statusText}
          </span>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Ходов: {Math.ceil(history.length / 2)}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={undoMove} disabled={history.length < 2}>
            <Undo2 size={14} /> Отменить ход
          </button>
          <button type="button" className="btn btn-ink btn-sm" onClick={resetGame}>
            <RotateCcw size={14} /> Новая партия
          </button>
        </div>

        <div className="section-title" style={{ fontSize: 13 }}>
          История партии
        </div>
        <div
          className="card-subtle mono"
          style={{
            minHeight: 110,
            maxHeight: 200,
            overflowY: 'auto',
            fontSize: 12.5,
            lineHeight: 1.7,
          }}
        >
          {history.length === 0 ? (
            <span style={{ color: 'var(--text-muted)' }}>Выберите белую фигуру, чтобы начать.</span>
          ) : (
            history.map((mv, i) => (
              <span key={`${mv}_${i}`} style={{ marginRight: 8 }}>
                {i % 2 === 0 ? <strong>{Math.floor(i / 2) + 1}. </strong> : null}
                {mv}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// Морской бой 10x10
const SIZE = 10;
const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

type Cell = 'empty' | 'ship' | 'miss' | 'hit';

function createBoard(): Cell[][] {
  const board: Cell[][] = Array.from({ length: SIZE }, () => Array<Cell>(SIZE).fill('empty'));
  for (const len of FLEET) {
    let placed = false;
    while (!placed) {
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horiz ? SIZE : SIZE - len + 1));
      const c = Math.floor(Math.random() * (horiz ? SIZE - len + 1 : SIZE));

      let ok = true;
      for (let i = 0; i < len && ok; i++) {
        const rr = r + (horiz ? 0 : i);
        const cc = c + (horiz ? i : 0);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = rr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === 'ship') {
              ok = false;
            }
          }
        }
      }

      if (ok) {
        for (let i = 0; i < len; i++) {
          board[r + (horiz ? 0 : i)][c + (horiz ? i : 0)] = 'ship';
        }
        placed = true;
      }
    }
  }
  return board;
}

function countShipsLeft(board: Cell[][]): number {
  let count = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === 'ship') count += 1;
    }
  }
  return count;
}

function BattleshipGame({ onGameEnd }: { onGameEnd: (won: boolean) => void }) {
  const [playerBoard, setPlayerBoard] = useState<Cell[][]>(() => createBoard());
  const [enemyBoard, setEnemyBoard] = useState<Cell[][]>(() => createBoard());
  const [message, setMessage] = useState('Ваш выстрел: выберите клетку на поле соперника.');
  const [gameOver, setGameOver] = useState(false);

  const playerLeft = countShipsLeft(playerBoard);
  const enemyLeft = countShipsLeft(enemyBoard);

  function reset() {
    setPlayerBoard(createBoard());
    setEnemyBoard(createBoard());
    setMessage('Новая партия! Стреляйте по полю соперника.');
    setGameOver(false);
  }

  function shoot(r: number, c: number) {
    if (gameOver) return;
    const cell = enemyBoard[r][c];
    if (cell === 'hit' || cell === 'miss') return;

    const nextEnemy = enemyBoard.map((row) => [...row]);
    if (cell === 'ship') {
      nextEnemy[r][c] = 'hit';
      setEnemyBoard(nextEnemy);
      if (countShipsLeft(nextEnemy) === 0) {
        setGameOver(true);
        setMessage('Победа! Весь флот соперника уничтожен.');
        onGameEnd(true);
        return;
      }
      setMessage('Попадание! Можно стрелять ещё раз.');
      return;
    }

    nextEnemy[r][c] = 'miss';
    setEnemyBoard(nextEnemy);

    // Ход бота (охота рядом с предыдущим попаданием)
    const nextPlayer = playerBoard.map((row) => [...row]);
    const targets: Array<[number, number]> = [];
    for (let pr = 0; pr < SIZE; pr++) {
      for (let pc = 0; pc < SIZE; pc++) {
        if (nextPlayer[pr][pc] === 'hit') {
          for (const [dr, dc] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const nr = pr + dr;
            const nc = pc + dc;
            if (
              nr >= 0 &&
              nr < SIZE &&
              nc >= 0 &&
              nc < SIZE &&
              (nextPlayer[nr][nc] === 'empty' || nextPlayer[nr][nc] === 'ship')
            ) {
              targets.push([nr, nc]);
            }
          }
        }
      }
    }

    let botHit = false;
    for (let step = 0; step < 12; step++) {
      let br = 0;
      let bc = 0;
      if (targets.length > 0 && step === 0) {
        [br, bc] = targets[Math.floor(Math.random() * targets.length)];
      } else {
        const pool: Array<[number, number]> = [];
        for (let pr = 0; pr < SIZE; pr++) {
          for (let pc = 0; pc < SIZE; pc++) {
            if (nextPlayer[pr][pc] === 'empty' || nextPlayer[pr][pc] === 'ship') {
              pool.push([pr, pc]);
            }
          }
        }
        if (pool.length === 0) break;
        [br, bc] = pool[Math.floor(Math.random() * pool.length)];
      }

      if (nextPlayer[br][bc] === 'ship') {
        nextPlayer[br][bc] = 'hit';
        botHit = true;
        if (countShipsLeft(nextPlayer) === 0) {
          setPlayerBoard(nextPlayer);
          setGameOver(true);
          setMessage('Флот потерян. Попробуйте ещё раз!');
          onGameEnd(false);
          return;
        }
      } else {
        nextPlayer[br][bc] = 'miss';
        break;
      }
    }

    setPlayerBoard(nextPlayer);
    setMessage(botHit ? 'Мимо. Бот попал по вашему кораблю — ваш ход!' : 'Мимо. Бот тоже промахнулся — ваш ход!');
  }

  function renderGrid(board: Cell[][], isEnemy: boolean) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
          gap: 2,
          background: 'var(--border)',
          padding: 2,
          borderRadius: 'var(--radius-sm)',
          aspectRatio: '1',
        }}
      >
        {board.map((row, r) =>
          row.map((cell, c) => {
            let bg = 'var(--surface)';
            let content = '';
            if (!isEnemy && cell === 'ship') bg = '#0f766e';
            if (cell === 'miss') {
              bg = 'var(--surface-subtle)';
              content = '•';
            }
            if (cell === 'hit') {
              bg = '#dc2626';
              content = '×';
            }
            return (
              <button
                key={`${r}_${c}`}
                type="button"
                disabled={!isEnemy || gameOver || cell === 'miss' || cell === 'hit'}
                onClick={() => isEnemy && shoot(r, c)}
                aria-label={`${isEnemy ? 'Соперник' : 'Вы'} ${r + 1}-${c + 1}`}
                style={{
                  border: 'none',
                  padding: 0,
                  background: bg,
                  color: cell === 'hit' ? '#ffffff' : 'var(--text-muted)',
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: isEnemy && !gameOver && cell !== 'miss' && cell !== 'hit' ? 'pointer' : 'default',
                  borderRadius: 3,
                }}
              >
                {content}
              </button>
            );
          }),
        )}
      </div>
    );
  }

  return (
    <div>
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
          padding: '12px 16px',
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 500 }}>{message}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="badge tabular">Ваши палубы: {playerLeft}</span>
          <span className="badge badge-accent tabular">У бота: {enemyLeft}</span>
          <button type="button" className="btn btn-ink btn-sm" onClick={reset}>
            <RotateCcw size={13} /> Заново
          </button>
        </div>
      </div>

      <div className="grid-2">
        <div className="card" style={{ padding: 14 }}>
          <div className="section-title" style={{ fontSize: 13 }}>
            Поле соперника (стреляйте сюда)
          </div>
          {renderGrid(enemyBoard, true)}
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div className="section-title" style={{ fontSize: 13 }}>
            Ваш флот
          </div>
          {renderGrid(playerBoard, false)}
        </div>
      </div>
    </div>
  );
}

export function GamesPage({ gamesWon, gamesPlayed, onGameEnd }: GamesPageProps) {
  const [game, setGame] = useState<'chess' | 'battleship' | null>(null);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Интеллектуальные мини-игры</h1>
          <p className="page-subtitle">
            Выберите игру: полноценные шахматы по правилам FIDE или морской бой против тактического
            бота.
          </p>
        </div>
        <span className="badge tabular">
          Побед: {gamesWon} / {gamesPlayed}
        </span>
      </div>

      {!game && (
        <div className="grid-2">
          <button
            type="button"
            className="card card-interactive"
            onClick={() => setGame('chess')}
          >
            <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
              <Crown size={22} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Шахматы</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Полные правила FIDE (chess.js), подсветка ходов, история партии и отмена хода.
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive"
            onClick={() => setGame('battleship')}
          >
            <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
              <Crosshair size={22} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Морской бой</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Классическое поле 10×10, полный флот и бот с логикой добивания раненых кораблей.
            </div>
          </button>
        </div>
      )}

      {game && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${game === 'chess' ? 'active' : ''}`}
                onClick={() => setGame('chess')}
              >
                <Crown size={14} /> Шахматы
              </button>
              <button
                type="button"
                className={`segmented-btn ${game === 'battleship' ? 'active' : ''}`}
                onClick={() => setGame('battleship')}
              >
                <Crosshair size={14} /> Морской бой
              </button>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGame(null)}>
              Все игры
            </button>
          </div>

          {game === 'chess' ? (
            <ChessGame onGameEnd={onGameEnd} />
          ) : (
            <BattleshipGame onGameEnd={onGameEnd} />
          )}
        </div>
      )}
    </div>
  );
}
