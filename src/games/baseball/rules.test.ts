import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { allCodes, cpuGuess, guess, init, judge, setSecret, valid, type State } from './rules';

function start(a: string, b: string): State {
  return setSecret(setSecret(init(), 0, a), 1, b);
}

describe('숫자 야구', () => {
  it('스트라이크와 볼을 센다', () => {
    expect(judge('123', '123')).toEqual({ s: 3, b: 0 });
    expect(judge('123', '132')).toEqual({ s: 1, b: 2 });
    expect(judge('123', '456')).toEqual({ s: 0, b: 0 });
    expect(judge('123', '312')).toEqual({ s: 0, b: 3 });
  });

  it('겹치는 숫자·0·자릿수 틀린 숫자는 받지 않는다', () => {
    expect(valid('112')).toBe(false);
    expect(valid('102')).toBe(false);
    expect(valid('12')).toBe(false);
    expect(valid('987')).toBe(true);
    expect(allCodes()).toHaveLength(9 * 8 * 7);
  });

  it('2P가 먼저 맞히면 2P가 이긴다', () => {
    let s = start('123', '456');
    s = guess(s, '789'); // 1P
    s = guess(s, '123'); // 2P 맞힘
    expect(s.over).toBe(true);
    expect(s.winner).toBe(1);
  });

  it('1P가 맞히면 2P에게 마지막 기회, 2P도 맞히면 비긴다', () => {
    let s = guess(start('123', '456'), '456');
    expect(s.over).toBe(false);
    expect(s.turn).toBe(1);
    const draw = guess(s, '123');
    expect(draw.over).toBe(true);
    expect(draw.winner).toBe(null);
    const lose = guess(s, '789');
    expect(lose.winner).toBe(0);
  });

  it('CPU는 결과와 맞는 숫자를 골라 결국 맞힌다', () => {
    const rng = makeRng(7);
    const secret = '582';
    const tries: { g: string; s: number; b: number }[] = [];
    for (let k = 0; k < 10; k++) {
      const g = cpuGuess(tries, rng);
      const r = judge(secret, g);
      tries.push({ g, ...r });
      if (r.s === 3) break;
    }
    expect(tries.at(-1)!.g).toBe(secret);
  });
});
