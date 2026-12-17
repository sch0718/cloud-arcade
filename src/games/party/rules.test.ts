import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { addResult, initMatch, judgeTap, kindOf, makeChart, needle, reactPlan, reactWinner, stopScore, WIN } from './rules';

describe('파티 한마당', () => {
  it('먼저 세 판을 이기면 끝, 비긴 판은 점수 없음', () => {
    let m = initMatch(makeRng(1));
    m = addResult(m, null);
    expect(m.wins).toEqual([0, 0]);
    for (let k = 0; k < WIN; k++) m = addResult(m, 1);
    expect(m.over).toBe(true);
    expect(m.winner).toBe(1);
    expect(addResult(m, 0).wins).toEqual(m.wins);
  });

  it('같은 판이 연달아 나오지 않는다', () => {
    for (let seed = 0; seed < 30; seed++) {
      let m = initMatch(makeRng(seed));
      let prev = '';
      for (let k = 0; k < 12; k++) {
        expect(kindOf(m)).not.toBe(prev);
        prev = kindOf(m);
        m = { ...m, round: m.round + 1 };
      }
    }
  });

  it('바늘은 0~1을 오가고 가운데가 100점', () => {
    expect(needle(0, 2)).toBe(0);
    expect(needle(1, 2)).toBe(1);
    expect(needle(0.5, 2)).toBe(0.5);
    expect(stopScore(0.5)).toBe(100);
    expect(stopScore(0)).toBe(0);
    expect(stopScore(0.6)).toBe(80);
  });

  it('신호 전에 누르면 반칙으로 상대가 이긴다', () => {
    const plan = reactPlan(makeRng(3), 5);
    expect(plan.signal).toBeGreaterThan(2);
    plan.decoys.forEach((d) => expect(d.at).toBeLessThan(plan.signal));
    expect(reactWinner(0, plan.signal - 0.1, plan)).toBe(1);
    expect(reactWinner(0, plan.signal + 0.2, plan)).toBe(0);
  });

  it('박자 판정: 창 안의 가장 가까운 음표, 이미 맞힌 건 다시 세지 않는다', () => {
    const chart = makeChart(makeRng(5));
    expect(chart).toHaveLength(16);
    const t = chart[3];
    expect(judgeTap(chart, [], t + 0.05)).toBe(3);
    expect(judgeTap(chart, [3], t + 0.05)).not.toBe(3);
    expect(judgeTap(chart, [], chart[0] - 1)).toBe(-1);
  });
});
