// 세 가지 떨어지는 조각 놀이의 다른 점만 모았다.
import { rand, STONE, type Mode, type Piece } from './engine';

// ── 쿠키 블록 쌓기: 네 칸 블록으로 가로줄을 채우면 지운다
const SHAPES: [number, number][][] = [
  [[0, 1], [1, 1], [2, 1], [3, 1]], // 막대
  [[1, 0], [2, 0], [1, 1], [2, 1]], // 네모
  [[1, 0], [0, 1], [1, 1], [2, 1]], // ㅗ
  [[1, 0], [2, 0], [0, 1], [1, 1]], // 번개
  [[0, 0], [1, 0], [1, 1], [2, 1]], // 반대 번개
  [[0, 0], [0, 1], [1, 1], [2, 1]], // ㄴ
  [[2, 0], [0, 1], [1, 1], [2, 1]], // 반대 ㄴ
];

export const blocks: Mode = {
  W: 10,
  H: 20,
  settle: false,
  lines: true,
  hole: true,
  make(seed) {
    const [v, s] = rand(seed);
    const k = Math.floor(v * SHAPES.length);
    const box = k === 0 ? 4 : k === 1 ? 4 : 3;
    const piece: Piece = { x: 3, y: k === 0 ? -1 : 0, box, cells: SHAPES[k].map(([dx, dy]) => ({ dx, dy, c: k + 1 })) };
    return { piece, seed: s };
  },
  rotate(p) {
    const n = p.box ?? 3;
    if (p.cells[0].c === 2) return p; // 네모는 그대로
    return { ...p, cells: p.cells.map(({ dx, dy, c }) => ({ dx: n - 1 - dy, dy: dx, c })) };
  },
  find: () => [],
  attack: (lines) => [0, 0, 1, 2, 4][lines] ?? 4,
};

// ── 과일 셋 맞추기: 세 칸 기둥, 돌리면 과일 순서가 바뀐다. 같은 과일 셋이 한 줄(대각선 포함)이면 지운다
export const triple: Mode = {
  W: 6,
  H: 13,
  settle: true,
  make(seed) {
    let s = seed;
    const cells = [0, 1, 2].map((dy) => {
      const [v, s2] = rand(s);
      s = s2;
      return { dx: 0, dy, c: 1 + Math.floor(v * 5) };
    });
    return { piece: { x: 2, y: 0, cells }, seed: s };
  },
  rotate(p) {
    const cs = p.cells.map((c) => c.c);
    const turned = [cs[2], cs[0], cs[1]];
    return { ...p, cells: p.cells.map((c, k) => ({ ...c, c: turned[k] })) };
  },
  find(g, W, H) {
    const hit = new Set<number>();
    const dirs = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = g[y * W + x];
        if (!v || v === STONE) continue;
        for (const [dx, dy] of dirs) {
          const run = [y * W + x];
          let cx = x + dx;
          let cy = y + dy;
          while (cx >= 0 && cx < W && cy >= 0 && cy < H && g[cy * W + cx] === v) {
            run.push(cy * W + cx);
            cx += dx;
            cy += dy;
          }
          if (run.length >= 3) run.forEach((i) => hit.add(i));
        }
      }
    return [...hit];
  },
  attack: (n, chain) => (chain >= 2 ? chain - 1 + Math.floor(n / 6) : Math.floor(n / 5)),
};

// ── 마카롱 퐁퐁: 두 개씩 떨어지고, 같은 색 넷 이상이 붙으면 터진다. 연쇄가 세다
const SAT: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const pop: Mode = {
  W: 6,
  H: 12,
  settle: true,
  make(seed) {
    const [a, s1] = rand(seed);
    const [b, s2] = rand(s1);
    const piece: Piece = {
      x: 2,
      y: 1,
      box: 0,
      cells: [
        { dx: 0, dy: 0, c: 1 + Math.floor(a * 4) },
        { dx: 0, dy: -1, c: 1 + Math.floor(b * 4) },
      ],
    };
    return { piece, seed: s2 };
  },
  rotate(p) {
    const k = ((p.box ?? 0) + 1) % 4;
    const [dx, dy] = SAT[k];
    return { ...p, box: k, cells: [p.cells[0], { dx, dy, c: p.cells[1].c }] };
  },
  find(g, W, H) {
    const seen = new Uint8Array(W * H);
    const out: number[] = [];
    for (let i = 0; i < W * H; i++) {
      const v = g[i];
      if (!v || v === STONE || seen[i]) continue;
      const group = [i];
      seen[i] = 1;
      for (let k = 0; k < group.length; k++) {
        const j = group[k];
        const x = j % W;
        for (const n of [j - W, j + W, x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1]) {
          if (n >= 0 && n < W * H && !seen[n] && g[n] === v) {
            seen[n] = 1;
            group.push(n);
          }
        }
      }
      if (group.length >= 4) out.push(...group);
    }
    return out;
  },
  attack: (n, chain) => (chain >= 2 ? (chain - 1) * 2 + Math.floor(n / 8) : Math.floor(n / 6)),
};

export const MODES = { blocks, triple, pop };
export type ModeId = keyof typeof MODES;
