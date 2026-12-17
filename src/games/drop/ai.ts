// CPU: 돌림 수와 가로 위치를 모두 해 보고, 굳힌 뒤 판 모양이 가장 좋은 곳을 고른다.
import { fits, hardDrop, STONE, type Board, type Mode } from './engine';

export interface Plan {
  rot: number;
  x: number;
}

function shape(g: number[], W: number, H: number) {
  const heights: number[] = [];
  let holes = 0;
  for (let x = 0; x < W; x++) {
    let h = 0;
    let seen = false;
    for (let y = 0; y < H; y++) {
      const v = g[y * W + x];
      if (v && !seen) {
        seen = true;
        h = H - y;
      } else if (!v && seen) holes++;
    }
    heights.push(h);
  }
  let bump = 0;
  for (let x = 1; x < W; x++) bump += Math.abs(heights[x] - heights[x - 1]);
  const agg = heights.reduce((a, b) => a + b, 0);
  return { agg, holes, bump, max: Math.max(...heights) };
}

function sameNeighbors(g: number[], W: number): number {
  let n = 0;
  g.forEach((v, i) => {
    if (!v || v === STONE) return;
    if (i % W < W - 1 && g[i + 1] === v) n++;
    if (g[i + W] === v) n++;
  });
  return n;
}

export type Level = 'easy' | 'normal' | 'hard';

/** 수준별 실수: 점수에 섞는 흔들림, 아무 데나 둘 확률 */
const SLOP: Record<Level, { noise: number; random: number }> = {
  easy: { noise: 14, random: 0.22 },
  normal: { noise: 4, random: 0.06 },
  hard: { noise: 0.01, random: 0 },
};

export function plan(mode: Mode, b: Board, level: Level = 'hard', rnd: () => number = Math.random): Plan {
  const slop = SLOP[level];
  const all: Plan[] = [];
  let best = -Infinity;
  let pick: Plan = { rot: 0, x: b.piece?.x ?? 0 };
  if (!b.piece) return pick;
  const rots = 4;
  let p = b.piece;
  for (let r = 0; r < rots; r++) {
    for (let x = -3; x < b.W + 3; x++) {
      const q = { ...p, x };
      if (!fits(b, q)) continue;
      all.push({ rot: r, x });
      const res = hardDrop(mode, { ...b, piece: q });
      const nb = res.board;
      let v: number;
      if (nb.dead) v = -1e9;
      else {
        const s = shape(nb.grid, b.W, b.H);
        if (mode.lines) {
          const lines = nb.cleared - b.cleared;
          v = lines * lines * 6 - s.agg * 0.5 - s.holes * 3.5 - s.bump * 0.35;
        } else {
          v = (nb.cleared - b.cleared) * 1.2 + nb.lastChain * 6 - s.max * 0.7 - s.agg * 0.06 + sameNeighbors(nb.grid, b.W) * 0.3;
        }
      }
      v += rnd() * slop.noise;
      if (v > best) {
        best = v;
        pick = { rot: r, x };
      }
    }
    p = mode.rotate(p);
  }
  if (all.length && rnd() < slop.random) return all[Math.floor(rnd() * all.length)];
  return pick;
}
