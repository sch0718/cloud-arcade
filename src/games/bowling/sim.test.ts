import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import type { Level } from '../field';
import { cpuThrow, frameOf, frameScores, HEAD, init, marks, normThrow, roll, throwBall, total, type Frames, type Shot, type Throw } from './sim';

const ALL = () => Array<boolean>(10).fill(true);
const STRIKE: Throw = { x: 58, angle: 0, hook: 0, power: 1 };
const GUTTER: Throw = { x: 11, angle: -8, hook: 0, power: 0.7 };

function xAtHead(shot: Shot): number {
  const frame = shot.frames.find(({ ball }) => ball[1] >= HEAD);
  if (!frame) throw new Error('공이 HEAD에 도달한 스냅샷이 없다');
  return frame.ball[0];
}

describe('throwBall', () => {
  it('투구 입력을 자르고 반올림하며 유한하지 않은 값에는 기본값을 쓴다', () => {
    expect(normThrow({ x: 94.4, angle: -9, hook: 2.6, power: 0.746 }))
      .toEqual({ x: 93, angle: -8, hook: 3, power: 0.75 });
    expect(normThrow({ x: NaN, angle: Infinity, hook: -Infinity, power: NaN }))
      .toEqual({ x: 52, angle: 0, hook: 0, power: 0.5 });
  });

  it('포켓으로 세게 던지면 스트라이크', () => {
    expect(throwBall(ALL(), STRIKE, false).down).toHaveLength(10);
  });

  it('가운데로 세게 던지면 7개 이상', () => {
    const shot = throwBall(ALL(), { x: 52, angle: 0, hook: 0, power: 1 }, false);
    expect(shot.down.length).toBeGreaterThanOrEqual(7);
  });

  it('가장자리에서 바깥으로 던지면 거터', () => {
    const shot = throwBall(ALL(), GUTTER, false);
    expect(shot.gutter).toBe(true);
    expect(shot.down).toEqual([]);
  });

  // 핀이 없는 레인에서 휘기만 잰다.
  it.each([0.2, 0.6, 1])('휘기 부호대로 휜다(power %s)', (power) => {
    const none = Array<boolean>(10).fill(false);
    const at = (hook: number) => xAtHead(throwBall(none, { x: 52, angle: 0, hook, power }));
    expect(at(3)).toBeGreaterThan(at(0));
    expect(at(-3)).toBeLessThan(at(0));
  });

  it('기준 휘기: power 0.6에서 25~35, power 1에서 10 이상 옆으로 간다', () => {
    const none = Array<boolean>(10).fill(false);
    const offset = (power: number) => {
      const straight = xAtHead(throwBall(none, { x: 52, angle: 0, hook: 0, power }));
      const hooked = xAtHead(throwBall(none, { x: 52, angle: 0, hook: 3, power }));
      return hooked - straight;
    };
    expect(offset(0.6)).toBeGreaterThanOrEqual(25);
    expect(offset(0.6)).toBeLessThanOrEqual(35);
    expect(offset(1)).toBeGreaterThanOrEqual(10);
  });

  it('같은 입력은 같은 결과를 내고 기록 유무는 핀 수에 영향을 주지 않는다', () => {
    const input: Throw = { x: 52, angle: 0, hook: 0, power: 1 };
    const first = throwBall(ALL(), input);
    const second = throwBall(ALL(), input);
    const last = first.frames.at(-1);
    expect(last).toBeDefined();
    expect(second.down).toEqual(first.down);
    expect(second.frames.at(-1)).toEqual(last);
    expect(throwBall(ALL(), input, false)).toEqual({ ...first, frames: [] });
  });

  it('치운 핀은 null이고 쓰러지지 않는다', () => {
    const standing = ALL();
    standing[0] = false;
    const shot = throwBall(standing, { x: 52, angle: 0, hook: 0, power: 1 });
    expect(shot.frames[0]?.pins[0]).toBeNull();
    expect(shot.down).not.toContain(0);
  });
});

const SEVEN: Throw = { x: 28, angle: 0, hook: 0, power: 1 };
const THREE: Throw = { x: 40, angle: 0, hook: 0, power: 1 };
const CENTER: Throw = { x: 52, angle: 0, hook: 0, power: 1 };
const TWO: Throw = { x: 11, angle: 0, hook: 0, power: 1 };

const FINALS = [
  { pins: [10, 7, 3], symbols: ['X', '7', '/'], points: 20, shots: [STRIKE, SEVEN, THREE], reset: [true, false, true] },
  { pins: [10, 10, 7], symbols: ['X', 'X', '7'], points: 27, shots: [STRIKE, STRIKE, SEVEN], reset: [true, true, true] },
  { pins: [7, 3, 10], symbols: ['7', '/', 'X'], points: 20, shots: [SEVEN, THREE, STRIKE], reset: [false, true, true] },
  { pins: [7, 2], symbols: ['7', '2', ''], points: 9, shots: [CENTER, TWO], reset: [false, true] },
];

describe.each<Frames>([5, 10])('%i프레임 점수와 차례', (frames) => {
  it('올 스트라이크면 만점', () => {
    const rolls = Array<number>(frames + 2).fill(10);
    expect(total(rolls, frames)).toBe(30 * frames);
    expect(marks(rolls, frames)[0]).toEqual(['', 'X']);
  });

  it('스페어 보너스는 다음 투구가 들어온 뒤 확정된다', () => {
    expect(frameScores([7, 3], frames)[0]).toBeNull();
    expect(frameScores([7, 3, 5, 0], frames).slice(0, 2)).toEqual([15, 20]);
    expect(total([7, 3, 5, 0], frames)).toBe(20);
    expect(marks([7, 3, 5, 0], frames).slice(0, 2)).toEqual([['7', '/'], ['5', '-']]);
  });

  it('거터만 던지면 0점으로 비긴다', () => {
    let state = init(frames);
    for (let i = 0; i < frames * 4; i++) {
      expect(state.over).toBe(false);
      expect(state.turn).toBe(Math.floor(i / 2) % 2);
      state = roll(state, GUTTER, false).s;
    }
    expect(state.over).toBe(true);
    expect(state.winner).toBeNull();
    for (const rolls of state.rolls) {
      expect(total(rolls, frames)).toBe(0);
      expect(marks(rolls, frames).flat().filter(Boolean)).toEqual(Array(frames * 2).fill('-'));
    }
  });

  it.each(FINALS)('마지막 프레임: $pins 기호와 점수', ({ pins, symbols, points }) => {
    const first = Array<number>((frames - 1) * 2).fill(0);
    const rolls = [...first, ...pins];
    expect(frameOf(rolls.slice(0, -1), frames)).toEqual({ frame: frames - 1, ball: pins.length - 1, done: false });
    expect(frameOf(rolls, frames).done).toBe(true);
    expect(marks(rolls, frames).at(-1)).toEqual(symbols);
    const scores = frameScores(rolls, frames);
    expect(scores.at(-1)! - scores.at(-2)!).toBe(points);
  });

  it.each(FINALS)('마지막 프레임: $pins 투구 뒤 차례와 핀 배치', ({ pins, shots, reset }) => {
    let state = init(frames);
    for (let i = 0; i < (frames - 1) * 4; i++) state = roll(state, GUTTER, false).s;

    for (const who of [0, 1] as const) {
      for (const [i, shot] of shots.entries()) {
        expect(state.turn).toBe(who);
        const { s, result } = roll(state, shot, false);
        expect(result.down).toHaveLength(pins[i]);
        const last = i === shots.length - 1;
        expect(s.turn).toBe(last ? 1 - who : who);
        expect(s.over).toBe(last && who === 1);
        expect(s.standing).toEqual(reset[i] ? ALL() : ALL().map((_, pin) => !result.down.includes(pin)));
        state = s;
      }
    }
    expect(state.winner).toBeNull();
  });
});

it('일반 프레임에서 스트라이크를 던지면 원본 상태를 보존하고 핀을 세워 차례를 넘긴다', () => {
  const start = init(5);
  const { s } = roll(start, STRIKE, false);
  expect(s.turn).toBe(1);
  expect(s.standing).toEqual(ALL());
  expect(s.rolls).toEqual([[10], []]);
  expect(start).toEqual(init(5));
  expect(roll(roll(s, GUTTER, false).s, GUTTER, false).s.turn).toBe(0);
});

it('마지막 사람의 투구가 끝나면 점수가 높은 사람이 이긴다', () => {
  let state = roll(init(5), STRIKE, false).s;
  for (let i = 0; i < 18; i++) state = roll(state, GUTTER, false).s;
  expect(state.over).toBe(true);
  expect(state.winner).toBe(0);
});

describe('cpuThrow', () => {
  it('같은 시드에서 같은 투구를 고른다', () => {
    const state = init(5);
    expect(cpuThrow(state, makeRng(7), 'normal')).toEqual(cpuThrow(state, makeRng(7), 'normal'));
  });

  it.each<Level>(['easy', 'normal', 'hard'])('%s CPU가 투구 범위를 지킨다', (level) => {
    const state = init(5);
    const rng = makeRng(7);
    for (let i = 0; i < 20; i++) {
      const shot = cpuThrow(state, rng, level);
      expect(shot).toEqual(normThrow(shot));
      if (level === 'easy') expect(Math.abs(shot.hook)).toBe(0);
    }
  });

  it('첫 투구 20번에서 어려움 CPU는 쉬움 CPU만큼 쓰러뜨린다', () => {
    const state = init(5);
    function average(level: Level) {
      const rng = makeRng(1);
      let pins = 0;
      for (let i = 0; i < 20; i++) {
        pins += throwBall(state.standing, cpuThrow(state, rng, level), false).down.length;
      }
      return pins / 20;
    }
    expect(average('hard')).toBeGreaterThanOrEqual(average('easy'));
  });
});
