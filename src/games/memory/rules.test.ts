import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { Memory } from './ai';
import { apply, init, mustHide, winner } from './rules';

describe('맛집 짝 맞추기', () => {
  it('짝을 맞추면 점수와 한 번 더', () => {
    let s = init(['a', 'b'], 1);
    const [i, j] = s.cards.map((k, n) => (k === 'a' ? n : -1)).filter((n) => n >= 0);
    s = apply(apply(s, { kind: 'flip', i }), { kind: 'flip', i: j });
    expect(s.scores).toEqual([1, 0]);
    expect(s.turn).toBe(0);
    expect(s.open).toEqual([]);
  });

  it('틀리면 덮고 차례가 넘어간다', () => {
    let s = init(['a', 'b'], 1);
    const a = s.cards.indexOf('a');
    const b = s.cards.indexOf('b');
    s = apply(apply(s, { kind: 'flip', i: a }), { kind: 'flip', i: b });
    expect(mustHide(s)).toBe(true);
    expect(apply(s, { kind: 'flip', i: 0 })).toBe(s);
    s = apply(s, { kind: 'hide' });
    expect(s.turn).toBe(1);
  });

  it('CPU끼리 하면 다 맞추고 끝난다', () => {
    const rng = makeRng(3);
    let s = init(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], 9);
    const mem = [new Memory(0.7, rng), new Memory(0.7, rng)];
    for (let k = 0; k < 500 && !s.over; k++) {
      if (mustHide(s)) {
        s = apply(s, { kind: 'hide' });
        continue;
      }
      const i = mem[s.turn].choose(s);
      s = apply(s, { kind: 'flip', i });
      mem.forEach((m) => m.see(s, i));
    }
    expect(s.over).toBe(true);
    expect(s.scores[0] + s.scores[1]).toBe(10);
    expect(winner(s)).not.toBeUndefined();
  });
});
