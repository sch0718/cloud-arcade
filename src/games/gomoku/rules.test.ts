import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { choose } from './ai';
import { apply, init, isDoubleThree, legal, N, winner, type State } from './rules';

function playAll(moves: number[]): State {
  return moves.reduce((s, m) => apply(s, m), init());
}

describe('마카롱 오목', () => {
  it('가로 다섯이면 이긴다', () => {
    // 1P: 0..4, 2P: 둘째 줄
    const s = playAll([0, N, 1, N + 1, 2, N + 2, 3, N + 3, 4]);
    expect(winner(s)).toBe(0);
    expect(s.line.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
  });

  it('대각 다섯이면 이긴다', () => {
    const d = (k: number) => k * N + k;
    const s = playAll([d(0), 14, d(1), 13, d(2), 12, d(3), 11, d(4)]);
    expect(winner(s)).toBe(0);
  });

  it('넷은 아직 아니다', () => {
    const s = playAll([0, N, 1, N + 1, 2, N + 2, 3]);
    expect(winner(s)).toBeUndefined();
  });

  it('CPU는 상대의 열린 넷을 막는다', () => {
    // 1P가 가운데 줄에 넷(5~8), 2P 차례
    const row = 7 * N;
    let s = playAll([row + 5, 0, row + 6, 2, row + 7, 4, row + 8]);
    expect(s.turn).toBe(1);
    const m = choose(s, makeRng(1));
    expect([row + 4, row + 9]).toContain(m);
    s = apply(s, m);
    expect(s.over).toBe(false);
  });

  const p = (x: number, y: number) => y * N + x;

  it('33은 둘 수 없다', () => {
    // 1P: 가로 (5,7)(6,7), 세로 (7,5)(7,6) → (7,7)이 33. 2P는 멀리
    const s = playAll([p(5, 7), p(0, 0), p(6, 7), p(0, 2), p(7, 5), p(0, 4), p(7, 6), p(0, 6)]);
    expect(s.turn).toBe(0);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(true);
    expect(legal(s)).not.toContain(p(7, 7));
    expect(apply(s, p(7, 7))).toBe(s);
  });

  it('열린 삼 하나는 괜찮고, 막힌 삼은 세지 않는다', () => {
    const s = playAll([p(5, 7), p(0, 0), p(6, 7), p(0, 2)]);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(false);
    // 세로 줄 한쪽이 2P에 막히면 열린 삼이 아니다
    const t = playAll([p(5, 7), p(7, 4), p(6, 7), p(0, 2), p(7, 5), p(0, 4), p(7, 6), p(0, 6)]);
    expect(isDoubleThree(t.board, p(7, 7), 0)).toBe(false);
  });

  it('다섯이 되는 수는 33이어도 둘 수 있다', () => {
    // 가로 넷 (3..6,7) + 세로 열린 둘 → (7,7)은 다섯
    const s = playAll([p(3, 7), p(0, 0), p(4, 7), p(0, 2), p(5, 7), p(0, 4), p(6, 7), p(0, 6), p(7, 5), p(0, 8), p(7, 6), p(0, 10)]);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(false);
    expect(winner(apply(s, p(7, 7)))).toBe(0);
  });
});
