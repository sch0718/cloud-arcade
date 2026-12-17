// 과일 스도쿠. 답이 하나뿐인 문제를 만든다.
import { makeRng, shuffle, type Rng } from '../../core/random';

export type Level = 'easy' | 'normal' | 'hard';
export const GIVENS: Record<Level, number> = { easy: 40, normal: 32, hard: 27 };

export function canPlace(g: number[], i: number, v: number): boolean {
  const r = Math.floor(i / 9);
  const c = i % 9;
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let k = 0; k < 9; k++) {
    if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false;
    if (g[(br + Math.floor(k / 3)) * 9 + bc + (k % 3)] === v) return false;
  }
  return true;
}

function fill(g: number[], rng: Rng): boolean {
  const i = g.indexOf(0);
  if (i < 0) return true;
  for (const v of shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (canPlace(g, i, v)) {
      g[i] = v;
      if (fill(g, rng)) return true;
      g[i] = 0;
    }
  }
  return false;
}

/** 답의 개수(limit에서 멈춤) */
export function countSolutions(g: number[], limit = 2): number {
  // 후보가 가장 적은 칸부터
  let best = -1;
  let bestCands: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const cands: number[] = [];
    for (let v = 1; v <= 9; v++) if (canPlace(g, i, v)) cands.push(v);
    if (cands.length === 0) return 0;
    if (best < 0 || cands.length < bestCands.length) {
      best = i;
      bestCands = cands;
      if (cands.length === 1) break;
    }
  }
  if (best < 0) return 1;
  let n = 0;
  for (const v of bestCands) {
    g[best] = v;
    n += countSolutions(g, limit - n);
    g[best] = 0;
    if (n >= limit) break;
  }
  return n;
}

export interface Puzzle {
  given: number[];
  solution: number[];
}

export function generate(level: Level, seed: number): Puzzle {
  const rng = makeRng(seed);
  const solution = Array(81).fill(0);
  fill(solution, rng);
  const given = solution.slice();
  let left = 81;
  for (const i of shuffle(rng, [...Array(81).keys()])) {
    if (left <= GIVENS[level]) break;
    const keep = given[i];
    given[i] = 0;
    if (countSolutions(given.slice()) !== 1) given[i] = keep;
    else left--;
  }
  return { given, solution };
}

export interface State {
  level: Level;
  given: number[];
  solution: number[];
  cells: number[];
  /** 칸마다 넣은 사람(0·1), 없으면 -1 */
  by: number[];
  mistakes: number;
  seconds: number;
}

export function init(level: Level, seed: number): State {
  const p = generate(level, seed);
  return {
    level,
    ...p,
    cells: p.given.slice(),
    by: Array(81).fill(-1),
    mistakes: 0,
    seconds: 0,
  };
}

export function put(s: State, i: number, v: number, who: 0 | 1): State {
  if (s.given[i]) return s;
  const cells = s.cells.slice();
  const by = s.by.slice();
  cells[i] = v;
  by[i] = v ? who : -1;
  const wrong = v !== 0 && v !== s.solution[i];
  return { ...s, cells, by, mistakes: s.mistakes + (wrong ? 1 : 0) };
}

export function solved(s: State): boolean {
  return s.cells.every((v, i) => v === s.solution[i]);
}
