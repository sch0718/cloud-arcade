// 간식 팡팡: 이웃한 두 간식을 바꿔 같은 간식 셋 이상을 맞춘다. 화면과 무관한 순수 함수.
// 무작위 값은 판이 들고 있는 seed에서만 나온다.
import { rand } from '../drop/engine';

export const W = 8;
export const H = 8;
export const COLORS = 6;
/** 한 판 시간(초) */
export const SECONDS = 90;
/** 판 하나에 붙을 수 있는 캐러멜 수 */
export const MAX_LOCKS = 14;

/** h 가로줄, v 세로줄, bomb 3×3, rainbow 같은 간식 모두 */
export type Special = '' | 'h' | 'v' | 'bomb' | 'rainbow';

export interface Tile {
  id: number;
  /** 간식 종류 1~6. 무지개는 0 */
  c: number;
  s: Special;
  /** 캐러멜이 붙어 손으로 못 옮김 */
  lock: boolean;
}

export interface Board {
  cells: Tile[];
  seed: number;
  nextId: number;
  score: number;
}

export interface Step {
  /** 이번에 터진 칸 */
  burst: number[];
  /** 특수 간식이 새로 생긴 칸 */
  made: number[];
  gained: number;
  chain: number;
  /** 터지고 떨어져 채워진 뒤 */
  board: Board;
}

export interface SwapResult {
  /** 두 간식을 바꾼 직후 */
  swapped: Board;
  steps: Step[];
  /** 바꿀 곳이 없어 섞었으면 섞은 뒤 */
  shuffled: Board | null;
  board: Board;
  /** 상대에게 보내는 캐러멜 수 */
  sent: number;
}

const X = (i: number) => i % W;
const Y = (i: number) => Math.floor(i / W);
const N = W * H;

export function adjacent(a: number, b: number): boolean {
  return Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b)) === 1;
}

interface Run {
  cells: number[];
  dir: 'h' | 'v';
}

function runs(cells: Tile[]): Run[] {
  const out: Run[] = [];
  const scan = (start: number, step: number, len: number, dir: 'h' | 'v') => {
    let from = 0;
    for (let k = 1; k <= len; k++) {
      const c = cells[start + from * step].c;
      if (k < len && cells[start + k * step].c === c) continue;
      if (c && k - from >= 3) out.push({ dir, cells: Array.from({ length: k - from }, (_, j) => start + (from + j) * step) });
      from = k;
    }
  };
  for (let y = 0; y < H; y++) scan(y * W, 1, W, 'h');
  for (let x = 0; x < W; x++) scan(x, W, H, 'v');
  return out;
}

export function hasMatch(cells: Tile[]): boolean {
  return runs(cells).length > 0;
}

interface Group {
  cells: Set<number>;
  special: Special;
  at: number;
}

/** 겹치는 줄을 한 덩어리로 묶고, 생길 특수 간식과 자리를 정한다 */
function groups(cells: Tile[], touched: number[]): Group[] {
  const merged: Run[][] = [];
  for (const r of runs(cells)) {
    const hit = merged.filter((g) => g.some((o) => o.cells.some((i) => r.cells.includes(i))));
    const joined = [r, ...hit.flat()];
    for (const h of hit) merged.splice(merged.indexOf(h), 1);
    merged.push(joined);
  }
  return merged.map((rs) => {
    const set = new Set(rs.flatMap((r) => r.cells));
    const long = rs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
    const cross = [...set].find((i) => rs.filter((r) => r.cells.includes(i)).length > 1);
    let special: Special = '';
    if (long.cells.length >= 5) special = 'rainbow';
    else if (cross !== undefined) special = 'bomb';
    else if (long.cells.length === 4) special = long.dir;
    const at = touched.find((i) => set.has(i)) ?? cross ?? long.cells[Math.floor(long.cells.length / 2)];
    return { cells: set, special, at };
  });
}

function sameColor(cells: Tile[], c: number): number[] {
  return cells.flatMap((t, i) => (t.c === c ? [i] : []));
}
function commonColor(cells: Tile[]): number {
  const n = Array(COLORS + 1).fill(0);
  for (const t of cells) if (t.c) n[t.c]++;
  return n.indexOf(Math.max(...n));
}
const rowOf = (i: number) => Array.from({ length: W }, (_, x) => Y(i) * W + x);
const colOf = (i: number) => Array.from({ length: H }, (_, y) => y * W + X(i));

/** 터지는 칸에 든 특수 간식을 차례로 터뜨려 번지게 한다. 새로 생기는 자리(keep)는 남긴다 */
function spread(cells: Tile[], start: Iterable<number>, keep: Set<number>, spent: Set<number>): Set<number> {
  const out = new Set(start);
  for (const i of out) {
    if (spent.has(i)) continue;
    const s = cells[i].s;
    let more: number[] = [];
    if (s === 'h') more = rowOf(i);
    else if (s === 'v') more = colOf(i);
    else if (s === 'bomb') {
      for (let y = Y(i) - 1; y <= Y(i) + 1; y++)
        for (let x = X(i) - 1; x <= X(i) + 1; x++) if (x >= 0 && x < W && y >= 0 && y < H) more.push(y * W + x);
    } else if (s === 'rainbow') more = sameColor(cells, commonColor(cells));
    // Set은 도는 중에 넣은 값도 이어서 돈다
    for (const j of more) if (!keep.has(j)) out.add(j);
  }
  return out;
}

function clear(b: Board, burst: Set<number>, made: Map<number, Special>, chain: number): Step {
  const all = new Set([...burst, ...made.keys()]);
  let { seed, nextId } = b;
  const cells = b.cells.map((t, i): Tile | null => {
    const special = made.get(i);
    if (special) return { id: t.id, c: special === 'rainbow' ? 0 : t.c, s: special, lock: false };
    if (burst.has(i)) return null;
    // 바로 옆이 터지면 캐러멜이 녹는다
    return t.lock && [...all].some((j) => adjacent(i, j)) ? { ...t, lock: false } : t;
  });
  const next: Tile[] = Array(N);
  for (let x = 0; x < W; x++) {
    let y = H - 1;
    for (let from = H - 1; from >= 0; from--) {
      const t = cells[from * W + x];
      if (t) next[y-- * W + x] = t;
    }
    for (; y >= 0; y--) {
      const [v, s] = rand(seed);
      seed = s;
      next[y * W + x] = { id: nextId++, c: 1 + Math.floor(v * COLORS), s: '', lock: false };
    }
  }
  const gained = all.size * 10 * Math.min(chain, 4);
  return {
    burst: [...burst],
    made: [...made.keys()],
    gained,
    chain,
    board: { cells: next, seed, nextId, score: b.score + gained },
  };
}

function exchange(b: Board, i: number, j: number): Board {
  const cells = b.cells.slice();
  [cells[i], cells[j]] = [cells[j], cells[i]];
  return { ...b, cells };
}

/** 이 두 칸을 바꿀 수 있나(맞는 것이 없으면 못 바꾼다) */
export function canSwap(b: Board, i: number, j: number): boolean {
  if (!(i >= 0 && i < N && j >= 0 && j < N) || !adjacent(i, j)) return false;
  const [p, q] = [b.cells[i], b.cells[j]];
  if (p.lock || q.lock) return false;
  if (p.s === 'rainbow' || q.s === 'rainbow' || (p.s && q.s)) return true;
  return p.c !== q.c && hasMatch(exchange(b, i, j).cells);
}

export function legal(b: Board): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    if (X(i) < W - 1 && canSwap(b, i, i + 1)) out.push([i, i + 1]);
    if (i + W < N && canSwap(b, i, i + W)) out.push([i, i + W]);
  }
  return out;
}

/** 바꾼 직후 첫 번째로 터지는 것. swapped는 이미 바꾼 판 */
function firstStep(swapped: Board, i: number, j: number): Step {
  const cells = swapped.cells;
  const [p, q] = [cells[i], cells[j]];
  if (p.s === 'rainbow' || q.s === 'rainbow') {
    const both = p.s === q.s;
    const other = p.s === 'rainbow' ? q : p;
    const start = both ? cells.map((_, k) => k) : [i, j, ...sameColor(cells, other.c)];
    // 바꾼 무지개는 상대 간식 색을 이미 골랐으니 다시 번지지 않는다
    const spent = new Set([i, j].filter((k) => cells[k].s === 'rainbow'));
    return clear(swapped, spread(cells, start, new Set(), spent), new Map(), 1);
  }
  if (p.s && q.s) return clear(swapped, spread(cells, [i, j, ...rowOf(j), ...colOf(j)], new Set(), new Set()), new Map(), 1);
  return matchStep(swapped, [j, i], 1)!;
}

function matchStep(b: Board, touched: number[], chain: number): Step | null {
  const gs = groups(b.cells, touched);
  if (!gs.length) return null;
  const made = new Map<number, Special>();
  for (const g of gs) if (g.special) made.set(g.at, g.special);
  const keep = new Set(made.keys());
  const start = new Set<number>();
  for (const g of gs) for (const i of g.cells) start.add(i);
  // 새 특수 간식 자리에 있던 예전 특수 간식도 터진다
  const burst = spread(b.cells, start, keep, new Set());
  for (const i of keep) burst.delete(i);
  return clear(b, burst, made, chain);
}

export function swap(b: Board, i: number, j: number): SwapResult | null {
  if (!canSwap(b, i, j)) return null;
  const swapped = exchange(b, i, j);
  const steps = [firstStep(swapped, i, j)];
  for (;;) {
    const s = matchStep(steps[steps.length - 1].board, [], steps.length + 1);
    if (!s) break;
    steps.push(s);
  }
  const end = steps[steps.length - 1].board;
  const shuffled = legal(end).length ? null : shuffle(end);
  const made = steps.reduce((n, s) => n + s.made.length, 0);
  return { swapped, steps, shuffled, board: shuffled ?? end, sent: Math.min(4, made + Math.max(0, steps.length - 2)) };
}

/** 이 수로 바로 얻는 값(다음에 떨어질 간식은 보지 않는다). CPU용 */
export function value(b: Board, i: number, j: number): number {
  if (!canSwap(b, i, j)) return -1;
  const s = firstStep(exchange(b, i, j), i, j);
  return s.gained + s.made.length * 60;
}

/** 캐러멜을 녹이고 간식 자리를 섞는다. 맞은 줄은 없고 바꿀 곳은 있게 */
export function shuffle(b: Board): Board {
  let seed = b.seed;
  const cells = b.cells.map((t) => ({ ...t, lock: false }));
  for (let tries = 0; tries < 200; tries++) {
    for (let k = N - 1; k > 0; k--) {
      const [v, s] = rand(seed);
      seed = s;
      const j = Math.floor(v * (k + 1));
      [cells[k], cells[j]] = [cells[j], cells[k]];
    }
    const next = { ...b, cells: cells.slice(), seed };
    if (!hasMatch(next.cells) && legal(next).length) return next;
  }
  // 섞어서는 안 되는 구성이면 새로 깐다
  return { ...deal(seed, b.nextId), score: b.score };
}

function deal(seed0: number, firstId: number): Board {
  let seed = seed0;
  for (;;) {
    const cells: Tile[] = [];
    for (let i = 0; i < N; i++) {
      const banned = new Set<number>();
      if (X(i) >= 2 && cells[i - 1].c === cells[i - 2].c) banned.add(cells[i - 1].c);
      if (Y(i) >= 2 && cells[i - W].c === cells[i - 2 * W].c) banned.add(cells[i - W].c);
      const pool = Array.from({ length: COLORS }, (_, k) => k + 1).filter((c) => !banned.has(c));
      const [v, s] = rand(seed);
      seed = s;
      cells.push({ id: firstId + i, c: pool[Math.floor(v * pool.length)], s: '', lock: false });
    }
    const b: Board = { cells, seed, nextId: firstId + N, score: 0 };
    if (legal(b).length) return b;
  }
}

export function init(seed: number): Board {
  return deal(seed, 1);
}

/** 상대가 보낸 캐러멜 n개를 붙인다. 바꿀 곳이 없어지면 섞는다 */
export function receive(b: Board, n: number): Board {
  let seed = b.seed;
  const cells = b.cells.slice();
  let room = Math.min(n, MAX_LOCKS - cells.filter((t) => t.lock).length);
  while (room-- > 0) {
    const free = cells.flatMap((t, i) => (t.lock || t.s ? [] : [i]));
    if (!free.length) break;
    const [v, s] = rand(seed);
    seed = s;
    const i = free[Math.floor(v * free.length)];
    cells[i] = { ...cells[i], lock: true };
  }
  const next = { ...b, cells, seed };
  return legal(next).length ? next : shuffle(next);
}
