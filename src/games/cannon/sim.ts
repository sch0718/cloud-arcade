// 간식 대포: 차례로 각도와 힘을 정해 쏜다. 바람이 불고, 떨어진 곳은 땅이 파인다.
// 좌표: 가로 W, 세로 H, y는 아래로 커진다.
import type { Side } from '../../app/types';
import { makeRng } from '../../core/random';
import { SHELLS, type ShellDef, type ShellId } from './shells';

export const W = 1000;
export const H = 500;
export const COL = 4;
const N = W / COL;
export const G = 420;
export const VMAX = 720;
export const WIND_MAX = 70;
/** 기본탄이 터지는 반경 */
export const BLAST = SHELLS.yarn.blast;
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

export interface Boom {
  x: number;
  y: number;
  blast: number;
  crater: number;
  dmg: number;
  direct: Side | null;
}

export interface Part {
  path: [number, number][];
  delay: number;
  boom: Boom | null;
  art: string;
}

export interface Shot {
  parts: Part[];
}

const sides = [0, 1] as const;

function explosion(def: ShellDef, x: number, y: number, direct: Side | null): Boom {
  return { x, y, blast: def.blast, crater: def.crater, dmg: def.dmg, direct };
}

function hitBody(bodies: ReturnType<typeof body>[], x: number, y: number, skip: Side | null): Side | null {
  for (const i of sides) {
    const b = bodies[i];
    if (i !== skip && Math.hypot(x - b.x, y - b.y) < BODY + 6) return i;
  }
  return null;
}

function slide(s: State, x: number, vx: number, bodies: ReturnType<typeof body>[], def: ShellDef, part: Part): Boom | null {
  const slope = (x: number) => (groundAt(s.ground, x + COL) - groundAt(s.ground, x - COL)) / (2 * COL);
  let v = Math.abs(vx) * 0.6 * (Math.sign(slope(x)) || Math.sign(vx));
  let y = groundAt(s.ground, x);
  for (let k = 1; k <= 240; k++) {
    v = (v + slope(x) * 900 * DT) * 0.985;
    x += v * DT;
    y = groundAt(s.ground, x);
    part.path.push([x, y]);
    if (x < 0 || x >= W) return null;
    const direct = hitBody(bodies, x, y, null);
    if (direct !== null || (k >= 10 && Math.abs(v) < 12)) return explosion(def, x, y, direct);
  }
  return explosion(def, x, y, null);
}

function fly(s: State, x: number, y: number, vx: number, vy: number, def: ShellDef, from: Side, art: string): Part {
  const part: Part = { path: [[x, y]], delay: 0, boom: null, art };
  const bodies = sides.map((i) => body(s, i));
  let bounced = false;
  for (let k = 0; k < 1500; k++) {
    vx += s.wind * def.wind * DT;
    vy += G * def.grav * DT;
    x += vx * DT;
    y += vy * DT;
    part.path.push([x, y]);
    if (x < -60 || x > W + 60 || y > H + 40) break;

    // 막 쏜 포탄이 제 몸에 걸리지 않게 한다.
    const direct = hitBody(bodies, x, y, k < 12 ? from : null);
    if (direct !== null) {
      part.boom = explosion(def, x, y, direct);
      break;
    }
    const groundY = groundAt(s.ground, x);
    if (x < 0 || x >= W || y < groundY) continue;
    if (def.kind === 'bounce' && !bounced) {
      bounced = true;
      y = groundY - 1;
      part.path[part.path.length - 1] = [x, y];
      vy = -0.55 * Math.abs(vy);
      vx *= 0.75;
      continue;
    }
    if (def.kind === 'slide') {
      part.path[part.path.length - 1] = [x, groundY];
      part.boom = slide(s, x, vx, bodies, def, part);
    } else {
      part.boom = explosion(def, x, y, null);
    }
    break;
  }
  return part;
}

function swarm(s: State, carrier: Part, def: ShellDef): Part[] {
  if (!carrier.boom) return [carrier];
  const { x, y } = carrier.boom;
  const rng = makeRng((s.seed ^ Math.imul(s.shot + 1, 2654435761)) >>> 0);
  const bees = Array.from({ length: 5 }, (): Part => {
    const tx = Math.max(0, Math.min(W - 1, x + (rng() * 2 - 1) * 80));
    const ty = groundAt(s.ground, tx);
    const path = Array.from({ length: 21 }, (_, k): [number, number] => {
      const t = k / 20;
      return [x * (1 - t) + tx * t, y * (1 - t) + ty * t - 120 * t * (1 - t)];
    });
    return { path, delay: carrier.path.length, boom: explosion(def, tx, ty, null), art: 'bee' };
  });
  return [{ ...carrier, boom: null }, ...bees];
}

/** 포탄이 어디로 가는지 계산한다. 판은 바꾸지 않는다. */
export function trace(s: State, angle: number, power: number, shell: ShellId = 'yarn', from = s.turn): Shot {
  const def = SHELLS[shell];
  const d = dirOf(from);
  const v = Math.max(0.05, Math.min(1, power)) * VMAX * def.speed;
  const me = body(s, from);
  const center = Math.max(0, Math.min(90, angle));
  const offsets = def.kind === 'split3' ? [-7, 0, 7] : [0];
  const parts = offsets.map((offset) => {
    const a = ((center + offset) * Math.PI) / 180;
    return fly(s, me.x + d * 18, me.y - 16, Math.cos(a) * v * d, -Math.sin(a) * v, def, from, def.kind === 'split3' ? 'churu-1' : shell);
  });
  return { parts: def.kind === 'swarm' ? swarm(s, parts[0], def) : parts };
}

export function damageOf(s: State, shot: Shot): [number, number] {
  const dmg: [number, number] = [0, 0];
  const bodies = sides.map((i) => body(s, i));
  for (const { boom } of shot.parts) {
    if (!boom) continue;
    for (const i of sides) {
      const b = bodies[i];
      const dist = Math.hypot(b.x - boom.x, b.y - boom.y);
      if (dist < boom.blast) dmg[i] += Math.round(boom.dmg * (1 - dist / boom.blast));
      if (boom.direct === i) dmg[i] += Math.round((boom.dmg * 3) / 8);
    }
  }
  return dmg;
}

/** 쏘기 전 몸의 위치로 피해를 계산하고, 조각 순서대로 땅을 판다. */
export function fire(prev: State, angle: number, power: number, shell: ShellId = 'yarn'): { s: State; shot: Shot; dmg: [number, number] } {
  const shot = trace(prev, angle, power, shell);
  const dmg = damageOf(prev, shot);
  const s: State = {
    ...prev,
    ground: prev.ground.slice(),
    x: [...prev.x],
    hp: [Math.max(0, prev.hp[0] - dmg[0]), Math.max(0, prev.hp[1] - dmg[1])],
  };
  for (const { boom } of shot.parts) {
    if (!boom) continue;
    const { x: ex, y: ey, crater } = boom;
    for (let k = 0; k < N; k++) {
      const dx = k * COL + COL / 2 - ex;
      if (Math.abs(dx) >= crater) continue;
      const bottom = ey + Math.sqrt(crater * crater - dx * dx);
      s.ground[k] = Math.min(H - 6, Math.max(s.ground[k], bottom));
    }
  }
  if (s.hp[0] === 0 || s.hp[1] === 0) {
    s.over = true;
    s.winner = s.hp[0] === s.hp[1] ? null : s.hp[0] > s.hp[1] ? 0 : 1;
  }
  s.turn = (1 - s.turn) as Side;
  s.shot++;
  s.wind = windFor(s.seed, s.shot);
  s.move = MOVE;
  return { s, shot, dmg };
}

export type Level = 'easy' | 'normal' | 'hard';
const AIM_ERR: Record<Level, { a: number; p: number }> = {
  easy: { a: 7, p: 0.09 },
  normal: { a: 3.5, p: 0.045 },
  hard: { a: 1.2, p: 0.015 },
};

/** CPU는 상대 피해, 내 피해, 터진 거리를 함께 보고 각도와 힘을 고른다. */
export function aim(s: State, rnd: () => number, level: Level = 'normal', shell: ShellId = 'yarn'): { angle: number; power: number } {
  const other = (1 - s.turn) as Side;
  const target = body(s, other);
  let bestScore = -Infinity;
  let pick = { angle: 45, power: 0.7 };
  for (let a = 15; a <= 85; a += 2.5) {
    for (let p = 0.25; p <= 1.0001; p += 0.025) {
      const shot = trace(s, a, p, shell);
      const dmg = damageOf(s, shot);
      let distance = Infinity;
      for (const { boom } of shot.parts) {
        if (boom) distance = Math.min(distance, Math.hypot(boom.x - target.x, boom.y - target.y));
      }
      if (distance === Infinity) {
        for (const { path } of shot.parts) {
          const [x, y] = path[path.length - 1];
          distance = Math.min(distance, Math.hypot(x - target.x, y - target.y));
        }
      }
      const score = dmg[other] * 10 - dmg[s.turn] * 20 - distance;
      if (score > bestScore) {
        bestScore = score;
        pick = { angle: a, power: p };
      }
    }
  }
  const e = AIM_ERR[level];
  return {
    angle: Math.max(5, Math.min(88, pick.angle + (rnd() * 2 - 1) * e.a)),
    power: Math.max(0.1, Math.min(1, pick.power + (rnd() * 2 - 1) * e.p)),
  };
}
