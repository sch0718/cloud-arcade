import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { aim, BODY, body, COL, fire, groundAt, HP, init, MOVE, trace, walk } from './sim';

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

describe('이동', () => {
  const flat = () => {
    const s = init(1);
    return { ...s, x: [100, 850] as [number, number], ground: s.ground.map(() => 380) };
  };
  const wall = () => {
    const s = flat();
    return { ...s, ground: s.ground.map((y, k) => (k * COL < 116 ? y : y - 60)) };
  };

  it('평지를 걸으면 위치가 바뀌고 이동량이 줄어든다', () => {
    const s = flat();
    const next = walk(s, 1, 0.1);
    expect(next.x).toEqual([107, 850]);
    expect(next.move).toBeCloseTo(MOVE - 5.6);
    expect(s.x).toEqual([100, 850]);
    expect(s.move).toBe(MOVE);
  });

  it('이동량이 없거나 판이 끝나면 걷지 않는다', () => {
    const s = flat();
    expect(walk({ ...s, move: 0 }, 1, 1).x).toEqual(s.x);
    expect(walk({ ...s, over: true }, 1, 1).x).toEqual(s.x);
  });

  it('같은 거리라도 오르막은 평지보다 이동량을 많이 쓴다', () => {
    const s = flat();
    const hill = { ...s, ground: s.ground.map((y, k) => y - 2 * k) };
    const next = walk(hill, 1, 0.2);
    expect(next.x).toEqual(walk(s, 1, 0.2).x);
    expect(next.move).toBeLessThan(walk(s, 1, 0.2).move);
  });

  it('벽 앞에서 멈추며 반복해도 벽을 넘지 않는다', () => {
    const first = walk(wall(), 1, 0.5);
    expect(first.x[0]).toBe(108);
    expect(walk(first, 1, 0.5)).toEqual(first);
  });

  it('판 끝과 상대 몸을 통과하지 않는다', () => {
    const s = flat();
    expect(walk({ ...s, x: [BODY, 850] }, -1, 1).x[0]).toBe(BODY);
    expect(walk({ ...s, x: [100, 160] }, 1, 1).x[0]).toBe(160 - 2 * BODY - 4);
  });

  it('이동량이 모자라면 남은 양만큼만 걷는다', () => {
    const next = walk({ ...flat(), move: 1 }, 1, 1);
    expect(next.x[0]).toBeCloseTo(101.25);
    expect(next.move).toBe(0);
  });

  it('시간을 나눠 걸어도 오르내림과 벽에서 결과가 비슷하다', () => {
    const s = flat();
    const hill = { ...s, ground: s.ground.map((y, k) => y - Math.max(0, 10 - 2 * Math.abs(k - 30))) };
    for (const start of [hill, wall()]) {
      const once = walk(start, 1, 0.5);
      let divided = start;
      for (let k = 0; k < 10; k++) divided = walk(divided, 1, 0.05);
      expect(Math.abs(once.x[0] - divided.x[0])).toBeLessThanOrEqual(2);
      expect(Math.abs(once.move - divided.move)).toBeLessThanOrEqual(2);
      if (start !== hill) {
        expect(once.x[0]).toBe(108);
        expect(divided.x[0]).toBe(108);
      }
    }
  });
});
