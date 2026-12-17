// 쿠키 뒤집기(오델로 규칙). 순수 함수만 둔다.
import type { Side } from '../../app/types';

export const N = 8;
export type Cell = Side | null;

export interface State {
  board: Cell[];
  turn: Side;
  over: boolean;
  /** 바로 앞 수에서 상대가 둘 곳이 없어 넘어갔는지 */
  passed: boolean;
  last: number | null;
  flipped: number[];
}

const DIRS = [-9, -8, -7, -1, 1, 7, 8, 9];

export function init(): State {
  const board: Cell[] = Array(N * N).fill(null);
  board[27] = 1;
  board[28] = 0;
  board[35] = 0;
  board[36] = 1;
  return { board, turn: 0, over: false, passed: false, last: null, flipped: [] };
}

function step(i: number, d: number): number {
  const x = i % N;
  const j = i + d;
  if (j < 0 || j >= N * N) return -1;
  const nx = j % N;
  if (Math.abs(nx - x) > 1) return -1;
  return j;
}

/** i에 side가 두면 뒤집히는 칸들 */
export function flipsFor(board: Cell[], i: number, side: Side): number[] {
  if (board[i] !== null) return [];
  const out: number[] = [];
  for (const d of DIRS) {
    const line: number[] = [];
    let j = step(i, d);
    while (j >= 0 && board[j] === 1 - side) {
      line.push(j);
      j = step(j, d);
    }
    if (j >= 0 && board[j] === side && line.length) out.push(...line);
  }
  return out;
}

export function legalFor(board: Cell[], side: Side): number[] {
  const out: number[] = [];
  for (let i = 0; i < N * N; i++) if (flipsFor(board, i, side).length) out.push(i);
  return out;
}

export function legal(s: State): number[] {
  return s.over ? [] : legalFor(s.board, s.turn);
}

export function apply(s: State, i: number): State {
  const flips = flipsFor(s.board, i, s.turn);
  if (s.over || !flips.length) return s;
  const board = s.board.slice();
  board[i] = s.turn;
  for (const f of flips) board[f] = s.turn;
  const next: Side = s.turn === 0 ? 1 : 0;
  if (legalFor(board, next).length) {
    return { board, turn: next, over: false, passed: false, last: i, flipped: flips };
  }
  if (legalFor(board, s.turn).length) {
    return { board, turn: s.turn, over: false, passed: true, last: i, flipped: flips };
  }
  return { board, turn: next, over: true, passed: false, last: i, flipped: flips };
}

export function count(s: State): [number, number] {
  let a = 0;
  let b = 0;
  for (const c of s.board) {
    if (c === 0) a++;
    else if (c === 1) b++;
  }
  return [a, b];
}

/** 끝났을 때 이긴 쪽, 비기면 null, 안 끝났으면 undefined */
export function winner(s: State): Side | null | undefined {
  if (!s.over) return undefined;
  const [a, b] = count(s);
  return a === b ? null : a > b ? 0 : 1;
}
