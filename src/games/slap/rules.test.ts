import { describe, expect, it } from 'vitest';
import { DODGE, DODGE_CD, MIN_GAP, START_GAP, FREEZE, gap, GOAL, init, NONE, REACH, tick, WINDUP, type Input, type State } from './rules';

const run = (s: State, a: Input, b: Input, sec: number, dt = 1 / 60) => {
  for (let t = 0; t < sec; t += dt) s = tick(s, [a, b], dt);
  return s;
};
const walk: Input = { ...NONE, move: 1 };
const atk: Input = { ...NONE, attack: true };
const dodge: Input = { ...NONE, dodge: true };

/** 손이 닿는 거리까지 둘 다 다가간다 */
function close(): State {
  let s = init();
  while (gap(s) > REACH - 0.3) s = tick(s, [walk, NONE], 1 / 60);
  return s;
}

describe('손바닥 짝!', () => {
  it('앞으로 가면 거리가 줄고, 너무 붙지는 않는다', () => {
    const s = run(init(), walk, walk, 3);
    expect(gap(s)).toBeCloseTo(MIN_GAP, 1);
  });

  it('멀면 허공을 친다', () => {
    const s = run(init(), atk, NONE, WINDUP + 0.05);
    expect(s.event?.k).toBe('whiff');
    expect(s.score).toEqual([0, 0]);
  });

  it('닿는 거리에서 가만히 있으면 맞는다', () => {
    const s = run(close(), atk, NONE, WINDUP + 0.05);
    expect(s.event?.k).toBe('hit');
    expect(s.score).toEqual([1, 0]);
    expect(s.freeze).toBeGreaterThan(0);
  });

  it('손이 닿는 순간 몸을 빼면 피한다', () => {
    let s = run(close(), atk, NONE, WINDUP - 0.1);
    s = run(s, NONE, dodge, 0.15);
    expect(s.event?.k).toBe('dodged');
    expect(s.score).toEqual([0, 0]);
  });

  it('몸을 빼고 나면 잠깐은 다시 못 뺀다', () => {
    let s = run(close(), NONE, dodge, DODGE + 0.02);
    expect(s.f[1].act).toBe('idle');
    s = tick(s, [NONE, dodge], 1 / 60);
    expect(s.f[1].act).toBe('idle');
    s = run(s, NONE, NONE, DODGE_CD);
    s = tick(s, [NONE, dodge], 1 / 60);
    expect(s.f[1].act).toBe('dodge');
  });

  it('몸을 빼면 뒤로 밀려 거리가 벌어진다', () => {
    const before = gap(close());
    const s = run(close(), NONE, dodge, DODGE + 0.02);
    expect(gap(s)).toBeGreaterThan(before + 0.4);
  });

  it('점수 뒤에는 처음 자리로 돌아가고, GOAL점이면 끝', () => {
    let s = run(close(), atk, NONE, WINDUP + 0.05);
    s = run(s, NONE, NONE, FREEZE + 0.05);
    expect(gap(s)).toBeCloseTo(START_GAP, 1);
    for (let k = 1; k < GOAL; k++) {
      let c = s;
      while (gap(c) > REACH - 0.3) c = tick(c, [walk, NONE], 1 / 60);
      c = run(c, atk, NONE, WINDUP + 0.05);
      s = run(c, NONE, NONE, FREEZE + 0.05);
    }
    expect(s.over).toBe(true);
    expect(s.winner).toBe(0);
  });
});
