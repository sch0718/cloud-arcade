import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { aim, COURSES, driverWobble, init, MAX_STROKES, pathDist, pickClub, pointIn, roll, shoot, totals } from './sim';

describe('여행 미니 골프', () => {
  it('공은 울타리 밖으로 나가지 않는다', () => {
    for (let h = 0; h < COURSES.length; h++)
      for (let k = 0; k < 16; k++) {
        const r = roll(h, COURSES[h].tee, 'putter', (k / 16) * Math.PI * 2, 1);
        const [x, y] = r.end;
        expect(x).toBeGreaterThan(60);
        expect(x).toBeLessThan(940);
        expect(y).toBeGreaterThan(40);
        expect(y).toBeLessThan(520);
      }
  });

  it('곧게 알맞게 치면 첫 홀에 들어간다(범퍼를 비껴)', () => {
    const c = COURSES[0];
    const r = roll(0, [c.tee[0], c.tee[1] + 60], 'putter', Math.atan2(c.cup[1] - c.tee[1] - 60, c.cup[0] - c.tee[0]), 0.62);
    expect(r.path.length).toBeGreaterThan(10);
  });

  it('차례가 번갈아 가고, 둘 다 끝나면 다음 홀', () => {
    let s = init();
    s = shoot(s, 'putter', 0, 0.1).s;
    expect(s.turn).toBe(1);
    let guard = 0;
    while (s.hole === 0 && guard++ < 40) s = shoot(s, 'putter', 0, 0.1).s;
    expect(s.hole).toBe(1);
    expect(s.card[0][0]).toBeLessThanOrEqual(MAX_STROKES);
  });

  it('벽 너머 홀은 돌아가는 거리가 더 길다', () => {
    const c = COURSES[5];
    expect(pathDist(5, c.tee)).toBeGreaterThan(Math.hypot(c.tee[0] - c.cup[0], c.tee[1] - c.cup[1]) * 2);
  });

  it('같은 세기에서 퍼터, 웨지, 드라이버 순으로 멀리 간다', () => {
    const { tee } = COURSES[0];
    const from: [number, number] = [tee[0], tee[1] + 60];
    const distance = (club: 'putter' | 'wedge' | 'driver') => roll(0, from, club, 0, 0.3).end[0] - from[0];
    expect(distance('putter')).toBeLessThan(distance('wedge'));
    expect(distance('wedge')).toBeLessThan(distance('driver'));
  });

  it('웨지는 작은 범퍼를 넘어간다', () => {
    const r = roll(2, [640, 150], 'wedge', 0, 0.2);
    expect(r.air).toBeGreaterThan(0);
    expect(r.penalty).toBeNull();
    expect(r.end[0]).toBeGreaterThan(728);
  });

  it('웨지는 분수 연못을 넘어간다', () => {
    const r = roll(2, [380, 280], 'wedge', 0, 0.4);
    expect(r.penalty).toBeNull();
    expect(r.end[0]).toBeGreaterThan(580);
  });

  it('퍼터가 연못에 빠지면 2타를 더하고 친 자리로 돌아온다', () => {
    const s = init();
    s.hole = 2;
    s.pos[0] = [380, 280];
    const result = shoot(s, 'putter', 0, 0.5);
    expect(result.roll.penalty).toBe('water');
    expect(result.s.strokes[0]).toBe(2);
    expect(result.s.pos[0]).toEqual(s.pos[0]);
  });

  it.each([
    { hole: 0, from: [160, 264], angle: -Math.PI / 2, power: 1 },
    { hole: 3, from: [160, 120], angle: 0, power: (347 - 160) / 560 },
    { hole: 0, from: [160, 264], angle: Math.PI, power: (160 - 85) / 560 },
  ] as const)('웨지 착지가 울타리 밖이거나 벽에 겹치면 OB가 된다 ($hole, $angle)', ({ hole, from, angle, power }) => {
    const r = roll(hole, [...from], 'wedge', angle, power);
    expect(r.penalty).toBe('out');
    expect(r.end).toEqual(from);
  });

  it('웨지가 연못 가장자리 안에 착지해도 바로 빠진다', () => {
    const from: [number, number] = [411.9, 280];
    const r = roll(2, from, 'wedge', 0, 0.3);
    expect(r.penalty).toBe('water');
    expect(r.path[r.air][0]).toBeCloseTo(579.9);
    expect(r.end).toEqual(from);
  });

  it('드라이버 흔들림은 시드에 따라 달라지고 같은 판에서는 재현된다', () => {
    const s = init(23);
    const w = driverWobble(s);
    expect(w).toBe(driverWobble(init(23)));
    expect(Math.abs(w)).toBeLessThanOrEqual(0.052);
    const values = Array.from({ length: 50 }, (_, i) => driverWobble(init(i + 1)));
    expect(new Set(values).size).toBeGreaterThan(1);
    expect(shoot(s, 'driver', 0, 0.5).roll.end).toEqual(shoot(init(23), 'driver', 0, 0.5).roll.end);
    expect(w).not.toBe(0);
    const shot = shoot(s, 'driver', 0, 0.5).roll.end;
    expect(shot).toEqual(roll(s.hole, s.pos[s.turn], 'driver', w, 0.5).end);
    expect(shot).not.toEqual(roll(s.hole, s.pos[s.turn], 'driver', 0, 0.5).end);
  });

  it('모든 홀의 양쪽 출발점에서 홀컵까지 길이 있다', () => {
    for (const [h, { tee }] of COURSES.entries()) {
      for (const dy of [-16, 16]) expect(pathDist(h, [tee[0], tee[1] + dy])).toBeLessThan(1e8);
    }
  });

  it('드라이버로 세게 쳐도 울타리와 안쪽 벽을 통과하지 않는다', () => {
    function expectOnCourse(hole: number, from: [number, number], angle: number) {
      const c = COURSES[hole];
      const r = roll(hole, from, 'driver', angle, 1);
      for (const [x, y] of [...r.path, r.end]) {
        expect(pointIn(c.outline, x, y)).toBe(true);
        expect(c.blocks?.some((b) => pointIn(b, x, y)) ?? false).toBe(false);
      }
    }
    expectOnCourse(0, [160, 264], (73 * Math.PI) / 180);
    for (const [h, { tee }] of COURSES.entries()) {
      for (const dy of [-16, 16]) {
        for (let k = 0; k < 16; k++) expectOnCourse(h, [tee[0], tee[1] + dy], (k / 16) * Math.PI * 2);
      }
    }
  });

  it('6타에서 벌타를 받아도 점수표에는 최대 7타를 기록한다', () => {
    const s = init();
    s.hole = 2;
    s.pos[0] = [380, 280];
    s.strokes = [6, 3];
    s.card = [[2, 3], [2, 3]];
    s.done[1] = true;
    expect(shoot(s, 'putter', 0, 0.5).s.card[0][2]).toBe(MAX_STROKES);
  });

  it('CPU는 분수 연못이 가로막으면 웨지를 고른다', () => {
    const s = init();
    s.hole = 2;
    s.pos[0] = [COURSES[2].tee[0], COURSES[2].tee[1] - 16];
    expect(pickClub(s)).toBe('wedge');
  });

  it('CPU는 홀컵 가까이에서 퍼터를 고른다', () => {
    const s = init();
    s.pos[0] = [COURSES[0].cup[0] - 50, COURSES[0].cup[1]];
    expect(pickClub(s)).toBe('putter');
  });

  it('CPU는 장애물 너머로 돌아갈 거리가 길면 드라이버를 고른다', () => {
    const s = init();
    s.hole = 3;
    s.pos[0] = [COURSES[3].tee[0], COURSES[3].tee[1] - 16];
    expect(pickClub(s)).toBe('driver');
  });

  it('어려움 CPU는 여섯 홀을 적은 타수로 돈다', () => {
    let s = init();
    const rng = makeRng(4);
    let guard = 0;
    while (!s.over && guard++ < 200) {
      const a = aim(s, rng, 'hard');
      s = shoot(s, a.club, a.angle, a.power).s;
    }
    expect(s.over).toBe(true);
    expect(totals(s)[0]).toBeLessThan(6 * 4);
  });
});
