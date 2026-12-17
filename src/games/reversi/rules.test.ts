import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { choose } from './ai';
import { apply, count, init, legal, winner } from './rules';

describe('쿠키 뒤집기', () => {
  it('처음 둘 곳은 4곳', () => {
    expect(legal(init()).sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
  });

  it('두면 사이 말이 뒤집힌다', () => {
    const s = apply(init(), 19);
    expect(s.board[19]).toBe(0);
    expect(s.board[27]).toBe(0);
    expect(count(s)).toEqual([4, 1]);
    expect(s.turn).toBe(1);
  });

  it('못 두는 곳은 무시', () => {
    const s0 = init();
    expect(apply(s0, 0)).toBe(s0);
  });

  it('CPU끼리 두면 끝나고 승자가 나온다', () => {
    const rng = makeRng(7);
    let s = init();
    for (let k = 0; k < 100 && !s.over; k++) s = apply(s, choose(s, rng));
    expect(s.over).toBe(true);
    expect(winner(s)).not.toBeUndefined();
    const [a, b] = count(s);
    expect(a + b).toBeLessThanOrEqual(64);
  });
});
