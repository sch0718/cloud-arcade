// 골목 막기: 내 동물을 맞은편 끝줄까지 먼저 보낸다. 차례마다 한 칸 걷거나 담장을 하나 놓는다.
import type { Side } from '../../app/types';

export const N = 9;
/** 담장이 놓이는 자리는 네 칸이 만나는 점(8×8) */
export const S = N - 1;
export const WALLS = 10;
/** 이 수까지 못 끝내면 더 가까운 쪽이 이긴다 */
export const MAX_MOVES = 200;

/** h: 위아래를 막는 가로 담장, v: 좌우를 막는 세로 담장. 둘 다 두 칸 길이 */
export type Dir = 'h' | 'v';
export type Act = { k: 'go'; to: number } | { k: 'wall'; d: Dir; at: number };

export interface State {
  pos: [number, number];
  left: [number, number];
  /** 점마다 놓인 담장('' 없음) */
  walls: ('' | Dir)[];
  /** 점마다 담장을 놓은 사람 */
  by: (Side | null)[];
  turn: Side;
  moves: number;
  over: boolean;
  /** 끝났을 때 이긴 쪽, 비기면 null */
  win: Side | null;
  last: Act | null;
}

export const row = (i: number) => Math.floor(i / N);
export const col = (i: number) => i % N;
/** 1P는 아래에서 위로, 2P는 위에서 아래로 */
export const goalRow = (p: Side) => (p === 0 ? 0 : N - 1);

export function init(first: Side = 0): State {
  const mid = Math.floor(N / 2);
  return {
    pos: [(N - 1) * N + mid, mid],
    left: [WALLS, WALLS],
    walls: Array(S * S).fill(''),
    by: Array(S * S).fill(null),
    turn: first,
    moves: 0,
    over: false,
    win: null,
    last: null,
  };
}

export function isState(v: unknown): v is State {
  const s = v as State | null;
  return !!s && Array.isArray(s.pos) && Array.isArray(s.walls) && s.walls.length === S * S && Array.isArray(s.by) && typeof s.moves === 'number';
}

const wallAt = (w: State['walls'], r: number, c: number) => (r >= 0 && r < S && c >= 0 && c < S ? w[r * S + c] : '');

/** i에서 (dr, dc)로 한 칸 갈 수 있으면 그 칸, 판 밖이거나 담장이면 -1 */
function next(w: State['walls'], i: number, dr: number, dc: number): number {
  const r = row(i);
  const c = col(i);
  const nr = r + dr;
  const nc = c + dc;
  if (nr < 0 || nr >= N || nc < 0 || nc >= N) return -1;
  if (dr) {
    const e = Math.min(r, nr);
    if (wallAt(w, e, c) === 'h' || wallAt(w, e, c - 1) === 'h') return -1;
  } else {
    const e = Math.min(c, nc);
    if (wallAt(w, r, e) === 'v' || wallAt(w, r - 1, e) === 'v') return -1;
  }
  return nr * N + nc;
}

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** 걸어갈 수 있는 칸. 상대와 마주 서면 뛰어넘고, 뒤가 막혔으면 옆으로 비켜 간다 */
export function steps(s: State, p: Side = s.turn): number[] {
  const foe = s.pos[1 - p];
  const out = new Set<number>();
  for (const [dr, dc] of DIRS) {
    const to = next(s.walls, s.pos[p], dr, dc);
    if (to < 0) continue;
    if (to !== foe) {
      out.add(to);
      continue;
    }
    const over = next(s.walls, foe, dr, dc);
    if (over >= 0) out.add(over);
    else
      for (const [er, ec] of dr ? [DIRS[2], DIRS[3]] : [DIRS[0], DIRS[1]]) {
        const side = next(s.walls, foe, er, ec);
        if (side >= 0) out.add(side);
      }
  }
  return [...out];
}

/** 끝줄까지 가장 짧은 길(지나는 칸, 출발 칸 포함). 상대 말은 없는 셈 친다. 길이 없으면 null */
export function path(walls: State['walls'], from: number, p: Side): number[] | null {
  const prev = new Int16Array(N * N).fill(-1);
  prev[from] = from;
  const q = [from];
  for (let k = 0; k < q.length; k++) {
    const i = q[k];
    if (row(i) === goalRow(p)) {
      const out = [i];
      while (out[0] !== from) out.unshift(prev[out[0]]);
      return out;
    }
    for (const [dr, dc] of DIRS) {
      const to = next(walls, i, dr, dc);
      if (to >= 0 && prev[to] < 0) {
        prev[to] = i;
        q.push(to);
      }
    }
  }
  return null;
}

export type WallBan = 'none-left' | 'overlap' | 'blocked';

/** 담장을 못 놓는 까닭. 놓을 수 있으면 null */
export function wallBan(s: State, d: Dir, at: number): WallBan | null {
  if (s.left[s.turn] <= 0) return 'none-left';
  if (!Number.isInteger(at) || at < 0 || at >= S * S || s.walls[at]) return 'overlap';
  const r = Math.floor(at / S);
  const c = at % S;
  const near = d === 'h' ? [wallAt(s.walls, r, c - 1), wallAt(s.walls, r, c + 1)] : [wallAt(s.walls, r - 1, c), wallAt(s.walls, r + 1, c)];
  if (near.includes(d)) return 'overlap';
  const walls = s.walls.slice();
  walls[at] = d;
  return path(walls, s.pos[0], 0) && path(walls, s.pos[1], 1) ? null : 'blocked';
}

export function canDo(s: State, a: Act): boolean {
  if (s.over) return false;
  return a.k === 'go' ? steps(s).includes(a.to) : (a.d === 'h' || a.d === 'v') && wallBan(s, a.d, a.at) === null;
}

/** 할 수 있는 수라고 보고 적용한다(canDo로 먼저 확인) */
export function apply(s: State, a: Act): State {
  const me = s.turn;
  const n: State = { ...s, turn: (1 - me) as Side, moves: s.moves + 1, last: a };
  if (a.k === 'go') {
    n.pos = [...s.pos];
    n.pos[me] = a.to;
    if (row(a.to) === goalRow(me)) {
      n.over = true;
      n.win = me;
    }
  } else {
    n.walls = s.walls.slice();
    n.walls[a.at] = a.d;
    n.by = s.by.slice();
    n.by[a.at] = me;
    n.left = [...s.left];
    n.left[me]--;
  }
  if (!n.over && n.moves >= MAX_MOVES) {
    const [a0, a1] = [dist(n, 0), dist(n, 1)];
    n.over = true;
    n.win = a0 === a1 ? null : a0 < a1 ? 0 : 1;
  }
  return n;
}

/** 끝줄까지 남은 걸음 */
export function dist(s: State, p: Side): number {
  return path(s.walls, s.pos[p], p)!.length - 1;
}
