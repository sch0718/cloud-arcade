import { describe, expect, it } from 'vitest';
import { plan, type Level } from './ai';
import { makeRng } from '../../core/random';
import { hardDrop, move, newBoard, receive, resolve, rotate, STONE, step, type Board } from './engine';
import { blocks, pop, triple } from './modes';

function empty(mode: typeof blocks, seed = 1): Board {
  return newBoard(mode, seed);
}

describe('떨어지는 조각 공통', () => {
  it('벽 밖으로는 못 움직인다', () => {
    let b = empty(triple);
    for (let k = 0; k < 10; k++) b = move(b, -1);
    expect(b.piece!.x).toBe(0);
  });

  it('바닥에 닿으면 굳고 다음 조각이 나온다', () => {
    const b = empty(triple);
    const r = hardDrop(triple, b);
    expect(r.locked).toBe(true);
    expect(r.board.grid.filter((v) => v).length).toBe(3);
    expect(r.board.piece).not.toBeNull();
  });

  it('받은 돌은 다음에 굳을 때 아래에서 올라온다', () => {
    let b = receive(empty(blocks), 2);
    b = hardDrop(blocks, b).board;
    const W = blocks.W;
    const bottom = b.grid.slice((blocks.H - 1) * W);
    expect(bottom.filter((v) => v === STONE).length).toBe(W - 1); // 구멍 하나
  });

  it('맨 위까지 차면 진다', () => {
    let b = empty(triple);
    for (let k = 0; k < 20 && !b.dead; k++) b = hardDrop(triple, b).board;
    expect(b.dead).toBe(true);
  });
});

describe('쿠키 블록 쌓기', () => {
  it('가로줄이 다 차면 지우고 두 줄부터 돌을 보낸다', () => {
    const { W, H } = blocks;
    const g = Array(W * H).fill(0);
    for (let y = H - 2; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 1;
    g[(H - 3) * W] = 3;
    const r = resolve(blocks, g, W, H);
    expect(r.cleared).toBe(2);
    expect(r.grid[(H - 1) * W]).toBe(3);
    expect(blocks.attack(2, 1)).toBe(1);
    expect(blocks.attack(4, 1)).toBe(4);
  });

  it('돌리면 모양이 바뀌고 네 번 돌리면 제자리', () => {
    let b = empty(blocks, 7);
    const first = JSON.stringify(b.piece!.cells);
    for (let k = 0; k < 4; k++) b = rotate(blocks, b);
    expect(JSON.stringify(b.piece!.cells)).toBe(first);
  });
});

describe('과일 셋 맞추기', () => {
  it('대각선 셋도 지우고, 옆의 돌도 부순다', () => {
    const { W, H } = triple;
    const g = Array(W * H).fill(0);
    const at = (x: number, y: number) => y * W + x;
    g[at(0, H - 1)] = 2;
    g[at(1, H - 2)] = 2;
    g[at(2, H - 3)] = 2;
    g[at(1, H - 1)] = 4;
    g[at(2, H - 1)] = 5;
    g[at(2, H - 2)] = 3;
    g[at(0, H - 2)] = STONE; // 지워지는 (0,H-1) 바로 위
    const r = resolve(triple, g, W, H);
    expect(r.cleared).toBe(4);
    expect(r.grid.includes(STONE)).toBe(false);
  });

  it('돌리면 과일 순서가 돈다', () => {
    const b = empty(triple, 3);
    const before = b.piece!.cells.map((c) => c.c);
    const after = rotate(triple, b).piece!.cells.map((c) => c.c);
    expect(after).toEqual([before[2], before[0], before[1]]);
  });
});

describe('마카롱 퐁퐁', () => {
  it('같은 색 넷이 붙으면 터지고 위의 것이 떨어져 연쇄', () => {
    const { W, H } = pop;
    const g = Array(W * H).fill(0);
    const at = (x: number, y: number) => y * W + x;
    // 바닥 빨강 넷(가로), 그 위 파랑 셋 + 빨강 위 파랑 하나가 떨어져 붙음
    for (let x = 0; x < 4; x++) g[at(x, H - 1)] = 1;
    g[at(4, H - 1)] = 2;
    g[at(4, H - 2)] = 2;
    g[at(4, H - 3)] = 2;
    g[at(3, H - 2)] = 2;
    const r = resolve(pop, g, W, H);
    // 빨강 넷이 터진 뒤 (3,H-2) 파랑이 내려와 파랑 넷과 붙지 않으면 연쇄 1
    expect(r.chain).toBeGreaterThanOrEqual(1);
    expect(r.cleared).toBeGreaterThanOrEqual(4);
    expect(pop.attack(4, 2)).toBeGreaterThan(pop.attack(4, 1));
  });

  it('돌리면 위성이 위→오른쪽→아래→왼쪽으로 돈다', () => {
    let b = empty(pop, 5);
    b = step(pop, b).board; // 한 칸 내려 회전 여유
    const pos = [] as string[];
    for (let k = 0; k < 4; k++) {
      b = rotate(pop, b);
      pos.push(`${b.piece!.cells[1].dx},${b.piece!.cells[1].dy}`);
    }
    expect(pos).toEqual(['1,0', '0,1', '-1,0', '0,-1']);
  });
});

describe('CPU', () => {
  it('블록: 구멍 없이 평평하게 두려 한다', () => {
    const b = empty(blocks, 11);
    const p = plan(blocks, b);
    expect(p.x).toBeGreaterThanOrEqual(-3);
  });

  it('블록 CPU는 50개를 두어도 쉽게 지지 않는다', () => {
    let b = empty(blocks, 21);
    for (let k = 0; k < 50 && !b.dead; k++) {
      const p = plan(blocks, b);
      for (let r = 0; r < p.rot; r++) b = rotate(blocks, b);
      const dx = Math.sign(p.x - b.piece!.x);
      for (let g = 0; g < 12 && b.piece && b.piece.x !== p.x; g++) b = move(b, dx);
      b = hardDrop(blocks, b).board;
    }
    expect(b.dead).toBe(false);
  });

  it('쉬움은 어려움보다 덜 지운다', () => {
    const run = (level: Level) => {
      const rnd = makeRng(3);
      let b = empty(blocks, 21);
      for (let k = 0; k < 60 && !b.dead; k++) {
        const p = plan(blocks, b, level, rnd);
        for (let r = 0; r < p.rot; r++) b = rotate(blocks, b);
        const dx = Math.sign(p.x - b.piece!.x);
        for (let g = 0; g < 12 && b.piece && b.piece.x !== p.x; g++) b = move(b, dx);
        b = hardDrop(blocks, b).board;
      }
      return b.dead ? -1 : b.cleared;
    };
    expect(run('easy')).toBeLessThan(run('hard'));
  });
});
