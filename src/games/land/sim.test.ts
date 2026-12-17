import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { count, flick, flickTo, H, init, MAXD, place, planTurn, TURNS, W } from './sim';

const toward = (from: [number, number], to: [number, number]) => ({
  a: Math.atan2(to[1] - from[1], to[0] - from[0]),
  p: Math.hypot(to[0] - from[0], to[1] - from[1]) / MAXD,
});

describe('땅따먹기', () => {
  it('처음엔 각자 구석에 집이 있다', () => {
    const s = init();
    const c = count(s);
    expect(c[0]).toBe(c[1]);
    expect(c[0]).toBeGreaterThan(100);
  });

  it('내 땅에만 돌을 놓는다', () => {
    const s = init();
    expect(place(s, W - 20, 20)).toBeNull();
    expect(place(s, 40, H - 40)).not.toBeNull();
  });

  it('세모를 그리고 돌아오면 안쪽이 내 땅', () => {
    let s = place(init(), 100, H - 60)!;
    const before = count(s)[0];
    const pts: [number, number][] = [
      [100, H - 60],
      [300, H - 250],
      [380, H - 40],
      [60, H - 30],
    ];
    for (let k = 1; k < pts.length; k++) {
      const t = toward(pts[k - 1], pts[k]);
      s = flick(s, t.a, t.p).s;
    }
    expect(s.last).toMatchObject({ who: 0, why: 'ok' });
    expect(count(s)[0]).toBeGreaterThan(before + 100);
    expect(s.turn).toBe(1);
  });

  it('세 번 안에 못 돌아오면 허탕', () => {
    let s = place(init(), 100, H - 60)!;
    for (const a of [-0.5, -0.3, -0.1]) s = flick(s, a, 0.3).s;
    expect(s.last).toMatchObject({ why: 'far', gained: 0 });
    expect(s.turn).toBe(1);
  });

  it('판 밖으로 나가면 허탕', () => {
    let s = place(init(), 100, H - 60)!;
    s = flick(s, Math.PI / 2, 1).s;
    expect(s.last?.why).toBe('out');
  });

  it(`CPU끼리 ${TURNS}번씩 하면 끝나고 땅이 늘어난다`, () => {
    let s = init();
    const rng = makeRng(2);
    const start = count(s);
    while (!s.over) {
      const plan = planTurn(s, rng, 'hard');
      s = place(s, plan.start[0], plan.start[1])!;
      for (const to of plan.via) {
        if (s.phase !== 'flick') break;
        const f = flickTo(s.path[s.path.length - 1], to, rng, 'hard');
        s = flick(s, f.angle, f.power).s;
      }
    }
    const c = count(s);
    expect(c[0] + c[1]).toBeGreaterThan(start[0] + start[1] + 1000);
  });
});
