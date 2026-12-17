// 간식 대포: 차례로 각도와 힘을 정해 쏜다. 바람이 불고, 떨어진 곳은 땅이 파인다.
// 좌표: 가로 W, 세로 H, y는 아래로 커진다.
import type { Side } from '../../app/types';
import { makeRng } from '../../core/random';

export const W = 1000;
export const H = 500;
export const COL = 4;
const N = W / COL;
export const G = 420;
export const VMAX = 720;
export const WIND_MAX = 70;
/** 터지는 반경(피해)과 파이는 반경 */
export const BLAST = 60;
export const CRATER = 34;
export const DMG = 40;
export const HP = 100;
/** 캐릭터 몸 반지름과 발에서 몸 가운데까지 */
export const BODY = 20;
export const DT = 1 / 60;
export const MOVE = 100;
const WALK_V = 70;
const MAX_SLOPE = 1.1;
const FLAT_COST = 0.8;
const CLIMB_COST = 2;

export interface State {
  seed: number;
  ground: number[];
  x: [number, number];
  hp: [number, number];
  turn: Side;
  shot: number;
  wind: number;
  move: number;
  over: boolean;
  winner: Side | null;
}

export const dirOf = (i: Side) => (i === 0 ? 1 : -1);

export function groundAt(g: number[], x: number) {
  const k = Math.max(0, Math.min(N - 1, Math.floor(x / COL)));
  return g[k];
}

export const body = (s: State, i: Side) => ({ x: s.x[i], y: groundAt(s.ground, s.x[i]) - BODY });

export function windFor(seed: number, shot: number) {
  const r = makeRng((seed ^ Math.imul(shot + 1, 7919)) >>> 0)();
  return Math.round((r * 2 - 1) * WIND_MAX);
}

export function init(seed: number): State {
  const rng = makeRng(seed);
  const p = [rng() * 6, rng() * 6, rng() * 6];
  const hill = 40 + rng() * 50;
  const ground = Array.from({ length: N }, (_, k) => {
    const t = k / N;
    // 가운데가 솟은 언덕 + 출렁임
    const y = 380 - hill * Math.sin(Math.PI * t) + 40 * Math.sin(k * 0.045 + p[0]) + 18 * Math.sin(k * 0.12 + p[1]) + 6 * Math.sin(k * 0.33 + p[2]);
    return Math.max(170, Math.min(H - 30, y));
  });
  const x: [number, number] = [100 + rng() * 70, W - 100 - rng() * 70];
  // 서 있는 자리는 평평하게
  for (const px of x) {
    const y = groundAt(ground, px);
    for (let k = Math.floor((px - 24) / COL); k <= Math.floor((px + 24) / COL); k++) if (k >= 0 && k < N) ground[k] = y;
  }
  return { seed, ground, x, hp: [HP, HP], turn: 0, shot: 0, wind: windFor(seed, 0), move: MOVE, over: false, winner: null };
}

export function walk(s: State, dir: -1 | 1, dt: number): State {
  if (s.over || s.move <= 0 || dt <= 0) return s;
  const i = s.turn;
  const other = s.x[1 - i];
  const start = s.x[i];
  const limit = dir === 1 ? W - BODY : BODY;
  const gap = 2 * BODY + 4;
  const towardOther = (other - start) * dir;
  const distance = Math.min(WALK_V * dt, (limit - start) * dir, towardOther >= 0 ? Math.max(0, towardOther - gap) : Infinity);
  const end = start + distance * dir;
  let x = start;
  let move = s.move;
  while ((end - x) * dir > 0 && move > 0) {
    // 열 경계마다 지형이 바뀌므로 그 자리에서 가파름과 비용을 다시 잰다.
    const boundary = dir === 1 ? (Math.floor(x / COL) + 1) * COL : (Math.ceil(x / COL) - 1) * COL;
    const next = dir === 1 ? Math.min(end, boundary) : Math.max(end, boundary);
    const oldY = groundAt(s.ground, x);
    // 왼쪽으로 걸을 때 열 경계 바로 왼쪽의 높이를 본다.
    const ahead = x + dir * 8 - (dir === -1 ? 1e-9 : 0);
    if (oldY - groundAt(s.ground, ahead) > 8 * MAX_SLOPE) break;
    const dx = next - x;
    const climb = Math.max(0, oldY - groundAt(s.ground, next));
    const cost = Math.abs(dx) * FLAT_COST + climb * CLIMB_COST;
    if (cost > move) {
      x += (dx * move) / cost;
      move = 0;
    } else {
      x = next;
      move -= cost;
    }
  }
  if (x === start) return s;
  const positions: State['x'] = [...s.x];
  positions[i] = x;
  return { ...s, x: positions, move };
}

export interface Shot {
  path: [number, number][];
  boom: { x: number; y: number } | null;
  /** 몸에 바로 맞았는지 */
  direct: Side | null;
}

/** 쏜 알이 어디로 가는지(판은 바꾸지 않는다) */
export function trace(s: State, angle: number, power: number, from: Side = s.turn): Shot {
  const d = dirOf(from);
  const a = (Math.max(0, Math.min(90, angle)) * Math.PI) / 180;
  const v = Math.max(0.05, Math.min(1, power)) * VMAX;
  const me = body(s, from);
  let x = me.x + d * 18;
  let y = me.y - 16;
  let vx = Math.cos(a) * v * d;
  let vy = -Math.sin(a) * v;
  const path: [number, number][] = [[x, y]];
  for (let k = 0; k < 1500; k++) {
    vx += s.wind * DT;
    vy += G * DT;
    x += vx * DT;
    y += vy * DT;
    path.push([x, y]);
    if (x < -60 || x > W + 60 || y > H + 40) return { path, boom: null, direct: null };
    for (const i of [0, 1] as Side[]) {
      if (i === from && k < 12) continue; // 막 쏜 알이 제 몸에 걸리지 않게
      const b = body(s, i);
      if (Math.hypot(x - b.x, y - b.y) < BODY + 6) return { path, boom: { x, y }, direct: i };
    }
    if (x >= 0 && x < W && y >= groundAt(s.ground, x)) return { path, boom: { x, y }, direct: null };
  }
  return { path, boom: null, direct: null };
}

/** 쏘고 결과를 판에 반영한다 */
export function fire(prev: State, angle: number, power: number): { s: State; shot: Shot; dmg: [number, number] } {
  const shot = trace(prev, angle, power);
  const s: State = { ...prev, ground: prev.ground.slice(), x: [...prev.x], hp: [...prev.hp] };
  const dmg: [number, number] = [0, 0];
  if (shot.boom) {
    const { x: ex, y: ey } = shot.boom;
    for (const i of [0, 1] as Side[]) {
      const b = body(s, i);
      const dist = Math.hypot(b.x - ex, b.y - ey);
      if (dist < BLAST) dmg[i] = Math.round(DMG * (1 - dist / BLAST)) + (shot.direct === i ? 15 : 0);
    }
    for (let k = 0; k < N; k++) {
      const dx = k * COL + COL / 2 - ex;
      if (Math.abs(dx) >= CRATER) continue;
      const bottom = ey + Math.sqrt(CRATER * CRATER - dx * dx);
      s.ground[k] = Math.min(H - 6, Math.max(s.ground[k], bottom));
    }
    s.hp = [Math.max(0, s.hp[0] - dmg[0]), Math.max(0, s.hp[1] - dmg[1])];
  }
  if (s.hp[0] === 0 || s.hp[1] === 0) {
    s.over = true;
    s.winner = s.hp[0] === s.hp[1] ? null : s.hp[0] > s.hp[1] ? 0 : 1;
  }
  s.turn = (1 - s.turn) as Side;
  s.shot++;
  s.wind = windFor(s.seed, s.shot);
  return { s, shot, dmg };
}

export type Level = 'easy' | 'normal' | 'hard';
const AIM_ERR: Record<Level, { a: number; p: number }> = {
  easy: { a: 7, p: 0.09 },
  normal: { a: 3.5, p: 0.045 },
  hard: { a: 1.2, p: 0.015 },
};

/** CPU: 여러 각도·힘을 미리 굴려 보고 상대에 가장 가까운 것을 고른 뒤, 수준만큼 빗나가게 */
export function aim(s: State, rnd: () => number, level: Level = 'normal'): { angle: number; power: number } {
  const target = body(s, (1 - s.turn) as Side);
  let bestD = Infinity;
  let pick = { angle: 45, power: 0.7 };
  for (let a = 15; a <= 85; a += 2.5)
    for (let p = 0.25; p <= 1.0001; p += 0.025) {
      const t = trace(s, a, p);
      const end = t.boom ?? { x: t.path[t.path.length - 1][0], y: t.path[t.path.length - 1][1] };
      const hitSelf = Math.hypot(end.x - s.x[s.turn], end.y - target.y) < BLAST;
      const d = Math.hypot(end.x - target.x, end.y - target.y) + (hitSelf ? 500 : 0);
      if (d < bestD) {
        bestD = d;
        pick = { angle: a, power: p };
      }
    }
  const e = AIM_ERR[level];
  return {
    angle: Math.max(5, Math.min(88, pick.angle + (rnd() * 2 - 1) * e.a)),
    power: Math.max(0.1, Math.min(1, pick.power + (rnd() * 2 - 1) * e.p)),
  };
}
