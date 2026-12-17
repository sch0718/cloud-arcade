import { describe, expect, it } from 'vitest';
import { cpuTarget, CPU_SPEED, GOAL_TO, H, init, step, W, type Target } from './sim';

const none: [Target, Target] = [null, null];

describe('에어하키', () => {
  it('채는 제 편 반쪽을 넘지 못한다', () => {
    const s = init();
    for (let k = 0; k < 60; k++) step(s, [{ x: W, y: H / 2 }, null], 1 / 60);
    expect(s.mal[0].x).toBeLessThanOrEqual(W / 2);
  });

  it('채로 치면 퍽이 날아간다', () => {
    const s = init();
    s.wait = 0;
    s.puck = { x: 300, y: H / 2, vx: 0, vy: 0 };
    s.mal[0] = { x: 200, y: H / 2, vx: 0, vy: 0 };
    s.mal[1] = { x: W - 110, y: 60, vx: 0, vy: 0 };
    for (let k = 0; k < 20; k++) step(s, [{ x: 400, y: H / 2 }, null], 1 / 60);
    expect(s.puck.vx).toBeGreaterThan(300);
  });

  it('골대에 들어가면 점수, 벽이면 튕긴다', () => {
    const s = init();
    s.wait = 0;
    s.puck = { x: W - 100, y: H / 2, vx: 900, vy: 0 };
    s.mal[1] = { x: W - 110, y: 60, vx: 0, vy: 0 };
    for (let k = 0; k < 30; k++) step(s, none, 1 / 60);
    expect(s.score).toEqual([1, 0]);
    const t = init();
    t.wait = 0;
    t.puck = { x: W - 100, y: 60, vx: 900, vy: 0 };
    t.mal[1] = { x: W - 110, y: H - 60, vx: 0, vy: 0 };
    for (let k = 0; k < 30; k++) step(t, none, 1 / 60);
    expect(t.score).toEqual([0, 0]);
    expect(t.puck.vx).toBeLessThan(0);
  });

  it(`${GOAL_TO}점이면 끝`, () => {
    const s = init();
    s.score = [GOAL_TO - 1, 0];
    s.wait = 0;
    s.puck = { x: W - 40, y: H / 2, vx: 900, vy: 0 };
    s.mal[1] = { x: W - 110, y: 60, vx: 0, vy: 0 };
    for (let k = 0; k < 30; k++) step(s, none, 1 / 60);
    expect(s.over).toBe(true);
    expect(s.winner).toBe(0);
  });

  it('CPU끼리 두면 언젠가 골이 난다', () => {
    const s = init();
    for (let k = 0; k < 60 * 60 && s.score[0] + s.score[1] === 0; k++)
      step(s, [cpuTarget(s, 0, 'hard'), cpuTarget(s, 1, 'easy')], 1 / 60, [CPU_SPEED.hard, CPU_SPEED.easy]);
    expect(s.score[0] + s.score[1]).toBeGreaterThan(0);
  });
});
