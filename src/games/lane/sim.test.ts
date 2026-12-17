import { describe, expect, it } from 'vitest';
import { think } from './ai';
import { BASE_HP, create, step, summon, UNITS } from './sim';

describe('동물 군단 줄 싸움', () => {
  it('돈이 차고, 부르면 돈이 줄고 다시 부르기까지 기다린다', () => {
    const s = create();
    step(s, 1);
    expect(s.money[0]).toBeGreaterThan(120);
    expect(summon(s, 0, 0)).toBe(true);
    expect(summon(s, 0, 0)).toBe(false);
    expect(s.units).toHaveLength(1);
  });

  it('상대가 없으면 걸어가서 성을 친다', () => {
    const s = create();
    summon(s, 0, 0);
    for (let k = 0; k < 60 * 30; k++) step(s, 1 / 60);
    expect(s.base[1]).toBeLessThan(BASE_HP);
  });

  it('CPU끼리 싸우면 10분 안에 승부가 난다(여러 시드)', () => {
    const wins = [0, 0];
    for (let seed = 1; seed <= 6; seed++) {
      const s = create(seed);
      for (let k = 0; k < 60 * 600 && s.winner === null; k++) {
        if (k % 30 === 0) {
          think(s, 0);
          think(s, 1);
        }
        step(s, 1 / 60);
      }
      expect(s.winner).not.toBeNull();
      wins[s.winner!]++;
    }
    // 한쪽이 늘 이기지 않는다(같은 CPU라 대체로 반반)
    expect(Math.min(...wins)).toBeGreaterThan(0);
  });

  it('유닛 6종', () => {
    expect(UNITS).toHaveLength(6);
  });
});
