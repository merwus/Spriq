import { Chess } from 'chess.js';

// The original unscoped keys remain on this device for guests only. Signed-in
// learners never inherit another local player's board, result or game choice.
export type GameStorageBase='spriq_games_active_v1'|'spriq_chess_state_v1'|'spriq_battleship_state_v1';
export const gameStorageKey=(base:GameStorageBase,scope='guest')=>scope==='guest'?base:base+':'+encodeURIComponent(scope);

export interface SavedChessState {
  pgn:string;playerColor:'w'|'b';reported:boolean;
  lastMove:{from:string;to:string;captured:boolean;seq:number}|null;
}
const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const square=(v:unknown):v is string=>typeof v==='string'&&/^[a-h][1-8]$/.test(v);
export function parseChessSave(raw:string|null):SavedChessState|null{
  try{
    if(!raw||raw.length>100_000)return null;
    const o:unknown=JSON.parse(raw);if(!record(o)||typeof o.pgn!=='string'||o.pgn.length>90_000||!['w','b'].includes(String(o.playerColor))||typeof o.reported!=='boolean')return null;
    if(o.lastMove!==null&&(!record(o.lastMove)||!square(o.lastMove.from)||!square(o.lastMove.to)||typeof o.lastMove.captured!=='boolean'||!integer(o.lastMove.seq,0,1e9)))return null;
    const game=new Chess();if(o.pgn)game.loadPgn(o.pgn); // reject corrupt/illegal game history before mounting board
    return o as unknown as SavedChessState;
  }catch{return null;}
}
export interface PlacedShip {id:string;len:number;horiz:boolean;cells:Array<[number,number]>;hits:number;sunk:boolean}
export type CellMark='none'|'miss'|'hit'|'auto_clear';
export interface BoardState {ships:PlacedShip[];marks:CellMark[][]}
export interface SavedBattleshipState {
  phase:'setup'|'battle'|'gameover';turn:'player'|'bot';playerShips:PlacedShip[];playerMarks:CellMark[][];enemyState:BoardState;
  selectedLen:number;horiz:boolean;message:string;
}
const MAX_FLEET:Record<number,number>={1:4,2:3,3:2,4:1};
function validMarks(m:unknown):m is CellMark[][]{
  return Array.isArray(m)&&m.length===10&&m.every(row=>Array.isArray(row)&&row.length===10&&row.every(cell=>['none','miss','hit','auto_clear'].includes(cell)));
}
export function validFleet(ships:unknown,marks:CellMark[][],full:boolean):ships is PlacedShip[]{
  if(!Array.isArray(ships)||ships.length>10||(full&&ships.length!==10))return false;
  const ids=new Set<string>(),occupied=new Map<string,string>(),counts:Record<number,number>={};
  for(const s of ships){
    if(!record(s)||typeof s.id!=='string'||!s.id||s.id.length>180||ids.has(s.id)||!integer(s.len,1,4)||typeof s.horiz!=='boolean'||!Array.isArray(s.cells)||s.cells.length!==s.len||!integer(s.hits,0,s.len)||typeof s.sunk!=='boolean'||s.sunk!==(s.hits===s.len))return false;
    ids.add(s.id);counts[s.len]=(counts[s.len]??0)+1;if(counts[s.len]>MAX_FLEET[s.len])return false;
    let hits=0;let first:[number,number]|null=null;
    for(const [index,cell] of s.cells.entries()){
      if(!Array.isArray(cell)||cell.length!==2||!integer(cell[0],0,9)||!integer(cell[1],0,9))return false;
      const [r,c]=cell as [number,number];first??=[r,c];
      if(r!==first[0]+(s.horiz?0:index)||c!==first[1]+(s.horiz?index:0))return false;
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const owner=occupied.get(`${r+dr}:${c+dc}`);if(owner&&owner!==s.id)return false;}
      if(occupied.has(`${r}:${c}`)||marks[r][c]==='miss'||marks[r][c]==='auto_clear')return false;
      if(marks[r][c]==='hit')hits++;occupied.set(`${r}:${c}`,s.id);
    }
    if(hits!==s.hits)return false;
  }
  for(let r=0;r<10;r++)for(let c=0;c<10;c++)if(marks[r][c]==='hit'&&!occupied.has(`${r}:${c}`))return false;
  return true;
}
export function parseBattleshipSave(raw:string|null):SavedBattleshipState|null{
  try{
    if(!raw||raw.length>100_000)return null;
    const o:unknown=JSON.parse(raw);if(!record(o)||!['setup','battle','gameover'].includes(String(o.phase))||!['player','bot'].includes(String(o.turn))||!record(o.enemyState)||!validMarks(o.playerMarks)||!validMarks(o.enemyState.marks)||!validFleet(o.playerShips,o.playerMarks,o.phase!=='setup')||!validFleet(o.enemyState.ships,o.enemyState.marks,true)||!integer(o.selectedLen,1,4)||typeof o.horiz!=='boolean'||typeof o.message!=='string'||o.message.length>1000)return null;
    const ended=o.playerShips.length===10&&o.playerShips.every(s=>s.sunk)||o.enemyState.ships.every(s=>s.sunk);
    if((o.phase==='gameover')!==ended)return null;
    if(o.phase==='setup'&&(o.playerMarks.some(row=>row.some(m=>m!=='none'))||o.enemyState.marks.some(row=>row.some(m=>m!=='none'))))return null;
    return o as unknown as SavedBattleshipState;
  }catch{return null;}
}
