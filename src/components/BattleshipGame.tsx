import { useEffect, useMemo, useState } from 'react';
import { Crosshair, Play, RotateCw, Shuffle, Trash2 } from 'lucide-react';

const SIZE = 10;
const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'];
const FLEET_TEMPLATE = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const SHIP_NAMES: Record<number, string> = {
  4: 'Линкор',
  3: 'Крейсер',
  2: 'Эсминец',
  1: 'Катер',
};

interface PlacedShip {
  id: string;
  len: number;
  horiz: boolean;
  cells: Array<[number, number]>;
  hits: number;
  sunk: boolean;
}

type CellMark = 'none' | 'miss' | 'hit' | 'auto_clear';

interface BoardState {
  ships: PlacedShip[];
  marks: CellMark[][];
}

function emptyMarks(): CellMark[][] {
  return Array.from({ length: SIZE }, () => Array<CellMark>(SIZE).fill('none'));
}

function shipCells(r: number, c: number, len: number, horiz: boolean): Array<[number, number]> {
  return Array.from({ length: len }, (_, i) => [r + (horiz ? 0 : i), c + (horiz ? i : 0)]);
}

function canPlaceShip(
  ships: PlacedShip[],
  r: number,
  c: number,
  len: number,
  horiz: boolean,
): boolean {
  const cells = shipCells(r, c, len, horiz);
  for (const [rr, cc] of cells) {
    if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) return false;
  }
  const occupied = new Set<string>();
  for (const s of ships) {
    for (const [sr, sc] of s.cells) occupied.add(`${sr}_${sc}`);
  }
  for (const [rr, cc] of cells) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (occupied.has(`${rr + dr}_${cc + dc}`)) return false;
      }
    }
  }
  return true;
}

function generateRandomFleet(): PlacedShip[] {
  const ships: PlacedShip[] = [];
  FLEET_TEMPLATE.forEach((len, idx) => {
    let placed = false;
    let tries = 0;
    while (!placed && tries < 400) {
      tries += 1;
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horiz ? SIZE : SIZE - len + 1));
      const c = Math.floor(Math.random() * (horiz ? SIZE - len + 1 : SIZE));
      if (canPlaceShip(ships, r, c, len, horiz)) {
        ships.push({
          id: `s_${len}_${idx}_${Date.now()}_${Math.random()}`,
          len,
          horiz,
          cells: shipCells(r, c, len, horiz),
          hits: 0,
          sunk: false,
        });
        placed = true;
      }
    }
  });
  return ships;
}

function findShipAt(ships: PlacedShip[], r: number, c: number): PlacedShip | null {
  return ships.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c)) ?? null;
}

function markPerimeterAfterSink(marks: CellMark[][], ship: PlacedShip): void {
  for (const [sr, sc] of ship.cells) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = sr + dr;
        const nc = sc + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && marks[nr][nc] === 'none') {
          marks[nr][nc] = 'auto_clear';
        }
      }
    }
  }
}

function applyShot(state: BoardState, r: number, c: number): {
  next: BoardState;
  outcome: 'hit' | 'sunk' | 'miss';
  shipLen?: number;
} {
  const marks = state.marks.map((row) => [...row]);
  const ships = state.ships.map((s) => ({ ...s, cells: s.cells.map((pair) => [...pair] as [number, number]) }));
  const hitShip = findShipAt(ships, r, c);

  if (!hitShip) {
    marks[r][c] = 'miss';
    return { next: { ships, marks }, outcome: 'miss' };
  }

  marks[r][c] = 'hit';
  hitShip.hits += 1;
  if (hitShip.hits >= hitShip.len) {
    hitShip.sunk = true;
    markPerimeterAfterSink(marks, hitShip);
    return { next: { ships, marks }, outcome: 'sunk', shipLen: hitShip.len };
  }
  return { next: { ships, marks }, outcome: 'hit', shipLen: hitShip.len };
}

function pickBotTarget(state: BoardState): [number, number] | null {
  const activeHits: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.marks[r][c] === 'hit') {
        const s = findShipAt(state.ships, r, c);
        if (s && !s.sunk) activeHits.push([r, c]);
      }
    }
  }

  const isFree = (r: number, c: number) =>
    r >= 0 && r < SIZE && c >= 0 && c < SIZE && state.marks[r][c] === 'none';

  // Если есть 2 попадания на одной линии — добиваем вдоль оси
  if (activeHits.length >= 2) {
    const sameRow = activeHits.every(([r]) => r === activeHits[0][0]);
    const sameCol = activeHits.every(([, c]) => c === activeHits[0][1]);
    const candidates: Array<[number, number]> = [];
    if (sameRow) {
      const r = activeHits[0][0];
      const cols = activeHits.map(([, c]) => c).sort((a, b) => a - b);
      if (isFree(r, cols[0] - 1)) candidates.push([r, cols[0] - 1]);
      if (isFree(r, cols[cols.length - 1] + 1)) candidates.push([r, cols[cols.length - 1] + 1]);
    } else if (sameCol) {
      const c = activeHits[0][1];
      const rows = activeHits.map(([r]) => r).sort((a, b) => a - b);
      if (isFree(rows[0] - 1, c)) candidates.push([rows[0] - 1, c]);
      if (isFree(rows[rows.length - 1] + 1, c)) candidates.push([rows[rows.length - 1] + 1, c]);
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  // Если есть одно попадание — бьём по соседям
  if (activeHits.length > 0) {
    const neighbors: Array<[number, number]> = [];
    for (const [hr, hc] of activeHits) {
      for (const [dr, dc] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (isFree(hr + dr, hc + dc)) neighbors.push([hr + dr, hc + dc]);
      }
    }
    if (neighbors.length > 0) {
      return neighbors[Math.floor(Math.random() * neighbors.length)];
    }
  }

  // Иначе случайная свободная клетка (с приоритетом шахматного паттерна для эффективности)
  const checkerboard: Array<[number, number]> = [];
  const allFree: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.marks[r][c] === 'none') {
        allFree.push([r, c]);
        if ((r + c) % 2 === 0) checkerboard.push([r, c]);
      }
    }
  }
  const pool = checkerboard.length > 0 ? checkerboard : allFree;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function getShipSegmentShape(ship: PlacedShip, r: number, c: number): React.CSSProperties {
  if (ship.len === 1) return { borderRadius: 7 };
  const idx = ship.cells.findIndex(([sr, sc]) => sr === r && sc === c);
  if (ship.horiz) {
    if (idx === 0) return { borderRadius: '8px 2px 2px 8px' };
    if (idx === ship.len - 1) return { borderRadius: '2px 8px 8px 2px' };
    return { borderRadius: 2 };
  }
  if (idx === 0) return { borderRadius: '8px 8px 2px 2px' };
  if (idx === ship.len - 1) return { borderRadius: '2px 2px 8px 8px' };
  return { borderRadius: 2 };
}

export function BattleshipGame({ onGameEnd }: { onGameEnd: (won: boolean) => void }) {
  const [phase, setPhase] = useState<'setup' | 'battle' | 'gameover'>('setup');
  const [playerShips, setPlayerShips] = useState<PlacedShip[]>([]);
  const [playerMarks, setPlayerMarks] = useState<CellMark[][]>(() => emptyMarks());
  const [enemyState, setEnemyState] = useState<BoardState>(() => ({
    ships: generateRandomFleet(),
    marks: emptyMarks(),
  }));
  const [selectedLen, setSelectedLen] = useState<number>(4);
  const [horiz, setHoriz] = useState(true);
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const [radarPulseKey, setRadarPulseKey] = useState(0);
  const [popKey, setPopKey] = useState(0);
  const [lastShotKey, setLastShotKey] = useState<string>('');
  const [message, setMessage] = useState(
    'Расставьте флот вручную на своём поле или нажмите «Случайная расстановка». Клавиша R — поворот.',
  );

  // Горячая клавиша R для поворота корабля во время расстановки
  useEffect(() => {
    if (phase !== 'setup') return;
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'к') {
        setHoriz((h) => !h);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const remainingByLen = useMemo(() => {
    const need: Record<number, number> = { 4: 1, 3: 2, 2: 3, 1: 4 };
    for (const s of playerShips) need[s.len] = Math.max(0, (need[s.len] ?? 0) - 1);
    return need;
  }, [playerShips]);

  const totalRemainingShips =
    remainingByLen[4] + remainingByLen[3] + remainingByLen[2] + remainingByLen[1];

  const playerAlive = playerShips.filter((s) => !s.sunk).length;
  const enemyAlive = enemyState.ships.filter((s) => !s.sunk).length;

  function pickNextLen(nextShips: PlacedShip[]) {
    const need: Record<number, number> = { 4: 1, 3: 2, 2: 3, 1: 4 };
    for (const s of nextShips) need[s.len] = Math.max(0, need[s.len] - 1);
    for (const l of [4, 3, 2, 1]) {
      if (need[l] > 0) {
        setSelectedLen(l);
        return;
      }
    }
  }

  function handleRandomizeSetup() {
    const next = generateRandomFleet();
    setPlayerShips(next);
    setPopKey((k) => k + 1);
    setMessage('Флот случайно расставлен! Можно переставить любой корабль кликом или начать бой.');
  }

  function handleClearSetup() {
    setPlayerShips([]);
    setSelectedLen(4);
    setMessage('Поле очищено. Выберите корабль из дока и кликните по клетке.');
  }

  function handleStartBattle() {
    if (totalRemainingShips > 0) return;
    setPlayerMarks(emptyMarks());
    setEnemyState({ ships: generateRandomFleet(), marks: emptyMarks() });
    setPhase('battle');
    setRadarPulseKey((k) => k + 1);
    setMessage('Бой начался! Стреляйте по акватории соперника.');
  }

  function handleFullReset() {
    setPhase('setup');
    setPlayerShips([]);
    setPlayerMarks(emptyMarks());
    setEnemyState({ ships: generateRandomFleet(), marks: emptyMarks() });
    setSelectedLen(4);
    setHoriz(true);
    setHoverCell(null);
    setMessage('Расставьте флот вручную или нажмите «Случайная расстановка».');
  }

  function handlePlayerCellClick(r: number, c: number) {
    if (phase !== 'setup') return;
    // Если кликнули по уже стоящему кораблю — снимаем его для перестановки
    const existing = findShipAt(playerShips, r, c);
    if (existing) {
      const next = playerShips.filter((s) => s.id !== existing.id);
      setPlayerShips(next);
      setSelectedLen(existing.len);
      setHoriz(existing.horiz);
      setMessage(`${SHIP_NAMES[existing.len]} возвращён в док — поставьте его на новое место.`);
      return;
    }

    if ((remainingByLen[selectedLen] ?? 0) <= 0) return;
    if (!canPlaceShip(playerShips, r, c, selectedLen, horiz)) {
      setMessage('Нельзя поставить сюда: корабли не должны выходить за край или касаться друг друга.');
      return;
    }

    const placed: PlacedShip = {
      id: `p_${selectedLen}_${Date.now()}_${Math.random()}`,
      len: selectedLen,
      horiz,
      cells: shipCells(r, c, selectedLen, horiz),
      hits: 0,
      sunk: false,
    };
    const next = [...playerShips, placed];
    setPlayerShips(next);
    setPopKey((k) => k + 1);
    pickNextLen(next);
    if (next.length === FLEET_TEMPLATE.length) {
      setMessage('Весь флот на позициях! Нажмите «В бой!» для начала сражения.');
    } else {
      setMessage(`${SHIP_NAMES[selectedLen]} установлен. Осталось кораблей: ${FLEET_TEMPLATE.length - next.length}.`);
    }
  }

  function handleShootEnemy(r: number, c: number) {
    if (phase !== 'battle') return;
    if (enemyState.marks[r][c] !== 'none') return;

    const { next: nextEnemy, outcome, shipLen } = applyShot(enemyState, r, c);
    setEnemyState(nextEnemy);
    setLastShotKey(`e_${r}_${c}_${Date.now()}`);

    if (outcome === 'hit' || outcome === 'sunk') {
      if (nextEnemy.ships.every((s) => s.sunk)) {
        setPhase('gameover');
        setMessage('Победа! Весь флот соперника потоплен!');
        onGameEnd(true);
        return;
      }
      setMessage(
        outcome === 'sunk'
          ? `Корабль соперника (${shipLen}-палубный) потоплен! Стреляйте снова.`
          : 'Есть попадание! Ваш дополнительный выстрел.',
      );
      return;
    }

    // Ход бота (продолжает стрелять пока попадает)
    let curPlayer: BoardState = { ships: playerShips, marks: playerMarks };
    let botHits = 0;
    let botSunk = false;
    setRadarPulseKey((k) => k + 1);

    for (let step = 0; step < 12; step++) {
      const target = pickBotTarget(curPlayer);
      if (!target) break;
      const res = applyShot(curPlayer, target[0], target[1]);
      curPlayer = res.next;
      setLastShotKey(`p_${target[0]}_${target[1]}_${Date.now()}`);
      if (res.outcome === 'miss') break;
      botHits += 1;
      if (res.outcome === 'sunk') botSunk = true;
      if (curPlayer.ships.every((s) => s.sunk)) {
        setPlayerShips(curPlayer.ships);
        setPlayerMarks(curPlayer.marks);
        setPhase('gameover');
        setMessage('Флот потерян. Попробуйте новую расстановку!');
        onGameEnd(false);
        return;
      }
    }

    setPlayerShips(curPlayer.ships);
    setPlayerMarks(curPlayer.marks);
    setMessage(
      botSunk
        ? 'Мимо. Бот потопил один из ваших кораблей — ваш ход!'
        : botHits > 0
          ? `Мимо. Бот задел ваш флот (${botHits}×) — ваш ход!`
          : 'Мимо. Бот тоже промахнулся — стреляйте!',
    );
  }

  // Предпросмотр корабля при наведении во время расстановки
  const previewSet = useMemo(() => {
    if (phase !== 'setup' || !hoverCell || (remainingByLen[selectedLen] ?? 0) <= 0) {
      return { cells: new Set<string>(), valid: false };
    }
    const [hr, hc] = hoverCell;
    const valid = canPlaceShip(playerShips, hr, hc, selectedLen, horiz);
    const inBounds = shipCells(hr, hc, selectedLen, horiz).filter(
      ([rr, cc]) => rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE,
    );
    return { cells: new Set(inBounds.map(([rr, cc]) => `${rr}_${cc}`)), valid };
  }, [phase, hoverCell, remainingByLen, selectedLen, horiz, playerShips]);

  function renderFleetStatus(ships: PlacedShip[]) {
    return (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {ships
          .slice()
          .sort((a, b) => b.len - a.len)
          .map((s) => (
            <div
              key={s.id}
              title={`${SHIP_NAMES[s.len]} (${s.len})`}
              style={{
                display: 'inline-flex',
                gap: 2,
                opacity: s.sunk ? 0.35 : 1,
                textDecoration: s.sunk ? 'line-through' : 'none',
              }}
            >
              {Array.from({ length: s.len }, (_, i) => (
                <span
                  key={i}
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 2,
                    background: s.sunk ? 'var(--danger)' : 'var(--accent)',
                  }}
                />
              ))}
            </div>
          ))}
      </div>
    );
  }

  function renderOceanBoard(isEnemy: boolean) {
    const ships = isEnemy ? enemyState.ships : playerShips;
    const marks = isEnemy ? enemyState.marks : playerMarks;
    const revealEnemy = phase === 'gameover';

    return (
      <div style={{ position: 'relative' }}>
        {/* Верхние координаты А–К */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '22px repeat(10, minmax(0, 1fr))',
            gap: 2,
            marginBottom: 4,
            fontSize: 10.5,
            fontWeight: 700,
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
          className="mono"
        >
          <span />
          {LETTERS.map((ch) => (
            <span key={ch}>{ch}</span>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 4, alignItems: 'stretch' }}>
          {/* Левые координаты 1–10 */}
          <div
            style={{
              display: 'grid',
              gridTemplateRows: 'repeat(10, minmax(0, 1fr))',
              width: 18,
              fontSize: 10,
              fontWeight: 700,
              color: 'var(--text-muted)',
              alignItems: 'center',
              justifyItems: 'end',
            }}
            className="mono"
          >
            {Array.from({ length: SIZE }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>

          {/* Сама сетка 10×10 */}
          <div
            className="bs-board-ocean"
            onMouseLeave={() => !isEnemy && setHoverCell(null)}
            onContextMenu={(e) => {
              if (!isEnemy && phase === 'setup') {
                e.preventDefault();
                setHoriz((h) => !h);
              }
            }}
            style={{
              position: 'relative',
              flex: 1,
              display: 'grid',
              gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
              gridTemplateRows: 'repeat(10, minmax(0, 1fr))',
              gap: 2,
              padding: 4,
              borderRadius: 10,
              aspectRatio: '1 / 1',
              overflow: 'hidden',
              boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.32)',
            }}
          >
            {isEnemy && phase === 'battle' && (
              <div key={`radar_${radarPulseKey}`} className="bs-radar-beam" />
            )}

            {Array.from({ length: SIZE }, (_, r) =>
              Array.from({ length: SIZE }, (_, c) => {
                const key = `${r}_${c}`;
                const mark = marks[r][c];
                const ship = findShipAt(ships, r, c);
                const showShip = Boolean(ship && (!isEnemy || ship.sunk || revealEnemy));
                const isPreview = !isEnemy && phase === 'setup' && previewSet.cells.has(key);
                const isHit = mark === 'hit';
                const isMiss = mark === 'miss';
                const isAuto = mark === 'auto_clear';
                const isRecent = lastShotKey.startsWith(`${isEnemy ? 'e' : 'p'}_${r}_${c}_`);

                let cellBg = 'rgba(255, 255, 255, 0.08)';
                if (isPreview) {
                  cellBg = previewSet.valid
                    ? 'rgba(45, 212, 191, 0.48)'
                    : 'rgba(248, 113, 113, 0.56)';
                }

                return (
                  <button
                    key={key}
                    type="button"
                    onMouseEnter={() => !isEnemy && phase === 'setup' && setHoverCell([r, c])}
                    onClick={() =>
                      isEnemy ? handleShootEnemy(r, c) : handlePlayerCellClick(r, c)
                    }
                    disabled={
                      isEnemy
                        ? phase !== 'battle' || mark !== 'none'
                        : phase !== 'setup'
                    }
                    aria-label={`${isEnemy ? 'Соперник' : 'Вы'} ${LETTERS[c]}${r + 1}`}
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '100%',
                      minWidth: 0,
                      minHeight: 0,
                      aspectRatio: '1 / 1',
                      boxSizing: 'border-box',
                      padding: 0,
                      border: isPreview
                        ? `1px solid ${previewSet.valid ? '#5eead4' : '#fca5a5'}`
                        : '1px solid rgba(255,255,255,0.11)',
                      borderRadius: 4,
                      background: cellBg,
                      cursor:
                        isEnemy && phase === 'battle' && mark === 'none'
                          ? 'crosshair'
                          : !isEnemy && phase === 'setup'
                            ? 'pointer'
                            : 'default',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Корпус корабля */}
                    {showShip && ship && (
                      <span
                        key={`hull_${popKey}_${ship.id}`}
                        className={!isEnemy && phase === 'setup' ? 'bs-ship-pop' : undefined}
                        style={{
                          position: 'absolute',
                          inset: 2,
                          background: ship.sunk
                            ? 'linear-gradient(145deg, #472427 0%, #2a1416 100%)'
                            : isEnemy && revealEnemy
                              ? 'rgba(148, 163, 184, 0.45)'
                              : 'linear-gradient(145deg, #d7e6e4 0%, #8eb0aa 100%)',
                          border: ship.sunk
                            ? '1px solid #ef4444'
                            : isEnemy && revealEnemy
                              ? '1px dashed rgba(255,255,255,0.6)'
                              : '1px solid rgba(15, 23, 42, 0.35)',
                          boxShadow: ship.sunk ? 'none' : '0 2px 4px rgba(0,0,0,0.28)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          ...getShipSegmentShape(ship, r, c),
                        }}
                      >
                        {!isHit && !ship.sunk && (
                          <span
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: '50%',
                              background: 'rgba(14, 79, 97, 0.65)',
                            }}
                          />
                        )}
                      </span>
                    )}

                    {/* Промах и автоочистка вокруг потопленного корабля */}
                    {(isMiss || isAuto) && (
                      <>
                        {isMiss && isRecent && (
                          <span key={lastShotKey} className="bs-splash-ring" />
                        )}
                        <span
                          style={{
                            width: isMiss ? '28%' : '20%',
                            height: isMiss ? '28%' : '20%',
                            borderRadius: '50%',
                            background: isMiss
                              ? 'rgba(224, 242, 254, 0.85)'
                              : 'rgba(186, 230, 253, 0.38)',
                            pointerEvents: 'none',
                          }}
                        />
                      </>
                    )}

                    {/* Попадание */}
                    {isHit && (
                      <span
                        key={isRecent ? lastShotKey : `hit_${key}`}
                        className={isRecent ? 'bs-hit-burst' : undefined}
                        style={{
                          position: 'relative',
                          zIndex: 3,
                          width: '72%',
                          height: '72%',
                          borderRadius: '50%',
                          background: ship?.sunk
                            ? 'radial-gradient(circle, #ef4444 0%, #991b1b 75%)'
                            : 'radial-gradient(circle, #fde047 0%, #f97316 55%, #dc2626 100%)',
                          boxShadow: ship?.sunk
                            ? '0 0 8px rgba(239,68,68,0.6)'
                            : '0 0 10px rgba(249,115,22,0.85)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff',
                          fontWeight: 900,
                          fontSize: 'clamp(10px, 1.8vw, 13px)',
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </span>
                    )}
                  </button>
                );
              }),
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Панель статуса */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500 }}>
          <Crosshair size={16} color="var(--accent)" />
          <span>{message}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {phase !== 'setup' && (
            <>
              <span className="badge tabular">Ваш флот: {playerAlive}/10</span>
              <span className="badge badge-accent tabular">Соперник: {enemyAlive}/10</span>
            </>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleFullReset}>
            <RotateCw size={13} /> Новая расстановка
          </button>
        </div>
      </div>

      {phase === 'setup' ? (
        <div className="game-split-layout">
          {/* Поле ручной расстановки */}
          <div className="card" style={{ padding: 16 }}>
            <div className="section-title" style={{ fontSize: 13.5, marginBottom: 10 }}>
              Ваше поле — расставьте корабли ({playerShips.length}/10)
            </div>
            {renderOceanBoard(false)}
          </div>

          {/* Док кораблей и управление */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15 }}>Док флота</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setHoriz((h) => !h)}
              >
                <RotateCw size={13} /> {horiz ? 'Горизонтально (R)' : 'Вертикально (R)'}
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[4, 3, 2, 1].map((len) => {
                const left = remainingByLen[len] ?? 0;
                const active = selectedLen === len && left > 0;
                return (
                  <button
                    key={len}
                    type="button"
                    disabled={left === 0}
                    onClick={() => setSelectedLen(len)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: active
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                      background: active ? 'var(--accent-soft)' : 'var(--surface)',
                      cursor: left === 0 ? 'default' : 'pointer',
                      opacity: left === 0 ? 0.45 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ display: 'inline-flex', gap: 3 }}>
                        {Array.from({ length: len }, (_, i) => (
                          <span
                            key={i}
                            style={{
                              width: 18,
                              height: 14,
                              borderRadius: 3,
                              background: active
                                ? 'var(--accent)'
                                : 'linear-gradient(145deg, #0e4f61 0%, #0f6270 100%)',
                              border: '1px solid rgba(15, 23, 42, 0.25)',
                            }}
                          />
                        ))}
                      </div>
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {SHIP_NAMES[len]} ({len})
                      </span>
                    </div>
                    <span className="badge mono">×{left}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRandomizeSetup}
              >
                <Shuffle size={14} /> Случайная расстановка
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearSetup}
                disabled={playerShips.length === 0}
              >
                <Trash2 size={14} /> Очистить
              </button>
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Кликните по клетке, чтобы поставить корабль. Кликните по уже стоящему кораблю, чтобы
              убрать его обратно в док. Правая кнопка мыши или <strong>R</strong> — поворот.
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={totalRemainingShips > 0}
              onClick={handleStartBattle}
            >
              <Play size={16} fill="currentColor" />{' '}
              {totalRemainingShips > 0
                ? `Осталось расставить: ${totalRemainingShips}`
                : 'В бой!'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid-2" style={{ gap: 16 }}>
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-title" style={{ fontSize: 13.5, margin: 0 }}>
                Акватория соперника
              </div>
              {renderFleetStatus(enemyState.ships)}
            </div>
            {renderOceanBoard(true)}
          </div>

          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-title" style={{ fontSize: 13.5, margin: 0 }}>
                Ваш флот
              </div>
              {renderFleetStatus(playerShips)}
            </div>
            {renderOceanBoard(false)}
          </div>
        </div>
      )}
    </div>
  );
}
