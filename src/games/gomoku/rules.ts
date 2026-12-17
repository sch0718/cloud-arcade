// 마카롱 오목. 15x15, 다섯 개 이상 한 줄이면 승리. 두 사람 모두 33(열린 삼 두 줄 동시)은 못 둔다.
import type { Side } from '../../app/types';

export const N = 15;
export type Cell = Side | null;

export interface State {
  board: Cell[];
  turn: Side;
  over: boolean;
  win: Side | null;
  line: number[];
  last: number | null;
  moves: number;
}

export const DIRS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function init(): State {
  return { board: Array(N * N).fill(null), turn: 0, over: false, win: null, line: [], last: null, moves: 0 };
}

export function at(board: Cell[], x: number, y: number): Cell | undefined {
  if (x < 0 || y < 0 || x >= N || y >= N) return undefined;
  return board[y * N + x];
}

/** i를 지나는 side의 한 줄(가장 긴 것) */
export function lineThrough(board: Cell[], i: number, side: Side): number[] {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  let best: number[] = [];
  for (const [dx, dy] of DIRS) {
    const cells = [i];
    for (const sgn of [1, -1]) {
      let x = x0 + dx * sgn;
      let y = y0 + dy * sgn;
      while (at(board, x, y) === side) {
        cells.push(y * N + x);
        x += dx * sgn;
        y += dy * sgn;
      }
    }
    if (cells.length > best.length) best = cells;
  }
  return best;
}

/** 이 방향으로 한 수만 더 두면 양쪽이 빈 넷(.XXXX.)이 되는가 = 열린 삼 */
function openThreeIn(board: Cell[], i: number, side: Side, dx: number, dy: number): boolean {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  const R = 5;
  const row: string[] = [];
  for (let k = -R; k <= R; k++) {
    const c = at(board, x0 + dx * k, y0 + dy * k);
    row.push(c === side ? 'X' : c === null ? '.' : 'O');
  }
  for (let k = 0; k < row.length; k++) {
    if (row[k] !== '.') continue;
    const t = row.slice();
    t[k] = 'X';
    const str = t.join('');
    // i(가운데 R)를 품은 .XXXX.
    for (let a = 0; a + 6 <= str.length; a++) {
      if (str.slice(a, a + 6) === '.XXXX.' && a + 1 <= R && R <= a + 4) return true;
    }
  }
  return false;
}

/** side가 i에 두면 33인가(그 수로 다섯이 되면 괜찮다) */
export function isDoubleThree(board: Cell[], i: number, side: Side): boolean {
  if (board[i] !== null) return false;
  const b = board.slice();
  b[i] = side;
  if (lineThrough(b, i, side).length >= 5) return false;
  let n = 0;
  for (const [dx, dy] of DIRS) if (openThreeIn(b, i, side, dx, dy)) n++;
  return n >= 2;
}

export function legal(s: State): number[] {
  if (s.over) return [];
  const out: number[] = [];
  s.board.forEach((c, i) => c === null && !isDoubleThree(s.board, i, s.turn) && out.push(i));
  return out;
}

export function apply(s: State, i: number): State {
  if (s.over || s.board[i] !== null || isDoubleThree(s.board, i, s.turn)) return s;
  const board = s.board.slice();
  board[i] = s.turn;
  const line = lineThrough(board, i, s.turn);
  const moves = s.moves + 1;
  if (line.length >= 5) {
    return { board, turn: s.turn, over: true, win: s.turn, line, last: i, moves };
  }
  const full = moves >= N * N;
  return { board, turn: s.turn === 0 ? 1 : 0, over: full, win: null, line: [], last: i, moves };
}

export function winner(s: State): Side | null | undefined {
  return s.over ? s.win : undefined;
}
