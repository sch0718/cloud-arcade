// 여행 미니 골프: 차례로 채를 골라 홀에 넣는다. 공끼리는 부딪히지 않는다.
// 좌표는 가로 W×H. 같은 수를 넣으면 두 폰에서 같은 길로 굴러간다.
import type { Side } from '../../app/types';
import { makeRng } from '../../core/random';
import type { Level } from '../field';

export const W = 1000;
export const H = 560;
export const BALL = 11;
export const CUP = 15;
export const VMAX = 1250;
export const MAX_STROKES = 7;
const DT = 1 / 120;
const ROLL = 170; // 잔디에서 늘 줄어드는 빠르기
const ROLL_K = 0.55;
const SAND = 1100;
const WALL_REST = 0.78;
const BUMP_REST = 1.05;
const CUP_SPEED = 380;
const PUTTER = 0.6;
const DRIVER = 1.3;
const WEDGE_CARRY = 560;
const WEDGE_LAND = 0.3;
const WOBBLE = 0.052;

export type Club = 'putter' | 'wedge' | 'driver';
export const CLUBS: { id: Club; name: string }[] = [
  { id: 'putter', name: '퍼터' },
  { id: 'wedge', name: '웨지' },
  { id: 'driver', name: '드라이버' },
];

type P = [number, number];
export interface Course {
  name: string;
  tee: P;
  cup: P;
  /** 바깥 울타리(닫힌 다각형) */
  outline: P[];
  /** 안쪽 막힌 곳(닫힌 다각형) */
  blocks?: P[][];
  /** 둥근 범퍼 [x, y, r] */
  bumps?: [number, number, number][];
  /** 모래 [x, y, w, h] */
  sand?: [number, number, number, number][];
  /** 연못 [x, y, w, h, r] */
  water?: [number, number, number, number, number][];
  par: number;
}

const rect = (x: number, y: number, w: number, h: number): P[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export const COURSES: Course[] = [
  {
    name: '에펠탑 잔디밭',
    tee: [160, 280],
    cup: [840, 280],
    outline: rect(80, 170, 840, 220),
    bumps: [[500, 280, 34]],
    par: 2,
  },
  {
    name: '센강 굽이길',
    tee: [150, 155],
    cup: [850, 405],
    outline: [
      [80, 80],
      [600, 80],
      [600, 330],
      [920, 330],
      [920, 480],
      [450, 480],
      [450, 230],
      [80, 230],
    ],
    water: [[480, 250, 92, 76, 34]],
    par: 3,
  },
  {
    name: '세비야 광장 분수',
    tee: [170, 280],
    cup: [830, 280],
    outline: rect(100, 60, 800, 440),
    bumps: [
      [700, 150, 28],
      [700, 410, 28],
    ],
    water: [[420, 200, 160, 160, 80]],
    par: 3,
  },
  {
    name: '바르셀로나 지그재그',
    tee: [160, 120],
    cup: [840, 440],
    outline: rect(80, 60, 840, 440),
    blocks: [rect(330, 60, 34, 300), rect(636, 200, 34, 300)],
    par: 3,
  },
  {
    name: '바르셀로네타 모래밭',
    tee: [170, 360],
    cup: [830, 360],
    outline: rect(100, 110, 800, 340),
    sand: [[390, 210, 220, 240]],
    bumps: [[500, 160, 22]],
    par: 3,
  },
  {
    name: '몽마르트르 돌아가기',
    tee: [150, 160],
    cup: [150, 410],
    outline: rect(80, 60, 840, 440),
    blocks: [rect(80, 262, 690, 36)],
    bumps: [[860, 280, 26]],
    par: 3,
  },
];

export interface State {
  seed: number;
  hole: number;
  pos: [P, P];
  strokes: [number, number];
  done: [boolean, boolean];
  /** 홀마다 친 수 */
  card: [number[], number[]];
  turn: Side;
  over: boolean;
  winner: Side | null;
}

export function init(seed = 0): State {
  const t = COURSES[0].tee;
  return { seed, hole: 0, pos: [[t[0], t[1] - 16], [t[0], t[1] + 16]], strokes: [0, 0], done: [false, false], card: [[], []], turn: 0, over: false, winner: null };
}

function segs(c: Course): [P, P][] {
  const out: [P, P][] = [];
  for (const poly of [c.outline, ...(c.blocks ?? [])]) for (let k = 0; k < poly.length; k++) out.push([poly[k], poly[(k + 1) % poly.length]]);
  return out;
}
const SEGS = COURSES.map(segs);

const inSand = (c: Course, x: number, y: number) => (c.sand ?? []).some(([sx, sy, sw, sh]) => x > sx && x < sx + sw && y > sy && y < sy + sh);

export function inWater(c: Course, x: number, y: number): boolean {
  return (c.water ?? []).some(([wx, wy, w, h, r]) => {
    if (x < wx || x > wx + w || y < wy || y > wy + h) return false;
    const dx = x - Math.max(wx + r, Math.min(wx + w - r, x));
    const dy = y - Math.max(wy + r, Math.min(wy + h - r, y));
    return dx * dx + dy * dy <= r * r;
  });
}

function segmentT(x: number, y: number, a: P, ex: number, ey: number): number {
  const len2 = ex * ex + ey * ey;
  return len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / len2));
}

function segmentDistance(x: number, y: number, a: P, b: P): number {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const t = segmentT(x, y, a, ex, ey);
  return Math.hypot(x - (a[0] + ex * t), y - (a[1] + ey * t));
}

export function aimLength(hole: number, from: P, angle: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let len = 2; len <= W; len += 2) {
    const x = from[0] + dx * len;
    const y = from[1] + dy * len;
    if (SEGS[hole].some(([a, b]) => segmentDistance(x, y, a, b) < BALL)) return len;
    if (COURSES[hole].bumps?.some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r + BALL)) return len;
  }
  return W;
}

export interface Roll {
  path: P[];
  end: P;
  inCup: boolean;
  air: number;
  penalty: 'water' | 'out' | null;
}

/** 공을 쳐 본다(판은 바꾸지 않는다) */
export function roll(hole: number, from: P, club: Club, angle: number, power: number): Roll {
  const c = COURSES[hole];
  const strength = Math.max(0.03, Math.min(1, power));
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const path: P[] = [from];
  let air = 0;
  let [x, y] = from;
  let speed = VMAX * strength * (club === 'driver' ? DRIVER : PUTTER);

  if (club === 'wedge') {
    const carry = WEDGE_CARRY * strength;
    air = Math.max(11, Math.ceil(carry / 10));
    for (let k = 1; k <= air; k++) {
      const distance = carry * (k / air);
      path.push([x + dx * distance, y + dy * distance]);
    }
    [x, y] = path[air];
    if (
      !pointIn(c.outline, x, y) ||
      c.blocks?.some((b) => pointIn(b, x, y)) ||
      SEGS[hole].some(([a, b]) => segmentDistance(x, y, a, b) < BALL)
    ) {
      return { path, end: from, inCup: false, air, penalty: 'out' };
    }
    if (inWater(c, x, y)) return { path, end: from, inCup: false, air, penalty: 'water' };
    speed = VMAX * strength * WEDGE_LAND;
  }

  return { ...rollFrom(hole, x, y, dx * speed, dy * speed, path), air };
}

function rollFrom(hole: number, x: number, y: number, vx: number, vy: number, path: P[]): Omit<Roll, 'air'> {
  const c = COURSES[hole];
  const walls = SEGS[hole];
  const bumps = c.bumps ?? [];
  for (let k = 0; k < 120 * 20; k++) {
    const n = Math.max(1, Math.ceil((Math.hypot(vx, vy) * DT) / 4));
    const step = DT / n;
    for (let sub = 0; sub < n; sub++) {
      x += vx * step;
      y += vy * step;
      for (const [a, b] of walls) {
        const ex = b[0] - a[0];
        const ey = b[1] - a[1];
        const t = segmentT(x, y, a, ex, ey);
        const qx = a[0] + ex * t;
        const qy = a[1] + ey * t;
        const dx = x - qx;
        const dy = y - qy;
        const d = Math.hypot(dx, dy);
        if (d >= BALL || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        x = qx + nx * BALL;
        y = qy + ny * BALL;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          vx -= (1 + WALL_REST) * vn * nx;
          vy -= (1 + WALL_REST) * vn * ny;
        }
      }
      for (const [bx, by, br] of bumps) {
        const dx = x - bx;
        const dy = y - by;
        const d = Math.hypot(dx, dy);
        if (d >= br + BALL || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        x = bx + nx * (br + BALL);
        y = by + ny * (br + BALL);
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          vx -= (1 + BUMP_REST) * vn * nx;
          vy -= (1 + BUMP_REST) * vn * ny;
        }
      }
      if (inWater(c, x, y)) {
        path.push([x, y]);
        return { path, end: path[0], inCup: false, penalty: 'water' };
      }
      const sp = Math.hypot(vx, vy);
      if (Math.hypot(x - c.cup[0], y - c.cup[1]) < CUP && sp < CUP_SPEED) {
        path.push([c.cup[0], c.cup[1]]);
        return { path, end: [c.cup[0], c.cup[1]], inCup: true, penalty: null };
      }
    }
    const sp = Math.hypot(vx, vy);
    const slow = (inSand(c, x, y) ? SAND : ROLL) * DT + sp * ROLL_K * DT;
    if (sp <= slow || sp < 3) {
      path.push([x, y]);
      return { path, end: [x, y], inCup: false, penalty: null };
    }
    vx *= (sp - slow) / sp;
    vy *= (sp - slow) / sp;
    if (k % 2 === 0) path.push([x, y]);
  }
  return { path, end: [x, y], inCup: false, penalty: null };
}

export function driverWobble(s: State): number {
  const hash = s.seed ^ Math.imul(s.hole + 1, 0x9e3779b1) ^ Math.imul(s.turn + 1, 0x85ebca6b) ^ Math.imul(s.strokes[s.turn] + 1, 0xc2b2ae35);
  return (makeRng(hash)() * 2 - 1) * WOBBLE;
}

/** 친 결과를 판에 반영한다 */
export function shoot(prev: State, club: Club, angle: number, power: number): { s: State; roll: Roll; holeDone: boolean } {
  const i = prev.turn;
  const r = roll(prev.hole, prev.pos[i], club, angle + (club === 'driver' ? driverWobble(prev) : 0), power);
  const s: State = {
    ...prev,
    pos: [[...prev.pos[0]], [...prev.pos[1]]] as [P, P],
    strokes: [...prev.strokes],
    done: [...prev.done],
    card: [[...prev.card[0]], [...prev.card[1]]],
  };
  s.pos[i] = r.end;
  s.strokes[i] = Math.min(MAX_STROKES, s.strokes[i] + (r.penalty ? 2 : 1));
  if (r.inCup || s.strokes[i] >= MAX_STROKES) s.done[i] = true;
  let holeDone = false;
  const o = (1 - i) as Side;
  if (!s.done[o]) s.turn = o;
  else if (!s.done[i]) s.turn = i;
  else {
    holeDone = true;
    s.card[0].push(s.strokes[0]);
    s.card[1].push(s.strokes[1]);
    if (s.hole + 1 >= COURSES.length) {
      s.over = true;
      const t = totals(s);
      s.winner = t[0] === t[1] ? null : t[0] < t[1] ? 0 : 1;
    } else {
      s.hole++;
      const t = COURSES[s.hole].tee;
      s.pos = [
        [t[0], t[1] - 16],
        [t[0], t[1] + 16],
      ];
      s.strokes = [0, 0];
      s.done = [false, false];
      s.turn = (s.hole % 2) as Side;
    }
  }
  return { s, roll: r, holeDone };
}

export const totals = (s: State): [number, number] => [s.card[0].reduce((a, b) => a + b, 0), s.card[1].reduce((a, b) => a + b, 0)];

// ── CPU: 홀까지 벽을 돌아가는 거리표를 만들어 두고, 여러 방향·힘을 굴려 가장 가까워지는 것을 고른다
const GC = 10;
const GW = W / GC;
const GH = H / GC;
const distCache = new Map<number, Float32Array>();

export function pointIn(poly: P[], x: number, y: number) {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a];
    const [xb, yb] = poly[b];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

export function distField(hole: number): Float32Array {
  const hit = distCache.get(hole);
  if (hit) return hit;
  const c = COURSES[hole];
  const open = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++)
    for (let gx = 0; gx < GW; gx++) {
      const x = gx * GC + GC / 2;
      const y = gy * GC + GC / 2;
      const ok = pointIn(c.outline, x, y) && !inWater(c, x, y) && !(c.blocks ?? []).some((b) => pointIn(b, x, y)) && !(c.bumps ?? []).some(([bx, by, br]) => Math.hypot(x - bx, y - by) < br);
      open[gy * GW + gx] = ok ? 1 : 0;
    }
  const dist = new Float32Array(GW * GH).fill(1e9);
  const start = Math.floor(c.cup[1] / GC) * GW + Math.floor(c.cup[0] / GC);
  dist[start] = 0;
  // 8방향 다익스트라(작은 격자라 단순한 큐로 충분)
  const q: number[] = [start];
  const STEPS: [number, number, number][] = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  while (q.length) {
    const k = q.shift()!;
    const kx = k % GW;
    const ky = (k - kx) / GW;
    for (const [dx, dy, w] of STEPS) {
      const nx = kx + dx;
      const ny = ky + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx;
      if (!open[n]) continue;
      const nd = dist[k] + w * GC;
      if (nd < dist[n]) {
        dist[n] = nd;
        q.push(n);
      }
    }
  }
  distCache.set(hole, dist);
  return dist;
}

export function pathDist(hole: number, p: P) {
  const gx = Math.max(0, Math.min(GW - 1, Math.floor(p[0] / GC)));
  const gy = Math.max(0, Math.min(GH - 1, Math.floor(p[1] / GC)));
  return distField(hole)[gy * GW + gx];
}

const AIM_ERR: Record<Level, { a: number; p: number }> = {
  easy: { a: 0.14, p: 0.22 },
  normal: { a: 0.09, p: 0.14 },
  hard: { a: 0.03, p: 0.05 },
};

export function pickClub(s: State): Club {
  const c = COURSES[s.hole];
  const from = s.pos[s.turn];
  if (c.bumps?.some(([x, y, r]) => segmentDistance(x, y, from, c.cup) < r + BALL)) return 'wedge';
  if (c.water?.length) {
    const dx = c.cup[0] - from[0];
    const dy = c.cup[1] - from[1];
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    for (let k = 0; k <= steps; k++) {
      if (inWater(c, from[0] + dx * (k / steps), from[1] + dy * (k / steps))) return 'wedge';
    }
  }
  return pathDist(s.hole, from) > 450 ? 'driver' : 'putter';
}

export function aim(s: State, rnd: () => number, level: Level): { club: Club; angle: number; power: number } {
  const from = s.pos[s.turn];
  const club = pickClub(s);
  const wobble = club === 'driver' ? driverWobble(s) : 0;
  const penaltyScore = pathDist(s.hole, from) + 200;
  let best = Infinity;
  let pick = { angle: 0, power: 0.5 };
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    for (let j = 0; j < 12; j++) {
      const p = 0.08 + (j * 0.92) / 11;
      const r = roll(s.hole, from, club, a + wobble, p);
      const d = r.inCup ? -1 : r.penalty ? penaltyScore : pathDist(s.hole, r.end);
      if (d < best) {
        best = d;
        pick = { angle: a, power: p };
      }
    }
  }
  const e = AIM_ERR[level];
  return {
    club,
    angle: pick.angle + (rnd() * 2 - 1) * e.a,
    power: Math.max(0.05, Math.min(1, pick.power * (1 + (rnd() * 2 - 1) * e.p))),
  };
}
