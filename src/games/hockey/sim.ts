// 에어하키: 한 기기를 가운데 두고 마주 앉아 손가락으로 채를 움직인다.
// 좌표는 가로 W×H, 0번은 왼쪽 골대를 지키고 오른쪽 골대에 넣는다.
import type { Side } from '../../app/types';
import type { Level } from '../field';

export const W = 1000;
export const H = 560;
export const PUCK = 24;
export const MAL = 44;
export const GOAL_W = 210;
export const GOAL_TO = 7;
const REST = 0.9;
const MAXV = 1700;
const DRAG = 0.25;
/** 손가락 채가 따라가는 빠르기 */
export const HAND_SPEED = 3000;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface State {
  puck: Body;
  mal: [Body, Body];
  score: [number, number];
  /** 골 뒤 멈춤 남은 시간 */
  wait: number;
  lastGoal: Side | null;
  over: boolean;
  winner: Side | null;
}
export type Target = { x: number; y: number } | null;

const home = (i: Side): Body => ({ x: i === 0 ? 110 : W - 110, y: H / 2, vx: 0, vy: 0 });

/** serve 쪽 앞에 퍽을 놓고 시작 */
export function init(serve: Side = 0): State {
  return { puck: { x: serve === 0 ? W * 0.3 : W * 0.7, y: H / 2, vx: 0, vy: 0 }, mal: [home(0), home(1)], score: [0, 0], wait: 1, lastGoal: null, over: false, winner: null };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** 채가 갈 수 있는 곳(제 편 반쪽) */
export function inHalf(i: Side, x: number, y: number) {
  const lo = i === 0 ? MAL : W / 2 + MAL;
  const hi = i === 0 ? W / 2 - MAL : W - MAL;
  return { x: clamp(x, lo, hi), y: clamp(y, MAL, H - MAL) };
}

/** 한 틀 진행(s를 직접 바꾼다). speed는 채마다 최고 빠르기 */
export function step(s: State, targets: [Target, Target], dt: number, speed: [number, number] = [HAND_SPEED, HAND_SPEED]) {
  if (s.over) return;
  const n = 4;
  const h = dt / n;
  for (let k = 0; k < n; k++) sub(s, targets, h, speed);
}

function sub(s: State, targets: [Target, Target], dt: number, speed: [number, number]) {
  for (const i of [0, 1] as Side[]) {
    const m = s.mal[i];
    const t = targets[i];
    const want = t ? inHalf(i, t.x, t.y) : { x: m.x, y: m.y };
    const dx = want.x - m.x;
    const dy = want.y - m.y;
    const d = Math.hypot(dx, dy);
    const go = Math.min(d, speed[i] * dt);
    const nx = d > 0 ? m.x + (dx / d) * go : m.x;
    const ny = d > 0 ? m.y + (dy / d) * go : m.y;
    m.vx = (nx - m.x) / dt;
    m.vy = (ny - m.y) / dt;
    m.x = nx;
    m.y = ny;
  }
  if (s.wait > 0) {
    s.wait = Math.max(0, s.wait - dt);
    return;
  }
  const p = s.puck;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const f = Math.exp(-DRAG * dt);
  p.vx *= f;
  p.vy *= f;
  // 위아래 벽
  if (p.y < PUCK) {
    p.y = PUCK;
    p.vy = Math.abs(p.vy) * REST;
  } else if (p.y > H - PUCK) {
    p.y = H - PUCK;
    p.vy = -Math.abs(p.vy) * REST;
  }
  const mouth = Math.abs(p.y - H / 2) < GOAL_W / 2 - PUCK * 0.3;
  if (p.x < PUCK && !mouth) {
    p.x = PUCK;
    p.vx = Math.abs(p.vx) * REST;
  } else if (p.x > W - PUCK && !mouth) {
    p.x = W - PUCK;
    p.vx = -Math.abs(p.vx) * REST;
  }
  if (p.x < -PUCK) return goal(s, 1);
  if (p.x > W + PUCK) return goal(s, 0);
  // 채와 부딪힘(채는 무겁다고 본다)
  for (const m of s.mal) {
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const d = Math.hypot(dx, dy);
    if (d >= PUCK + MAL || d === 0) continue;
    const nx = dx / d;
    const ny = dy / d;
    p.x = m.x + nx * (PUCK + MAL);
    p.y = m.y + ny * (PUCK + MAL);
    const rvx = p.vx - m.vx;
    const rvy = p.vy - m.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      p.vx -= (1 + REST) * vn * nx;
      p.vy -= (1 + REST) * vn * ny;
    }
    // 벽과 채 사이에 끼면 퍽은 벽 안에 두고 채를 밀어낸다(구석에 갇히지 않게)
    const cx = clamp(p.x, PUCK, W - PUCK);
    const cy = clamp(p.y, PUCK, H - PUCK);
    if (cx !== p.x || cy !== p.y) {
      if (!mouth || cy !== p.y) {
        p.x = mouth ? p.x : cx;
        p.y = cy;
        const ex = m.x - p.x;
        const ey = m.y - p.y;
        const ed = Math.hypot(ex, ey) || 1;
        if (ed < PUCK + MAL) {
          m.x = p.x + (ex / ed) * (PUCK + MAL);
          m.y = p.y + (ey / ed) * (PUCK + MAL);
        }
      }
    }
  }
  const v = Math.hypot(p.vx, p.vy);
  if (v > MAXV) {
    p.vx *= MAXV / v;
    p.vy *= MAXV / v;
  }
}

function goal(s: State, by: Side) {
  s.score[by]++;
  s.lastGoal = by;
  s.wait = 1.1;
  const lost = (1 - by) as Side;
  // 먹힌 쪽 앞에 퍽을 놓아 준다
  s.puck = { x: lost === 0 ? W * 0.3 : W * 0.7, y: H / 2, vx: 0, vy: 0 };
  if (s.score[by] >= GOAL_TO) {
    s.over = true;
    s.winner = by;
  }
}

export const CPU_SPEED: Record<Level, number> = { easy: 480, normal: 760, hard: 1100 };

/** CPU 채가 갈 곳: 퍽이 오면 막고, 제 편에서 느리면 치러 간다 */
export function cpuTarget(s: State, i: Side, level: Level): Target {
  const p = s.puck;
  const dir = i === 0 ? 1 : -1;
  const goalX = i === 0 ? 0 : W;
  // 가운데 줄에 걸친 퍽도 칠 수 있다
  const mine = i === 0 ? p.x < W / 2 + PUCK : p.x > W / 2 - PUCK;
  const coming = p.vx * dir < -60;
  const guardX = goalX + dir * (level === 'easy' ? 90 : 120);
  if (mine && !coming) {
    // 퍽 뒤로 돌아가 상대 골대 쪽으로 밀어낸다
    const ex = W - goalX;
    const ey = H / 2;
    const dx = ex - p.x;
    const dy = ey - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const m = s.mal[i];
    const behind = (m.x - p.x) * dir < -10;
    if (!behind) return { x: p.x - dir * (PUCK + MAL + 20), y: p.y + (m.y < p.y ? -40 : 40) };
    return { x: p.x + (dx / d) * 40, y: p.y + (dy / d) * 40 };
  }
  // 막기: 퍽이 골대 앞 선에 닿을 높이
  let y = H / 2;
  if (coming && Math.abs(p.vx) > 1) {
    const t = (guardX - p.x) / p.vx;
    y = p.y + p.vy * t;
    while (y < 0 || y > H) y = y < 0 ? -y : 2 * H - y;
  } else y = H / 2 + (p.y - H / 2) * 0.5;
  return { x: guardX, y: clamp(y, H / 2 - GOAL_W * 0.7, H / 2 + GOAL_W * 0.7) };
}
