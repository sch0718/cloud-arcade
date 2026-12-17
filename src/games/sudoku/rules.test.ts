import { describe, expect, it } from 'vitest';
import { canPlace, countSolutions, generate, init, put, solved } from './rules';

describe('과일 스도쿠', () => {
  it('만든 문제는 답이 하나뿐이고 정답과 맞다', () => {
    for (const level of ['easy', 'hard'] as const) {
      const p = generate(level, 42);
      expect(countSolutions(p.given.slice())).toBe(1);
      p.given.forEach((v, i) => v && expect(v).toBe(p.solution[i]));
      // 정답 판 자체가 규칙을 지킨다
      p.solution.forEach((v, i) => {
        const g = p.solution.slice();
        g[i] = 0;
        expect(canPlace(g, i, v)).toBe(true);
      });
    }
  });

  it('빈칸을 정답으로 채우면 완성', () => {
    let s = init('easy', 3);
    expect(solved(s)).toBe(false);
    s.cells.forEach((v, i) => {
      if (!v) s = put(s, i, s.solution[i], (i % 2) as 0 | 1);
    });
    expect(solved(s)).toBe(true);
    expect(s.mistakes).toBe(0);
  });

  it('틀리게 넣으면 실수가 늘고, 처음 주어진 칸은 못 바꾼다', () => {
    let s = init('normal', 5);
    const i = s.cells.indexOf(0);
    const wrong = (s.solution[i] % 9) + 1;
    s = put(s, i, wrong, 0);
    expect(s.mistakes).toBe(1);
    const g = s.given.findIndex((v) => v > 0);
    expect(put(s, g, 1, 0)).toBe(s);
  });
});
