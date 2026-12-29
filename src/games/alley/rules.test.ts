import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import type { Level } from '../field';
import { choose } from './ai';
import { apply, canDo, dist, init, MAX_MOVES, N, path, S, steps, wallBan, type Dir, type State } from './rules';

const at = (r: number, c: number) => r * N + c;
const slot = (r: number, c: number) => r * S + c;
function make(p0: number, p1: number, walls: [Dir, number][] = []): State {
  const s = init();
  s.pos = [p0, p1];
  for (const [d, i] of walls) s.walls[i] = d;
  return s;
}
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('골목 막기 규칙', () => {
  it('시작: 맞은편까지 여덟 걸음, 세 방향으로 걷는다', () => {
    const s = init();
    expect([dist(s, 0), dist(s, 1)]).toEqual([8, 8]);
    expect(sorted(steps(s))).toEqual([at(7, 4), at(8, 3), at(8, 5)]);
  });

  it('담장은 두 칸 너비를 막고 그 옆은 안 막는다', () => {
    const w: [Dir, number][] = [['h', slot(4, 4)]];
    expect(steps(make(at(5, 4), 0, w))).not.toContain(at(4, 4));
    expect(steps(make(at(5, 5), 0, w))).not.toContain(at(4, 5));
    expect(steps(make(at(5, 3), 0, w))).toContain(at(4, 3));
    const v: [Dir, number][] = [['v', slot(4, 4)]];
    expect(steps(make(at(5, 4), 0, v))).not.toContain(at(5, 5));
    expect(steps(make(at(4, 5), 0, v))).not.toContain(at(4, 4));
    expect(steps(make(at(6, 4), 0, v))).toContain(at(6, 5));
  });

  it('마주 서면 뛰어넘고, 뒤가 막히면 옆으로 비켜 간다', () => {
    expect(sorted(steps(make(at(5, 4), at(4, 4))))).toEqual(sorted([at(3, 4), at(5, 3), at(5, 5), at(6, 4)]));
    const blocked = steps(make(at(5, 4), at(4, 4), [['h', slot(3, 4)]]));
    expect(blocked).not.toContain(at(3, 4));
    expect(blocked).toEqual(expect.arrayContaining([at(4, 3), at(4, 5)]));
    // 판 끝에서도 옆으로
    expect(steps(make(at(4, 1), at(4, 0)))).toEqual(expect.arrayContaining([at(3, 0), at(5, 0)]));
  });

  it('담장은 겹치거나 엇갈리지 못하고 다 쓰면 못 놓는다', () => {
    const s = make(at(8, 4), at(0, 4), [['h', slot(4, 4)]]);
    expect(wallBan(s, 'h', slot(4, 4))).toBe('overlap');
    expect(wallBan(s, 'v', slot(4, 4))).toBe('overlap');
    expect(wallBan(s, 'h', slot(4, 5))).toBe('overlap');
    expect(wallBan(s, 'h', slot(4, 6))).toBeNull();
    expect(wallBan(s, 'v', slot(4, 5))).toBeNull();
    expect(wallBan(s, 'h', 64)).toBe('overlap');
    s.left[0] = 0;
    expect(wallBan(s, 'h', slot(4, 6))).toBe('none-left');
  });

  it('길을 완전히 막는 담장은 못 놓는다', () => {
    // 1P를 왼쪽 아래 구석에 가둔다
    const s = make(at(8, 0), at(0, 4), [['h', slot(6, 0)]]);
    expect(wallBan(s, 'v', slot(7, 1))).toBe('blocked');
    expect(path(s.walls, s.pos[0], 0)).not.toBeNull();
  });

  it('끝줄에 닿으면 이기고, 원래 상태는 안 바뀐다', () => {
    const s = make(at(1, 0), at(4, 4));
    const before = structuredClone(s);
    const n = apply(s, { k: 'go', to: at(0, 0) });
    expect(n).toMatchObject({ over: true, win: 0 });
    expect(s).toEqual(before);
    expect(canDo(n, { k: 'go', to: at(5, 4) })).toBe(false);
  });

  it('수가 다 차면 더 가까운 쪽이 이긴다', () => {
    const s = { ...make(at(3, 0), at(4, 4)), moves: MAX_MOVES - 1 };
    expect(apply(s, { k: 'go', to: at(2, 0) })).toMatchObject({ over: true, win: 0 });
  });

  it('CPU는 이길 수 있으면 이기고, 어려움은 막아야 할 때 막는다', () => {
    for (const lv of ['normal', 'hard'] as Level[]) expect(choose(make(at(1, 0), at(4, 4)), lv, makeRng(1))).toEqual({ k: 'go', to: at(0, 0) });
    // 2P가 다음 수에 이긴다: 담장으로 막아야 한다
    expect(choose(make(at(6, 0), at(7, 6)), 'hard', makeRng(1)).k).toBe('wall');
  });

  it.each([
    ['hard', 'normal'],
    ['normal', 'easy'],
  ] as [Level, Level][])('CPU끼리 두면 늘 둘 수 있는 수로 끝나고, %s가 %s를 더 자주 이긴다', (strong, weak) => {
    let won = 0;
    for (let g = 0; g < 10; g++) {
      const rng = makeRng(g);
      const me = g % 2;
      let s = init();
      while (!s.over) {
        const a = choose(s, s.turn === me ? strong : weak, rng);
        expect(canDo(s, a)).toBe(true);
        s = apply(s, a);
        expect(path(s.walls, s.pos[0], 0) && path(s.walls, s.pos[1], 1)).toBeTruthy();
      }
      if (s.win === me) won++;
    }
    expect(won).toBeGreaterThanOrEqual(7);
  }, 30000);
});
