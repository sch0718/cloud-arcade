import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { choose } from './ai';
import { canSwap, hasMatch, init, legal, MAX_LOCKS, receive, shuffle, swap, value, type Board, type Special } from './rules';

/** 맞는 것이 하나도 없는 바탕 무늬에 원하는 칸만 바꾼다 */
function board(set: Record<number, number | [number, Special]> = {}): Board {
  const cells = Array.from({ length: 64 }, (_, i) => {
    const base = 1 + (((i % 8) + Math.floor(i / 8) * 2) % 4);
    const v = set[i] ?? base;
    const [c, s] = Array.isArray(v) ? v : [v, '' as Special];
    return { id: i + 1, c, s, lock: false };
  });
  return { cells, seed: 7, nextId: 65, score: 0 };
}
const first = (b: Board, i: number, j: number) => swap(b, i, j)!.steps[0];

describe('간식 팡팡 규칙', () => {
  it('시작 판: 맞은 줄 없이 바꿀 곳이 있고 씨앗이 같으면 같다', () => {
    for (let s = 0; s < 200; s++) {
      const b = init(s);
      expect(hasMatch(b.cells)).toBe(false);
      expect(legal(b).length).toBeGreaterThan(0);
    }
    expect(init(5)).toEqual(init(5));
  });

  it('맞는 것이 없거나 떨어져 있거나 판 밖이면 못 바꾼다', () => {
    const b = board();
    expect(hasMatch(b.cells)).toBe(false);
    expect(swap(b, 0, 1)).toBeNull();
    expect(swap(b, 0, 2)).toBeNull();
    expect(swap(b, 7, 8)).toBeNull();
    expect(swap(b, 0, -1)).toBeNull();
    expect(swap(b, 63, 64)).toBeNull();
  });

  it('셋을 맞추면 터지고 30점', () => {
    const s = first(board({ 0: 5, 1: 5, 10: 5 }), 2, 10);
    expect(s.burst.sort()).toEqual([0, 1, 2]);
    expect(s.made).toEqual([]);
    expect(s.gained).toBe(30);
  });

  it('넷은 줄, 다섯은 무지개, ㄱ자는 폭탄이 바꾼 자리에 생긴다', () => {
    const four = first(board({ 56: 5, 57: 5, 59: 5, 50: 5 }), 50, 58);
    expect(four.made).toEqual([58]);
    expect(four.board.cells[58]).toMatchObject({ s: 'h', c: 5 });
    const five = first(board({ 56: 5, 57: 5, 59: 5, 60: 5, 50: 5 }), 50, 58);
    expect(five.board.cells[58]).toMatchObject({ s: 'rainbow', c: 0 });
    // 가로 56·57·58과 세로 42·50·58, 59에서 5를 가져온다
    const ell = first(board({ 56: 5, 57: 5, 42: 5, 50: 5, 59: 5 }), 59, 58);
    expect(ell.board.cells[58]).toMatchObject({ s: 'bomb', c: 5 });
  });

  it('줄 간식이 터지면 그 줄이 모두, 폭탄은 3×3이 터지고 서로 번진다', () => {
    const line = first(board({ 0: [5, 'h'], 1: 5, 10: 5 }), 2, 10);
    expect(new Set(line.burst)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    const chain = first(board({ 0: [5, 'h'], 1: 5, 10: 5, 7: [6, 'v'] }), 2, 10);
    expect(chain.burst).toContain(63);
    const bomb = first(board({ 0: 5, 1: [5, 'bomb'], 10: 5 }), 2, 10);
    expect(new Set(bomb.burst)).toEqual(new Set([0, 1, 2, 8, 9, 10]));
  });

  it('무지개는 바꾼 간식을 모두, 무지개 둘은 판 전체를 터뜨린다', () => {
    const b = board({ 0: [0, 'rainbow'], 1: 5, 40: 5, 63: 5 });
    expect(new Set(first(b, 0, 1).burst)).toEqual(new Set([0, 1, 40, 63]));
    expect(first(board({ 0: [0, 'rainbow'], 1: [0, 'rainbow'] }), 0, 1).burst).toHaveLength(64);
  });

  it('특수 간식 둘은 맞지 않아도 바꿀 수 있고 가로·세로가 터진다', () => {
    const s = first(board({ 27: [5, 'h'], 28: [6, 'h'] }), 27, 28);
    expect(s.burst).toEqual(expect.arrayContaining([24, 31, 4, 60]));
  });

  it('캐러멜: 붙은 간식은 못 옮기고, 옆이 터지면 녹고, 한도가 있다', () => {
    const b = board({ 0: 5, 1: 5, 10: 5 });
    b.cells[10].lock = true;
    expect(canSwap(b, 2, 10)).toBe(false);
    b.cells[10].lock = false;
    b.cells[3].lock = true;
    const id = b.cells[3].id;
    expect(first(b, 2, 10).board.cells.find((t) => t.id === id)!.lock).toBe(false);
    let r = init(3);
    for (let k = 0; k < 20; k++) r = receive(r, 4);
    expect(r.cells.filter((t) => t.lock).length).toBeLessThanOrEqual(MAX_LOCKS);
    expect(legal(r).length).toBeGreaterThan(0);
  });

  it('섞어도 간식 구성과 점수는 그대로고 캐러멜은 녹는다', () => {
    const b = { ...receive(init(9), 4), score: 120 };
    const s = shuffle(b);
    expect(s.cells.map((t) => t.id).sort()).toEqual(b.cells.map((t) => t.id).sort());
    expect(s.score).toBe(120);
    expect(s.cells.some((t) => t.lock)).toBe(false);
  });

  it('CPU끼리 오래 해도 판이 깨지지 않고, 같은 입력이면 같은 결과다', () => {
    for (let seed = 0; seed < 12; seed++) {
      const rng = makeRng(seed);
      let b = init(seed);
      for (let k = 0; k < 60; k++) {
        const m = choose(b, 'normal', rng)!;
        expect(m).not.toBeNull();
        const before = structuredClone(b);
        const r = swap(b, ...m)!;
        expect(b).toEqual(before);
        expect(swap(b, ...m)).toEqual(r);
        b = r.sent % 2 ? receive(r.board, r.sent) : r.board;
        expect(hasMatch(b.cells)).toBe(false);
        expect(legal(b).length).toBeGreaterThan(0);
        expect(new Set(b.cells.map((t) => t.id)).size).toBe(64);
        expect(r.sent).toBeLessThanOrEqual(4);
      }
    }
  });

  it('어려움 CPU는 가장 값진 수를 고른다', () => {
    const b = init(21);
    const best = Math.max(...legal(b).map((m) => value(b, ...m)));
    expect(value(b, ...choose(b, 'hard')!)).toBe(best);
  });
});
