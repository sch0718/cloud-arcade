import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { SHELLS, type ShellId } from './shells';
import { aim, BODY, body, COL, fire, groundAt, HP, init, MOVE, trace, W, walk, type State } from './sim';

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
    expect(r.shot.parts[0].boom).not.toBeNull();
    const x = r.shot.parts[0].boom!.x;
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
    expect(push.parts[0].path.at(-1)![0]).toBeGreaterThan(calm.parts[0].path.at(-1)![0]);
    expect(body(s, 0).x).toBe(s.x[0]);
  });
});

describe('포탄', () => {
  const ids = Object.keys(SHELLS) as ShellId[];
  const flat = (): State => {
    const s = init(1);
    return { ...s, wind: 0, ground: s.ground.map(() => 380) };
  };

  it('당근은 털실 공보다 바람에 절반 정도 밀린다', () => {
    const s = flat();
    const drift = (shell: ShellId) => {
      const calm = trace(s, 45, 0.5, shell).parts[0].boom!;
      const push = trace({ ...s, wind: 60 }, 45, 0.5, shell).parts[0].boom!;
      return push.x - calm.x;
    };
    expect(drift('yarn')).toBeGreaterThan(0);
    expect(drift('carrot') / drift('yarn')).toBeCloseTo(0.5);
  });

  it('여우불은 바람이 달라도 경로가 같다', () => {
    const s = init(1);
    expect(trace({ ...s, wind: -60 }, 45, 0.5, 'foxfire')).toEqual(trace({ ...s, wind: 60 }, 45, 0.5, 'foxfire'));
  });

  it('츄르는 동시에 세 갈래로 날아가 각각 터진다', () => {
    const { parts } = trace(init(1), 45, 0.55, 'churu');
    expect(parts.map((p) => p.delay)).toEqual([0, 0, 0]);
    expect(parts.filter((p) => p.boom)).toHaveLength(3);
    expect(parts[1].path).toEqual(trace(init(1), 45, 0.55).parts[0].path);
  });

  it('벌떼는 본체가 떨어진 뒤 판 안에서 다섯 번 터진다', () => {
    const [carrier, ...bees] = trace(init(1), 45, 0.55, 'bees').parts;
    expect(carrier.boom).toBeNull();
    expect(bees).toHaveLength(5);
    for (const bee of bees) {
      expect(bee.delay).toBe(carrier.path.length);
      expect(bee.path[0]).toEqual(carrier.path.at(-1));
      expect(bee.boom!.x).toBeGreaterThanOrEqual(0);
      expect(bee.boom!.x).toBeLessThanOrEqual(W - 1);
    }
  });

  it('벌떼 본체가 판 밖으로 나가면 벌이 퍼지지 않는다', () => {
    const { parts } = trace({ ...flat(), x: [W - BODY, 100] }, 0, 1, 'bees');
    expect(parts).toHaveLength(1);
    expect(parts[0].boom).toBeNull();
  });

  it.each([45, 20])('깡총 당근은 %i°에서 땅에 닿은 뒤 다시 올라가 더 멀리서 터진다', (angle) => {
    const { path, boom } = trace(flat(), angle, 0.5, 'hop').parts[0];
    const contact = path.findIndex(([, y], k) => y === 379 && path[k + 1]?.[1] < y);
    expect(contact).toBeGreaterThan(0);
    expect(boom!.x).toBeGreaterThan(path[contact][0]);
  });

  it.each([0, 1] as const)('얼음은 %i번 차례에 떨어진 자리보다 낮은 곳에서 터진다', (turn) => {
    const s = flat();
    const hill: State = { ...s, x: [150, 850], turn, ground: s.ground.map((_, k) => 320 + 0.12 * k) };
    const first = trace(hill, 30, 0.5, 'snow').parts[0].boom!;
    const last = trace(hill, 30, 0.5, 'ice').parts[0].boom!;
    expect(last.x).toBeGreaterThanOrEqual(0);
    expect(last.x).toBeLessThan(W);
    expect(last.y).toBeGreaterThan(groundAt(hill.ground, first.x));
  });

  it.each(ids)('%s 포탄은 같은 입력에 같은 결과를 낸다', (shell) => {
    const s = init(1);
    expect(fire(s, 45, 0.55, shell)).toEqual(fire(s, 45, 0.55, shell));
  });

  it('차례를 넘기면 이동량을 다시 채운다', () => {
    const s = { ...init(1), move: 17 };
    expect(fire(s, 45, 0.55).s.move).toBe(MOVE);
    expect(s.move).toBe(17);
  });

  it('어려운 CPU의 포탄별 평균 피해가 털실 공의 0.5~1.6배다', () => {
    const avg = (shell: ShellId) => {
      let sum = 0;
      for (let seed = 1; seed <= 8; seed++) {
        for (const turn of [0, 1] as const) {
          const s = { ...init(seed), turn };
          const a = aim(s, () => 0.5, 'hard', shell);
          sum += fire(s, a.angle, a.power, shell).dmg[1 - turn];
        }
      }
      return sum / 16;
    };
    const base = avg('yarn');
    expect(base).toBeGreaterThan(0);
    for (const shell of ids) {
      const ratio = avg(shell) / base;
      expect.soft(ratio, shell).toBeGreaterThanOrEqual(0.5);
      expect.soft(ratio, shell).toBeLessThanOrEqual(1.6);
    }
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

  it('기울기 0.9 오르막을 오른쪽·왼쪽으로 같은 거리만큼 오른다', () => {
    const s = flat();
    const ramp = s.ground.map((y, k) => (k * COL < 160 ? y : y - 3.6 * (k - 40)));
    const right = walk({ ...s, ground: ramp, x: [100, 850] }, 1, 1);
    const left = walk({ ...s, ground: [...ramp].reverse(), x: [W - 100, 20] }, -1, 1);
    expect(right.x[0] - 100).toBeGreaterThan(60);
    expect(W - 100 - left.x[0]).toBeCloseTo(right.x[0] - 100);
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
