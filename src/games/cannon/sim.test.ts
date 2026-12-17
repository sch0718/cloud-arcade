import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { aim, body, fire, groundAt, HP, init, trace } from './sim';

describe('간식 대포', () => {
  it('같은 씨앗이면 같은 땅과 바람', () => {
    expect(init(5)).toEqual(init(5));
    expect(init(5).ground).not.toEqual(init(6).ground);
  });

  it('쏘면 차례가 바뀌고 바람이 새로 분다', () => {
    const s = init(1);
    const r = fire(s, 45, 0.6);
    expect(r.s.turn).toBe(1);
    expect(r.s.shot).toBe(1);
  });

  it('떨어진 곳은 땅이 파인다', () => {
    const s = init(2);
    const r = fire(s, 60, 0.55);
    expect(r.shot.boom).not.toBeNull();
    const x = r.shot.boom!.x;
    expect(groundAt(r.s.ground, x)).toBeGreaterThan(groundAt(s.ground, x));
  });

  it('잘 겨누면 상대가 다친다', () => {
    const s = init(3);
    const a = aim(s, () => 0.5, 'hard');
    const r = fire(s, a.angle, a.power);
    expect(r.dmg[1]).toBeGreaterThan(10);
    expect(r.s.hp[1]).toBeLessThan(HP);
  });

  it('쉬운 CPU는 어려운 CPU보다 덜 맞힌다', () => {
    const total = (level: 'easy' | 'hard') => {
      const rnd = makeRng(11);
      let sum = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const s = init(seed);
        const a = aim(s, rnd, level);
        sum += fire(s, a.angle, a.power).dmg[1];
      }
      return sum;
    };
    expect(total('easy')).toBeLessThan(total('hard'));
  });

  it('체력이 0이면 끝', () => {
    let s = init(4);
    s = { ...s, hp: [HP, 5] };
    const a = aim(s, () => 0.5, 'hard');
    const r = fire(s, a.angle, a.power);
    expect(r.s.over).toBe(true);
    expect(r.s.winner).toBe(0);
  });

  it('바람이 세면 알이 밀린다', () => {
    const s = init(1);
    const calm = trace({ ...s, wind: 0 }, 45, 0.5);
    const push = trace({ ...s, wind: 60 }, 45, 0.5);
    expect(push.path.at(-1)![0]).toBeGreaterThan(calm.path.at(-1)![0]);
    expect(body(s, 0).x).toBe(s.x[0]);
  });
});
