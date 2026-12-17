// 파티 한마당: 연타·타이밍 짧은 판을 번갈아 하고, 먼저 WIN판을 이기면 승리.
import type { Side } from '../../app/types';
import { shuffle, type Rng } from '../../core/random';

export type Kind = 'mash' | 'stop' | 'react' | 'rhythm';
export const KINDS: Kind[] = ['mash', 'stop', 'react', 'rhythm'];
export const WIN = 3;

export interface Match {
  wins: [number, number];
  round: number;
  order: Kind[];
  over: boolean;
  winner: Side | null;
}

/** 네 판을 섞은 순서를 두 번 이어 붙여, 같은 판이 연달아 나오지 않게 한다 */
export function initMatch(rng: Rng): Match {
  const a = shuffle(rng, KINDS);
  let b = shuffle(rng, KINDS);
  while (b[0] === a[a.length - 1]) b = shuffle(rng, KINDS);
  let c = shuffle(rng, KINDS);
  while (c[0] === b[b.length - 1]) c = shuffle(rng, KINDS);
  return { wins: [0, 0], round: 0, order: [...a, ...b, ...c], over: false, winner: null };
}

export const kindOf = (m: Match): Kind => m.order[m.round % m.order.length];

/** 한 판 결과를 더한다. 비기면 점수 없이 다음 판 */
export function addResult(m: Match, r: Side | null): Match {
  if (m.over) return m;
  const wins: [number, number] = [...m.wins];
  if (r !== null) wins[r]++;
  const done = wins[0] >= WIN || wins[1] >= WIN;
  return { ...m, wins, round: m.round + 1, over: done, winner: done ? (wins[0] > wins[1] ? 0 : 1) : null };
}

// ── 연타 달리기
export const MASH_GOAL = 30;

// ── 딱 멈추기: 바늘은 0→1→0을 period초에 한 번 오간다
export function needle(t: number, period: number): number {
  const p = (((t / period) % 1) + 1) % 1;
  return p < 0.5 ? p * 2 : 2 - p * 2;
}

/** 가운데(0.5)에 가까울수록 100점 */
export function stopScore(pos: number): number {
  return Math.max(0, Math.round(100 - Math.abs(pos - 0.5) * 200));
}

export function better(a: number, b: number): Side | null {
  return a === b ? null : a > b ? 0 : 1;
}

// ── 먼저 누르기: 가짜 음식이 몇 번 나온 뒤 추로스(진짜 신호)
export interface ReactPlan {
  decoys: { at: number; i: number }[];
  signal: number;
}

export function reactPlan(rng: Rng, foods: number): ReactPlan {
  const signal = 2.2 + rng() * 2.8;
  const decoys: ReactPlan['decoys'] = [];
  const n = Math.floor(rng() * 3);
  for (let k = 0; k < n; k++) {
    const at = 1 + k * 1.1 + rng() * 0.3;
    if (at < signal - 0.9) decoys.push({ at, i: Math.floor(rng() * foods) });
  }
  return { decoys, signal };
}

/** 누른 시각으로 판정: 신호 전에 누르면 반칙으로 진다 */
export function reactWinner(side: Side, at: number, plan: ReactPlan): Side {
  return at < plan.signal ? ((1 - side) as Side) : side;
}

// ── 박자 맞추기
export const HIT_WINDOW = 0.16;

export function makeChart(rng: Rng, n = 16, start = 2): number[] {
  const gaps = [0.45, 0.6, 0.75, 0.9];
  const out: number[] = [];
  let t = start;
  for (let k = 0; k < n; k++) {
    out.push(Math.round(t * 1000) / 1000);
    t += gaps[Math.floor(rng() * gaps.length)];
  }
  return out;
}

/** 누른 시각에 가장 가까운, 아직 안 맞힌 음표. 창 밖이면 -1 */
export function judgeTap(chart: number[], hit: readonly number[], t: number): number {
  let best = -1;
  let gap = HIT_WINDOW;
  chart.forEach((n, i) => {
    const d = Math.abs(n - t);
    if (d <= gap && !hit.includes(i)) {
      best = i;
      gap = d;
    }
  });
  return best;
}
