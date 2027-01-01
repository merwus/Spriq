import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { ArrowLeftRight, RotateCcw, Undo2 } from 'lucide-react';
import { ChessPieceSvg } from './ChessPieces';
import { gameStorageKey, parseChessSave, type SavedChessState } from '../services/gamePersistence';

const CHESS_STORAGE_KEY = 'spriq_chess_state_v1';

function loadSavedChess(scope:string):SavedChessState|null{
  try{return parseChessSave(window.localStorage.getItem(gameStorageKey(CHESS_STORAGE_KEY,scope)));}
  catch{return null;}
}

const PIECE_VALUE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const BOT_PIECE_WEIGHT: Record<string, number> = {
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
    if (m.captured) score += BOT_PIECE_WEIGHT[m.captured] ?? 10;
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

function sqToCoords(sq: string, flipped: boolean): { col: number; row: number } {
  const f = sq.charCodeAt(0) - 97;
  const r = 8 - parseInt(sq[1], 10);
  return flipped ? { col: 7 - f, row: 7 - r } : { col: f, row: r };
}

function findKingSquare(game: Chess, color: 'w' | 'b'): Square | null {
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.color === color && cell.type === 'k') {
        return cell.square;
      }
    }
  }
  return null;
}

export function ChessGame(props:{onGameEnd:(won:boolean)=>void;learnerScope?:string}){return <ScopedChess key={props.learnerScope??'guest'} {...props}/>;}
function ScopedChess({onGameEnd,learnerScope='guest'}:{onGameEnd:(won:boolean)=>void;learnerScope?:string}) {
  const initialSaved = useMemo(() => loadSavedChess(learnerScope), [learnerScope]);
  const reportRef=useRef(onGameEnd);useEffect(()=>{reportRef.current=onGameEnd;},[onGameEnd]);
  const [game, setGame] = useState(() => {
    const g = new Chess();
    if (initialSaved?.pgn) {
      try {
        g.loadPgn(initialSaved.pgn);
      } catch {
        // Fallback to clean board
      }
    }
    return g;
  });
  const [selected, setSelected] = useState<Square | null>(null);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>(() =>
    initialSaved?.playerColor === 'b' ? 'b' : 'w',
  );
  const botColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
  const flipped = playerColor === 'b';
  const [botThinking, setBotThinking] = useState(false);
  const [lastMove, setLastMove] = useState<{
    from: string;
    to: string;
    captured: boolean;
    seq: number;
  } | null>(() => initialSaved?.lastMove ?? null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);
  const [reported, setReported] = useState(() => Boolean(initialSaved?.reported));
  const boardRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(initialSaved?.lastMove?.seq ?? 0);
  const botTimerRef = useRef<number | null>(null);

  // Сохраняем текущую партию и выбранный цвет, чтобы смена вкладки не сбрасывала процесс
  useEffect(() => {
    try {
      const payload: SavedChessState = {
        pgn: game.pgn(),
        playerColor,
        reported,
        lastMove,
      };
      window.localStorage.setItem(gameStorageKey(CHESS_STORAGE_KEY,learnerScope), JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [game, playerColor, reported, lastMove,learnerScope]);

  // Ход бота (включая первый ход белыми, когда пользователь играет за чёрных)
  useEffect(() => {
    if (game.isGameOver() || game.turn() !== botColor) {
      setBotThinking(false);
      return;
    }
    setBotThinking(true);
    botTimerRef.current = window.setTimeout(() => {
      const afterBot = new Chess();
      try {
        if (game.pgn()) afterBot.loadPgn(game.pgn());
        else afterBot.load(game.fen());
      } catch {
        afterBot.load(game.fen());
      }
      const san = pickBotChessMove(afterBot);
      if (san) {
        const botMv = afterBot.move(san);
        seqRef.current += 1;
        setLastMove({
          from: botMv.from,
          to: botMv.to,
          captured: Boolean(botMv.captured),
          seq: seqRef.current,
        });
        setGame(afterBot);
        if (!reported && afterBot.isGameOver()) {
          setReported(true);
          reportRef.current(afterBot.isCheckmate() && afterBot.turn() === botColor);
        }
      }
      setBotThinking(false);
    }, 380);
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [game, botColor, reported]);

  const files = flipped
    ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']
    : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = flipped
    ? ['1', '2', '3', '4', '5', '6', '7', '8']
    : ['8', '7', '6', '5', '4', '3', '2', '1'];

  const legalMovesFromSelected = useMemo(() => {
    if (!selected) return [];
    return game.moves({ square: selected, verbose: true });
  }, [game, selected]);

  const legalTargets = useMemo(
    () => new Set(legalMovesFromSelected.map((m) => m.to)),
    [legalMovesFromSelected],
  );

  const checkKingSq = useMemo(() => {
    if (!game.isCheck()) return null;
    return findKingSquare(game, game.turn());
  }, [game]);

  const { capturedByWhite, capturedByBlack, materialDiff } = useMemo(() => {
    const start: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const countW: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const countB: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (const row of game.board()) {
      for (const p of row) {
        if (!p || p.type === 'k') continue;
        if (p.color === 'w') countW[p.type] += 1;
        else countB[p.type] += 1;
      }
    }
    const byW: string[] = [];
    const byB: string[] = [];
    let scoreW = 0;
    let scoreB = 0;
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      scoreW += countW[t] * PIECE_VALUE[t];
      scoreB += countB[t] * PIECE_VALUE[t];
      for (let i = 0; i < Math.max(0, start[t] - countB[t]); i++) byW.push(`b${t}`);
      for (let i = 0; i < Math.max(0, start[t] - countW[t]); i++) byB.push(`w${t}`);
    }
    return {
      capturedByWhite: byW,
      capturedByBlack: byB,
      materialDiff: scoreW - scoreB,
    };
  }, [game]);

  const statusText = useMemo(() => {
    if (game.isCheckmate()) {
      return game.turn() === playerColor ? 'Мат. Победа бота.' : 'Мат! Вы победили.';
    }
    if (game.isDraw()) return 'Ничья.';
    if (game.isCheck()) return game.turn() === playerColor ? 'Вам шах!' : 'Шах боту';
    return game.turn() === playerColor
      ? `Ваш ход (${playerColor === 'w' ? 'белые' : 'чёрные'})`
      : 'Бот обдумывает ход…';
  }, [game, playerColor]);

  function finishIfNeeded(g: Chess) {
    if (reported || !g.isGameOver()) return;
    setReported(true);
    reportRef.current(g.isCheckmate() && g.turn() === botColor);
  }

  function commitPlayerMove(from: Square, to: Square, promotion: PieceSymbol = 'q') {
    const next = new Chess();
    try {
      if (game.pgn()) next.loadPgn(game.pgn());
      else next.load(game.fen());
    } catch {
      next.load(game.fen());
    }
    const mv = next.move({ from, to, promotion });
    if (!mv) return;
    seqRef.current += 1;
    setSelected(null);
    setPendingPromotion(null);
    setLastMove({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), seq: seqRef.current });
    setGame(next);
    finishIfNeeded(next);
  }

  function handleSquareClick(sq: Square) {
    if (game.isGameOver() || game.turn() !== playerColor || botThinking || pendingPromotion) return;

    if (selected && legalTargets.has(sq)) {
      const movingPiece = game.get(selected);
      const promoRank = playerColor === 'w' ? '8' : '1';
      const isPromo =
        movingPiece?.type === 'p' &&
        movingPiece.color === playerColor &&
        sq.endsWith(promoRank);
      if (isPromo) {
        setPendingPromotion({ from: selected, to: sq });
        return;
      }
      commitPlayerMove(selected, sq);
      return;
    }

    const piece = game.get(sq);
    if (piece && piece.color === playerColor) {
      setSelected(sq === selected ? null : sq);
    } else {
      setSelected(null);
    }
  }

  function resetGame(nextColor: 'w' | 'b' = playerColor) {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    setPlayerColor(nextColor);
    setGame(new Chess());
    setSelected(null);
    setLastMove(null);
    setPendingPromotion(null);
    setBotThinking(nextColor === 'b');
    setReported(false);
  }

  function switchColorAndRestart() {
    resetGame(playerColor === 'w' ? 'b' : 'w');
  }

  function undoMove() {
    if(botThinking||reported||game.isGameOver())return;
    const next = new Chess();
    try {
      if (game.pgn()) next.loadPgn(game.pgn());
      else next.load(game.fen());
    } catch {
      next.load(game.fen());
    }
    next.undo();
    next.undo();
    setSelected(null);
    setPendingPromotion(null);
    setLastMove(null);
    setReported(false);
    setGame(next);
  }

  // Дельта последнего хода для плавной анимации скольжения фигуры
  const slideDelta = useMemo(() => {
    if (!lastMove) return { dx: 0, dy: 0 };
    const cellSize = (boardRef.current?.clientWidth ?? 440) / 8;
    const fromC = sqToCoords(lastMove.from, flipped);
    const toC = sqToCoords(lastMove.to, flipped);
    return {
      dx: (fromC.col - toC.col) * cellSize,
      dy: (fromC.row - toC.row) * cellSize,
    };
  }, [lastMove, flipped]);

  const history = game.history();
  const movePairs: Array<{ num: number; white: string; black?: string }> = [];
  for (let i = 0; i < history.length; i += 2) {
    movePairs.push({ num: i / 2 + 1, white: history[i], black: history[i + 1] });
  }

  const botCaptured = playerColor === 'w' ? capturedByBlack : capturedByWhite;
  const playerCaptured = playerColor === 'w' ? capturedByWhite : capturedByBlack;
  const playerMaterialDiff = playerColor === 'w' ? materialDiff : -materialDiff;
  const botMaterialDiff = -playerMaterialDiff;

  return (
    <div className="game-split-layout tools-game chess-game">
      {/* Доска */}
      <div
        className="card game-board-card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {/* Взятые ботом (противник сверху) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 24,
            padding: '0 4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginRight: 6 }}>
              Бот ({botColor === 'w' ? 'белые' : 'чёрные'})
            </span>
            {botCaptured.map((code, idx) => (
              <span key={`${code}_${idx}`} style={{ width: 18, height: 18, display: 'inline-flex' }}>
                <ChessPieceSvg code={code} size={18} />
              </span>
            ))}
          </div>
          {botMaterialDiff > 0 && (
            <span className="badge mono" style={{ fontSize: 10.5 }}>+{botMaterialDiff}</span>
          )}
        </div>

        {/* Рамка с идеальными квадратами 8×8 */}
        <div className="game-board-frame"
          style={{
            position: 'relative',
            padding: 8,
            borderRadius: 14,
            background: 'linear-gradient(145deg, #3c4743 0%, #262f2c 100%)',
            boxShadow: '0 10px 28px rgba(17, 19, 21, 0.22), inset 0 1px 0 rgba(255,255,255,0.12)',
          }}
        >
          <div
            ref={boardRef}
            style={{
              position: 'relative',
              display: 'grid',
              gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
              gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
              width: '100%',
              aspectRatio: '1 / 1',
              borderRadius: 8,
              overflow: 'hidden',
              boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.35)',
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
                const isMovedHere = lastMove?.to === sq && lastMove.seq !== initialSaved?.lastMove?.seq;
                const isCheckHere = checkKingSq === sq;

                let bg = isLight ? '#f3efe6' : '#6c928a';
                if (isLast) bg = isLight ? '#e8eab3' : '#9eb878';
                if (isSelected) bg = isLight ? '#99f6e4' : '#2dd4bf';

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleSquareClick(sq)}
                    aria-label={`Клетка ${sq}`} aria-description={`${piece ? (piece.color==='w'?'Белые':'Чёрные')+': '+({p:'пешка',n:'конь',b:'слон',r:'ладья',q:'ферзь',k:'король'}[piece.type]) : 'Пусто'}${isTarget?' · доступный ход':''}${isCheckHere?' · шах':''}`}
                    aria-pressed={isSelected}
                    data-moving={isMovedHere}
                    data-check-event={isCheckHere&&lastMove!==null&&lastMove.seq!==initialSaved?.lastMove?.seq}
                    className={isCheckHere ? 'chess-check-cell' : undefined}
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '100%',
                      minWidth: 0,
                      minHeight: 0,
                      aspectRatio: '1 / 1',
                      boxSizing: 'border-box',
                      border: 'none',
                      padding: 0,
                      margin: 0,
                      background: bg,
                      cursor: game.isGameOver() || botThinking ? 'default' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      userSelect: 'none',
                      transition: 'background-color var(--motion-feedback) ease',
                    }}
                  >
                    {piece && (
                      <span
                        key={isMovedHere ? `mv_${lastMove.seq}` : `${sq}_${piece.color}${piece.type}`}
                        className={isMovedHere ? 'chess-piece-anim' : undefined}
                        style={
                          isMovedHere
                            ? ({
                                width: '88%',
                                height: '88%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                zIndex: 2,
                                '--dx': `${slideDelta.dx}px`,
                                '--dy': `${slideDelta.dy}px`,
                              } as React.CSSProperties)
                            : {
                                width: '88%',
                                height: '88%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                zIndex: 2,
                                transform: isSelected ? 'scale(1.06) translateY(-1px)' : 'scale(1)',
                                transition: 'transform var(--motion-feedback) var(--motion-ease)',
                              }
                        }
                      >
                        <ChessPieceSvg code={`${piece.color}${piece.type}`} size="100%" />
                      </span>
                    )}

                    {/* Вспышка взятия */}
                    {isMovedHere && lastMove.captured && (
                      <span key={`cap_${lastMove.seq}`} className="chess-capture-burst" />
                    )}

                    {/* Подсветка легальных ходов */}
                    {isTarget && !piece && (
                      <span className="chess-legal-dot"
                        style={{
                          position: 'absolute',
                          width: '28%',
                          height: '28%',
                          borderRadius: '50%',
                          background: 'rgba(15, 23, 42, 0.24)',
                          boxShadow: '0 0 0 1px rgba(255,255,255,0.2)',
                          pointerEvents: 'none',
                        }}
                      />
                    )}
                    {isTarget && piece && <span className="chess-capture-ring" />}

                    {/* Координаты внутри углов */}
                    {fIdx === 0 && (
                      <span
                        className="mono"
                        style={{
                          position: 'absolute',
                          top: 2,
                          left: 3,
                          fontSize: 'clamp(8px, 1.4vw, 10px)',
                          fontWeight: 700,
                          lineHeight: 1,
                          color: isLight ? 'rgba(70, 96, 90, 0.85)' : 'rgba(243, 239, 230, 0.9)',
                          pointerEvents: 'none',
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
                          bottom: 2,
                          right: 3,
                          fontSize: 'clamp(8px, 1.4vw, 10px)',
                          fontWeight: 700,
                          lineHeight: 1,
                          color: isLight ? 'rgba(70, 96, 90, 0.85)' : 'rgba(243, 239, 230, 0.9)',
                          pointerEvents: 'none',
                        }}
                      >
                        {file}
                      </span>
                    )}
                  </button>
                );
              }),
            )}

            {/* Выбор фигуры для превращения пешки */}
            {pendingPromotion && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(15, 23, 42, 0.56)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10,
                }}
                onClick={() => setPendingPromotion(null)}
              >
                <div
                  className="card"
                  onClick={(e) => e.stopPropagation()}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', padding: 16 }}
                >
                  <strong style={{ fontSize: 13.5 }}>Превращение пешки</strong>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: 52, height: 52, padding: 6 }}
                        onClick={() =>
                          commitPlayerMove(pendingPromotion.from, pendingPromotion.to, p)
                        }
                      >
                        <ChessPieceSvg code={`${playerColor}${p}`} size={36} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Взятые игроком (снизу) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 24,
            padding: '0 4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginRight: 6 }}>
              Вы ({playerColor === 'w' ? 'белые' : 'чёрные'})
            </span>
            {playerCaptured.map((code, idx) => (
              <span key={`${code}_${idx}`} style={{ width: 18, height: 18, display: 'inline-flex' }}>
                <ChessPieceSvg code={code} size={18} />
              </span>
            ))}
          </div>
          {playerMaterialDiff > 0 && (
            <span className="badge badge-success mono" style={{ fontSize: 10.5 }}>+{playerMaterialDiff}</span>
          )}
        </div>
      </div>

      {/* Боковая панель партии */}
      <div className="card game-controls-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${game.isCheck() ? 'badge-warning' : game.isCheckmate() ? 'badge-success' : 'badge-accent'}`} style={{ gap: 6 }}>
            {statusText}
            {botThinking && (
              <span style={{ display: 'inline-flex', gap: 3, marginLeft: 2 }}>
                <span className="thinking-dot" />
                <span className="thinking-dot" />
                <span className="thinking-dot" />
              </span>
            )}
          </span>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Ход: {Math.max(1, Math.ceil(history.length / 2))}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={undoMove}
            disabled={history.length < (playerColor === 'w' ? 2 : 3) || botThinking || reported || game.isGameOver()}
          >
            <Undo2 size={14} /> Отменить
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={switchColorAndRestart}
          >
            <ArrowLeftRight size={14} /> Играть за другой цвет
          </button>
          <button type="button" className="btn btn-ink btn-sm" onClick={() => resetGame()}>
            <RotateCcw size={14} /> Новая партия
          </button>
        </div>

        <div>
          <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
            История партии
          </div>
          <div
            className="card-subtle mono"
            style={{
              minHeight: 160,
              maxHeight: 280,
              overflowY: 'auto',
              fontSize: 12.5,
              padding: '8px 10px',
            }}
          >
            {movePairs.length === 0 ? (
              <span style={{ color: 'var(--text-muted)' }}>
                {playerColor === 'w'
                  ? 'Нажмите на белую фигуру, чтобы увидеть доступные ходы.'
                  : 'Соперник начинает партию белыми…'}
              </span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {movePairs.map((pair) => (
                  <div
                    key={pair.num}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '32px 1fr 1fr',
                      gap: 6,
                      padding: '2px 4px',
                      borderRadius: 4,
                      background:
                        pair.num === movePairs.length ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)' }}>{pair.num}.</span>
                    <strong>{pair.white}</strong>
                    <span style={{ color: 'var(--text-secondary)' }}>{pair.black ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
