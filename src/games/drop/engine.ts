// 떨어지는 조각 대결 세 가지(쿠키 블록 쌓기·과일 셋 맞추기·마카롱 퐁퐁)가 함께 쓰는 순수 규칙.
// 칸 값: 0 빈칸, 1~7 색, STONE 상대가 보낸 돌.

export const STONE = 9;

export interface Piece {
  x: number;
  y: number;
  /** 조각 기준점에서의 상대 위치와 색 */
  cells: { dx: number; dy: number; c: number }[];
  /** 블록 회전 상자 크기(블록만) */
  box?: number;
}

export interface Board {
  W: number;
  H: number;
  grid: number[];
  piece: Piece | null;
  next: Piece;
  seed: number;
  /** 받을 돌 줄 수(조각이 굳을 때 올라온다) */
  pending: number;
  dead: boolean;
  /** 지금까지 지운 칸·줄, 최근 연쇄 */
  cleared: number;
  lastChain: number;
  /** 바로 직전에 지워진 칸(반짝임 표시) */
  flash: number[];
}

export interface Mode {
  W: number;
  H: number;
  /** 새 조각(seed를 한 번 이상 굴린다) */
  make(seed: number): { piece: Piece; seed: number };
  rotate(p: Piece): Piece;
  /** 굳은 뒤 칸이 아래로 떨어지는가(블록은 아니고, 과일·마카롱은 떨어짐) */
  settle: boolean;
  /** 지울 칸 찾기. 없으면 빈 배열 */
  find(grid: number[], W: number, H: number): number[];
  /** 지운 칸 수와 연쇄로 보낼 돌 줄 수 */
  attack(cleared: number, chain: number): number;
  /** 블록처럼 한 줄 지우기 방식인가 */
  lines?: boolean;
  /** 돌 줄에 구멍 하나를 낼까(블록) */
  hole?: boolean;
}

export function rand(seed: number): [number, number] {
  const s = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [s / 4294967296, s];
}

export function newBoard(mode: Mode, seed: number): Board {
  const a = mode.make(seed);
  const b = mode.make(a.seed);
  const board: Board = {
    W: mode.W,
    H: mode.H,
    grid: Array(mode.W * mode.H).fill(0),
    piece: null,
    next: b.piece,
    seed: b.seed,
    pending: 0,
    dead: false,
    cleared: 0,
    lastChain: 0,
    flash: [],
  };
  return place(board, a.piece);
}

function place(b: Board, p: Piece): Board {
  const piece = { ...p, x: p.x, y: p.y };
  return fits(b, piece) ? { ...b, piece } : { ...b, piece: null, dead: true };
}

export function fits(b: Board, p: Piece): boolean {
  return p.cells.every(({ dx, dy }) => {
    const x = p.x + dx;
    const y = p.y + dy;
    if (x < 0 || x >= b.W || y >= b.H) return false;
    if (y < 0) return true;
    return b.grid[y * b.W + x] === 0;
  });
}

export function move(b: Board, dx: number): Board {
  if (!b.piece || b.dead) return b;
  const p = { ...b.piece, x: b.piece.x + dx };
  return fits(b, p) ? { ...b, piece: p } : b;
}

export function rotate(mode: Mode, b: Board): Board {
  if (!b.piece || b.dead) return b;
  const r = mode.rotate(b.piece);
  // 벽에 붙어 있으면 옆으로 살짝 밀어 본다
  for (const k of [0, -1, 1, -2, 2]) {
    const p = { ...r, x: r.x + k };
    if (fits(b, p)) return { ...b, piece: p };
  }
  return b;
}

/** 바닥까지 내렸을 때의 조각(그림자 표시용) */
export function dropped(b: Board): Piece | null {
  if (!b.piece) return null;
  let p = b.piece;
  while (fits(b, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p;
}

export interface StepResult {
  board: Board;
  /** 이번에 상대에게 보낼 돌 줄 수 */
  sent: number;
  locked: boolean;
}

/** 한 칸 내리기. 더 못 내려가면 굳히고 지우고 다음 조각 */
export function step(mode: Mode, b: Board): StepResult {
  if (!b.piece || b.dead) return { board: b, sent: 0, locked: false };
  const down = { ...b.piece, y: b.piece.y + 1 };
  if (fits(b, down)) return { board: { ...b, piece: down, flash: [] }, sent: 0, locked: false };
  return lock(mode, b);
}

export function hardDrop(mode: Mode, b: Board): StepResult {
  const p = dropped(b);
  if (!p) return { board: b, sent: 0, locked: false };
  return lock(mode, { ...b, piece: p });
}

function gravity(grid: number[], W: number, H: number): number[] {
  const g = grid.slice();
  for (let x = 0; x < W; x++) {
    let w = H - 1;
    for (let y = H - 1; y >= 0; y--) {
      const v = g[y * W + x];
      if (v) {
        g[y * W + x] = 0;
        g[w * W + x] = v;
        w--;
      }
    }
  }
  return g;
}

/** 굳힌 판에서 지울 것을 모두 지운다(연쇄 포함) */
export function resolve(mode: Mode, grid0: number[], W: number, H: number) {
  let grid = mode.settle ? gravity(grid0, W, H) : grid0.slice();
  let cleared = 0;
  let chain = 0;
  let flash: number[] = [];
  if (mode.lines) {
    const keep: number[][] = [];
    for (let y = 0; y < H; y++) {
      const row = grid.slice(y * W, y * W + W);
      if (row.every((v) => v)) {
        cleared++;
        for (let x = 0; x < W; x++) flash.push(y * W + x);
      } else keep.push(row);
    }
    if (cleared) {
      const empty = Array((H - keep.length) * W).fill(0);
      grid = [...empty, ...keep.flat()];
      chain = 1;
    }
    return { grid, cleared, chain, flash };
  }
  for (;;) {
    const hit = mode.find(grid, W, H);
    if (!hit.length) break;
    chain++;
    const gone = new Set(hit);
    // 지워지는 칸 옆의 돌도 함께 부서진다
    for (const i of hit) {
      const x = i % W;
      for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) {
        if (j >= 0 && j < W * H && grid[j] === STONE) gone.add(j);
      }
    }
    for (const i of gone) grid[i] = 0;
    cleared += gone.size;
    flash = [...flash, ...gone];
    grid = gravity(grid, W, H);
  }
  return { grid, cleared, chain, flash };
}

function lock(mode: Mode, b: Board): StepResult {
  const p = b.piece!;
  const grid = b.grid.slice();
  let over = false;
  for (const { dx, dy, c } of p.cells) {
    const x = p.x + dx;
    const y = p.y + dy;
    if (y < 0) over = true;
    else grid[y * b.W + x] = c;
  }
  if (over) return { board: { ...b, grid, piece: null, dead: true }, sent: 0, locked: true };
  const r = resolve(mode, grid, b.W, b.H);
  let sent = mode.attack(r.cleared, r.chain);
  let pending = b.pending;
  // 보낼 돌로 받을 돌을 먼저 막는다
  const cancel = Math.min(sent, pending);
  sent -= cancel;
  pending -= cancel;
  let g = r.grid;
  let seed = b.seed;
  if (pending > 0) {
    const n = Math.min(pending, b.H);
    let hole = -1;
    if (mode.hole) {
      const [v, s2] = rand(seed);
      seed = s2;
      hole = Math.floor(v * b.W);
    }
    const top = g.slice(0, n * b.W);
    if (top.some((v) => v)) over = true;
    const rows: number[] = [];
    for (let k = 0; k < n; k++) for (let x = 0; x < b.W; x++) rows.push(x === hole ? 0 : STONE);
    g = [...g.slice(n * b.W), ...rows];
    pending = 0;
  }
  const nx = mode.make(seed);
  const board: Board = {
    ...b,
    grid: g,
    piece: null,
    next: nx.piece,
    seed: nx.seed,
    pending,
    dead: over,
    cleared: b.cleared + r.cleared,
    lastChain: r.chain,
    flash: r.flash,
  };
  return { board: over ? board : place(board, b.next), sent, locked: true };
}

export function receive(b: Board, n: number): Board {
  return n > 0 ? { ...b, pending: b.pending + n } : b;
}

/** 그릴 칸: 굳은 칸 + 지금 조각 */
export function view(b: Board): number[] {
  const g = b.grid.slice();
  if (b.piece)
    for (const { dx, dy, c } of b.piece.cells) {
      const y = b.piece.y + dy;
      if (y >= 0) g[y * b.W + b.piece.x + dx] = c;
    }
  return g;
}
