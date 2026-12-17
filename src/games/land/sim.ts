// 땅따먹기: 내 땅에 돌을 놓고 세 번 안에 튕겨 내 땅으로 돌아오면, 돌이 지나간 선 안쪽 빈 땅이 내 땅이 된다.
// 밖으로 나가거나, 상대 땅에 멈추거나, 세 번 안에 못 돌아오면 그 차례는 허탕.
import type { Side } from '../../app/types';
import type { Level } from '../field';

export const W = 1000;
export const H = 560;
export const CELL = 10;
export const GX = W / CELL;
export const GY = H / CELL;
export const HOME_R = 150;
export const STONE = 10;
/** 힘 100으로 튕겼을 때 가는 거리 */
export const MAXD = 330;
export const MAX_FLICKS = 3;
export const TURNS = 8;

type P = [number, number];
export interface State {
  /** 칸마다 주인: -1 빈 땅, 0, 1 */
  cells: number[];
  turn: Side;
  /** 지금까지 끝난 차례 수(둘 합) */
  played: number;
  phase: 'place' | 'flick';
  /** 놓은 곳부터 멈춘 곳들 */
  path: P[];
  over: boolean;
  winner: Side | null;
  /** 지난 차례 결과 */
  last: { who: Side; gained: number; why: 'ok' | 'out' | 'foe' | 'far' } | null;
}

const corner = (i: Side): P => (i === 0 ? [0, H] : [W, 0]);

export function init(): State {
  const cells: number[] = [];
  for (let gy = 0; gy < GY; gy++)
    for (let gx = 0; gx < GX; gx++) {
      const x = gx * CELL + CELL / 2;
      const y = gy * CELL + CELL / 2;
      let o = -1;
      for (const i of [0, 1] as Side[]) {
        const [cx, cy] = corner(i);
        if (Math.hypot(x - cx, y - cy) < HOME_R) o = i;
      }
      cells.push(o);
    }
  return { cells, turn: 0, played: 0, phase: 'place', path: [], over: false, winner: null, last: null };
}

export function ownerAt(s: State, x: number, y: number) {
  if (x < 0 || y < 0 || x >= W || y >= H) return -2;
  return s.cells[Math.floor(y / CELL) * GX + Math.floor(x / CELL)];
}

export const count = (s: State): [number, number] => {
  const c: [number, number] = [0, 0];
  for (const o of s.cells) if (o >= 0) c[o]++;
  return c;
};
export const percent = (s: State, i: Side) => Math.round((count(s)[i] / s.cells.length) * 100);

/** 돌을 놓을 수 있는 곳: 내 땅 */
export function place(prev: State, x: number, y: number): State | null {
  if (prev.over || prev.phase !== 'place' || ownerAt(prev, x, y) !== prev.turn) return null;
  return { ...prev, phase: 'flick', path: [[x, y]] };
}

export function stopAt(from: P, angle: number, power: number): P {
  const d = Math.max(0, Math.min(1, power)) * MAXD;
  return [from[0] + Math.cos(angle) * d, from[1] + Math.sin(angle) * d];
}

function pointIn(poly: P[], x: number, y: number) {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a];
    const [xb, yb] = poly[b];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

/** 다각형 안 빈 칸 */
export function freeInside(s: State, poly: P[]) {
  const out: number[] = [];
  if (poly.length < 3) return out;
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs) / CELL));
  const x1 = Math.min(GX - 1, Math.floor(Math.max(...xs) / CELL));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) / CELL));
  const y1 = Math.min(GY - 1, Math.floor(Math.max(...ys) / CELL));
  for (let gy = y0; gy <= y1; gy++)
    for (let gx = x0; gx <= x1; gx++) {
      const k = gy * GX + gx;
      if (s.cells[k] === -1 && pointIn(poly, gx * CELL + CELL / 2, gy * CELL + CELL / 2)) out.push(k);
    }
  return out;
}

function endTurn(s: State, gained: number, why: 'ok' | 'out' | 'foe' | 'far'): State {
  const n: State = { ...s, phase: 'place', path: [], played: s.played + 1, last: { who: s.turn, gained, why }, turn: (1 - s.turn) as Side };
  const free = n.cells.filter((o) => o === -1).length;
  if (n.played >= TURNS * 2 || free < n.cells.length * 0.03) {
    n.over = true;
    const c = count(n);
    n.winner = c[0] === c[1] ? null : c[0] > c[1] ? 0 : 1;
  }
  return n;
}

/** 튕긴 결과 */
export function flick(prev: State, angle: number, power: number): { s: State; stop: P } {
  if (prev.over || prev.phase !== 'flick') return { s: prev, stop: prev.path.at(-1) ?? [0, 0] };
  const me = prev.turn;
  const from = prev.path[prev.path.length - 1];
  const stop = stopAt(from, angle, power);
  const s: State = { ...prev, path: [...prev.path, stop] };
  const [x, y] = stop;
  if (x < STONE || y < STONE || x > W - STONE || y > H - STONE) return { s: endTurn(s, 0, 'out'), stop };
  const o = ownerAt(s, x, y);
  if (o === 1 - me) return { s: endTurn(s, 0, 'foe'), stop };
  const flicks = s.path.length - 1;
  if (o === me && s.path.length >= 3) {
    const got = freeInside(s, s.path);
    const cells = s.cells.slice();
    for (const k of got) cells[k] = me;
    return { s: endTurn({ ...s, cells }, got.length, 'ok'), stop };
  }
  if (flicks >= MAX_FLICKS) return { s: endTurn(s, 0, 'far'), stop };
  return { s, stop };
}

// ── CPU
const ERR: Record<Level, { a: number; p: number; size: number }> = {
  easy: { a: 0.12, p: 0.14, size: 0.6 },
  normal: { a: 0.06, p: 0.07, size: 0.8 },
  hard: { a: 0.02, p: 0.025, size: 0.95 },
};

export interface Plan {
  start: P;
  /** 들를 곳들(마지막은 내 땅) */
  via: P[];
}

/** 놓을 곳과 세모 길을 고른다: 빈 땅을 가장 많이 감싸는 것 */
export function planTurn(s: State, rnd: () => number, level: Level): Plan {
  const me = s.turn;
  const mine: P[] = [];
  s.cells.forEach((o, k) => {
    if (o !== me) return;
    const gx = k % GX;
    const gy = (k - gx) / GX;
    // 가장자리 칸만(빈 땅과 닿은 곳)
    const edge = [k - 1, k + 1, k - GX, k + GX].some((n) => n >= 0 && n < s.cells.length && s.cells[n] === -1);
    if (edge && gx % 2 === 0 && gy % 2 === 0) mine.push([gx * CELL + CELL / 2, gy * CELL + CELL / 2]);
  });
  const size = ERR[level].size;
  let best: Plan = { start: mine[0] ?? corner(me), via: [] };
  let bestN = -1;
  for (let t = 0; t < 140 && mine.length; t++) {
    const start = mine[Math.floor(rnd() * mine.length)];
    const dir = rnd() * Math.PI * 2;
    const spread = 0.5 + rnd() * 0.7;
    const L = MAXD * size * (0.6 + rnd() * 0.4);
    const p1: P = [start[0] + Math.cos(dir - spread) * L, start[1] + Math.sin(dir - spread) * L];
    const p2: P = [start[0] + Math.cos(dir + spread) * L, start[1] + Math.sin(dir + spread) * L];
    const back: P = [start[0] + (start[0] - (p1[0] + p2[0]) / 2) * 0.08, start[1] + (start[1] - (p1[1] + p2[1]) / 2) * 0.08];
    const pts = [p1, p2];
    if (pts.some(([x, y]) => x < 30 || y < 30 || x > W - 30 || y > H - 30 || ownerAt(s, x, y) === 1 - me)) continue;
    if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > MAXD * 0.95) continue;
    if (ownerAt(s, back[0], back[1]) !== me) continue;
    const n = freeInside(s, [start, p1, p2]).length;
    if (n > bestN) {
      bestN = n;
      best = { start, via: [p1, p2, back] };
    }
  }
  return best;
}

/** 지금 돌 자리에서 다음 목표로 튕기는 각도·힘(수준만큼 빗나간다) */
export function flickTo(from: P, to: P, rnd: () => number, level: Level) {
  const e = ERR[level];
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return {
    angle: Math.atan2(to[1] - from[1], to[0] - from[0]) + (rnd() * 2 - 1) * e.a,
    power: Math.max(0.05, Math.min(1, (d / MAXD) * (1 + (rnd() * 2 - 1) * e.p))),
  };
}
