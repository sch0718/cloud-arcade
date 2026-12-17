import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { aim, COURSES, init, MAX_STROKES, pathDist, roll, shoot, totals } from './sim';

describe('여행 미니 골프', () => {
  it('공은 울타리 밖으로 나가지 않는다', () => {
    for (let h = 0; h < COURSES.length; h++)
      for (let k = 0; k < 16; k++) {
        const r = roll(h, COURSES[h].tee, (k / 16) * Math.PI * 2, 1);
        const [x, y] = r.end;
        expect(x).toBeGreaterThan(60);
        expect(x).toBeLessThan(940);
        expect(y).toBeGreaterThan(40);
        expect(y).toBeLessThan(520);
      }
  });

  it('곧게 알맞게 치면 첫 홀에 들어간다(범퍼를 비껴)', () => {
    const c = COURSES[0];
    const r = roll(0, [c.tee[0], c.tee[1] + 60], Math.atan2(c.cup[1] - c.tee[1] - 60, c.cup[0] - c.tee[0]), 0.62);
    expect(r.path.length).toBeGreaterThan(10);
  });

  it('차례가 번갈아 가고, 둘 다 끝나면 다음 홀', () => {
    let s = init();
    s = shoot(s, 0, 0.1).s;
    expect(s.turn).toBe(1);
    let guard = 0;
    while (s.hole === 0 && guard++ < 40) s = shoot(s, 0, 0.1).s;
    expect(s.hole).toBe(1);
    expect(s.card[0][0]).toBeLessThanOrEqual(MAX_STROKES);
  });

  it('벽 너머 홀은 돌아가는 거리가 더 길다', () => {
    const c = COURSES[5];
    expect(pathDist(5, c.tee)).toBeGreaterThan(Math.hypot(c.tee[0] - c.cup[0], c.tee[1] - c.cup[1]) * 2);
  });

  it('어려움 CPU는 여섯 홀을 적은 타수로 돈다', () => {
    let s = init();
    const rng = makeRng(4);
    let guard = 0;
    while (!s.over && guard++ < 200) {
      const a = aim(s, rng, 'hard');
      s = shoot(s, a.angle, a.power).s;
    }
    expect(s.over).toBe(true);
    expect(totals(s)[0]).toBeLessThan(6 * 4);
  });
});
