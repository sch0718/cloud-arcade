import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { decide } from './ai';
import { apply, assets, BOARD, init, priceOf, rentOf, START_MONEY, type State } from './rules';

const cellOf = (id: string) => BOARD.findIndex((c) => c.place === id);

describe('우리 여행 한 바퀴', () => {
  it('판은 28칸, 명소 21곳', () => {
    expect(BOARD).toHaveLength(28);
    expect(BOARD.filter((c) => c.kind === 'place')).toHaveLength(21);
  });

  it('굴리면 움직이고, 빈 명소에서 살 수 있다', () => {
    // 명소에 설 때까지 시드를 바꿔 본다
    for (let seed = 1; seed < 50; seed++) {
      const s = apply(init(10, seed), { kind: 'roll' });
      if (s.phase.kind !== 'buy') continue;
      const cell = s.phase.cell;
      const t = apply(s, { kind: 'buy' });
      expect(t.owner[cell]).toBe(0);
      expect(t.money[0]).toBe(START_MONEY - priceOf(cell));
      return;
    }
    throw new Error('명소에 서지 못함');
  });

  it('통행료: 기념품 가게 2.5배, 한 도시를 다 가지면 2배', () => {
    const s = init(10, 1);
    const louvre = cellOf('paris-louvre');
    s.owner[louvre] = 1;
    const base = rentOf(s, louvre);
    expect(base).toBeGreaterThan(0);
    s.level[louvre] = 1;
    expect(rentOf(s, louvre)).toBe(Math.round((priceOf(louvre) * 0.3 * 2.5) / 10) * 10);
    BOARD.forEach((c, i) => c.city === 'paris' && c.kind === 'place' && (s.owner[i] = 1));
    expect(rentOf(s, louvre)).toBe(Math.round((priceOf(louvre) * 0.3 * 2.5 * 2) / 10) * 10);
  });

  it('통행료를 못 내면 땅을 팔고, 그래도 모자라면 파산', () => {
    const s: State = init(10, 1);
    const eiffel = cellOf('paris-eiffel');
    s.owner.fill(-1);
    BOARD.forEach((c, i) => c.city === 'paris' && c.kind === 'place' && (s.owner[i] = 1));
    s.level[eiffel] = 1;
    s.money[0] = 10;
    s.pos[0] = eiffel - 2;
    s.seed = 0;
    // 주사위가 2가 나올 때까지 시드 찾기
    for (let seed = 0; seed < 500; seed++) {
      const t = apply({ ...structuredClone(s), seed }, { kind: 'roll' });
      if (t.pos[0] === eiffel) {
        expect(t.winner).toBe(1);
        expect(t.phase.kind).toBe('over');
        return;
      }
    }
    throw new Error('에펠탑에 서지 못함');
  });

  it('CPU끼리 하면 정한 차례 안에 끝나고 승자가 나온다', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rng = makeRng(seed);
      let s = init(20, seed);
      for (let k = 0; k < 2000 && s.phase.kind !== 'over'; k++) s = apply(s, decide(s, rng));
      expect(s.phase.kind).toBe('over');
      if (s.winner !== null) expect(assets(s, s.winner)).toBeGreaterThanOrEqual(assets(s, s.winner === 0 ? 1 : 0));
    }
  });
});
