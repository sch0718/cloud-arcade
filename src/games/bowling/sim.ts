import type { Side } from '../../app/types';
import type { Rng } from '../../core/random';
import type { Level } from '../field';

export const W = 104, HEAD = 560, END = 660, BALL = 11, PIN = 6;
export const PINS: [number, number][] = [
  [52, 560],
  [37, 586], [67, 586],
  [22, 612], [52, 612], [82, 612],
  [7, 638], [37, 638], [67, 638], [97, 638],
];

const DT = 1 / 120;
const HOOK_K = 100;
const FALL_V = 30;
const PIN_DRAG = 200;
const RESTITUTION = 0.6;

export interface Throw { x: number; angle: number; hook: number; power: number }
export type PinSnap = [x: number, y: number, tilt: -1 | 0 | 1] | null;
export interface Snap { ball: [x: number, y: number, spin: number]; pins: PinSnap[] }
export interface Shot { down: number[]; gutter: boolean; frames: Snap[] }

const clamp = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v;
const finite = (v: number, fallback: number) => Number.isFinite(v) ? v : fallback;

export function normThrow(t: Throw): Throw {
  return {
    x: clamp(Math.round(finite(t.x, W / 2)), BALL, W - BALL),
    angle: clamp(Math.round(finite(t.angle, 0)), -8, 8),
    hook: clamp(Math.round(finite(t.hook, 0)), -3, 3),
    power: Math.round(clamp(finite(t.power, 0.5), 0, 1) * 100) / 100,
  };
}

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  inverseMass: number;
}
interface PinBody extends Body {
  index: number;
  tilt: -1 | 0 | 1;
}

function checkFall(pin: PinBody) {
  if (pin.tilt) return;
  const [x, y] = PINS[pin.index];
  const dx = pin.x - x, dy = pin.y - y;
  if (pin.vx * pin.vx + pin.vy * pin.vy >= FALL_V * FALL_V || dx * dx + dy * dy > PIN * PIN) {
    pin.tilt = pin.vx < 0 ? -1 : 1;
  }
}

function collide(a: Body, b: Body): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const reach = a.radius + b.radius;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= reach * reach) return false;

  const d = Math.sqrt(distanceSquared);
  const nx = d > 0 ? dx / d : 0, ny = d > 0 ? dy / d : 1;
  const inverseMass = a.inverseMass + b.inverseMass;
  const overlap = (reach - d) / inverseMass;
  a.x -= nx * overlap * a.inverseMass;
  a.y -= ny * overlap * a.inverseMass;
  b.x += nx * overlap * b.inverseMass;
  b.y += ny * overlap * b.inverseMass;

  const relativeSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relativeSpeed < 0) {
    const impulse = -(1 + RESTITUTION) * relativeSpeed / inverseMass;
    a.vx -= nx * impulse * a.inverseMass;
    a.vy -= ny * impulse * a.inverseMass;
    b.vx += nx * impulse * b.inverseMass;
    b.vy += ny * impulse * b.inverseMass;
  }
  return true;
}

export function throwBall(standing: boolean[], t: Throw, record = true): Shot {
  const { x, angle, hook, power } = normThrow(t);
  const radians = angle * Math.PI / 180;
  const a2 = radians * radians, a4 = a2 * a2, a6 = a4 * a2;
  const sin = radians - radians * a2 / 6 + radians * a4 / 120 - radians * a6 / 5040;
  const cos = 1 - a2 / 2 + a4 / 24 - a6 / 720;
  const speed = 260 + 260 * power;
  const ball: Body = { x, y: 0, vx: speed * sin, vy: speed * cos, radius: BALL, inverseMass: 1 / 5 };
  const livePins: PinBody[] = [];
  PINS.forEach(([px, py], index) => {
    if (standing[index]) livePins.push({
      x: px, y: py, vx: 0, vy: 0, index, tilt: 0, radius: PIN, inverseMass: 1,
    });
  });

  let spin = 0, touched = false, offLane = false, gutter = false;
  const frames: Snap[] = [];
  function snapshot() {
    const pins = Array<PinSnap>(PINS.length).fill(null);
    for (const pin of livePins) pins[pin.index] = [pin.x, pin.y, pin.tilt];
    frames.push({ ball: [ball.x, ball.y, spin], pins });
  }
  if (record) snapshot();

  for (let step = 1; step <= 720; step++) {
    if (!offLane && !touched && ball.y > HEAD * 2 / 3) ball.vx += hook * HOOK_K * DT;
    ball.vx *= 1 - 0.03 * DT;
    ball.vy *= 1 - 0.03 * DT;
    for (const pin of livePins) {
      const speed = Math.sqrt(pin.vx * pin.vx + pin.vy * pin.vy);
      const factor = speed > PIN_DRAG * DT ? (speed - PIN_DRAG * DT) / speed : 0;
      pin.vx *= factor;
      pin.vy *= factor;
    }

    const dx = ball.vx * DT, dy = ball.vy * DT;
    ball.x += dx;
    ball.y += dy;
    if (record) spin += Math.sqrt(dx * dx + dy * dy) / BALL;
    for (const pin of livePins) {
      pin.x += pin.vx * DT;
      pin.y += pin.vy * DT;
      checkFall(pin);
    }

    if (!offLane && (ball.x < 0 || ball.x > W)) {
      offLane = true;
      gutter = !touched;
      ball.x = ball.x < 0 ? -8 : W + 8;
      ball.vx = 0;
    }
    if (!offLane) {
      for (const pin of livePins) {
        if (collide(ball, pin)) {
          touched = true;
          checkFall(pin);
        }
      }
    }
    for (let i = 0; i < livePins.length; i++) {
      for (let j = i + 1; j < livePins.length; j++) {
        const a = livePins[i], b = livePins[j];
        if (collide(a, b)) {
          checkFall(a);
          checkFall(b);
        }
      }
    }

    const last = step === 720 || (ball.y > END + BALL && livePins.every((pin) => pin.vx === 0 && pin.vy === 0));
    if (record && (step % 2 === 0 || last)) snapshot();
    if (last) break;
  }

  const down = gutter ? [] : livePins.filter((pin) => pin.tilt !== 0).map((pin) => pin.index);
  return { down, gutter, frames };
}

export type Frames = 5 | 10;
export interface State {
  frames: Frames;
  rolls: [number[], number[]];
  turn: Side;
  standing: boolean[];
  over: boolean;
  winner: Side | null;
}

const rack = () => PINS.map(() => true);

export function init(frames: Frames): State {
  return { frames, rolls: [[], []], turn: 0, standing: rack(), over: false, winner: null };
}

function frameSize(rolls: number[], start: number, final: boolean): number {
  const first = rolls[start], second = rolls[start + 1];
  if (!final) return first === 10 ? 1 : 2;
  return first === 10 || first + second === 10 ? 3 : 2;
}

export function frameOf(rolls: number[], frames: Frames): { frame: number; ball: number; done: boolean } {
  let start = 0;
  for (let frame = 0; frame < frames; frame++) {
    const size = frameSize(rolls, start, frame === frames - 1);
    if (start + size > rolls.length) return { frame, ball: rolls.length - start, done: false };
    start += size;
  }
  return { frame: frames, ball: 0, done: true };
}

export function frameScores(rolls: number[], frames: Frames): (number | null)[] {
  const scores = Array<number | null>(frames).fill(null);
  let start = 0, sum = 0;
  for (let frame = 0; frame < frames; frame++) {
    const final = frame === frames - 1;
    const size = frameSize(rolls, start, final);
    let withBonus = size;
    if (!final) {
      if (size === 1) withBonus += 2;
      else if (rolls[start] + rolls[start + 1] === 10) withBonus++;
    }
    if (start + withBonus > rolls.length) break;
    for (let i = start; i < start + withBonus; i++) sum += rolls[i];
    scores[frame] = sum;
    start += size;
  }
  return scores;
}

export function marks(rolls: number[], frames: Frames): string[][] {
  const symbol = (pins: number | undefined) =>
    pins === undefined ? '' : pins === 0 ? '-' : pins === 10 ? 'X' : String(pins);

  let start = 0;
  return Array.from({ length: frames }, (_, frame) => {
    const final = frame === frames - 1;
    const size = frameSize(rolls, start, final);
    const [first, second, third] = rolls.slice(start, start + size);
    start += size;
    if (!final && first === 10) return ['', 'X'];

    const secondMark = first !== 10 && first + second === 10 ? '/' : symbol(second);
    if (!final) return [symbol(first), secondMark];
    const thirdMark = first === 10 && second !== 10 && second + third === 10 ? '/' : symbol(third);
    return [symbol(first), secondMark, thirdMark];
  });
}

export function total(rolls: number[], frames: Frames): number {
  return frameScores(rolls, frames).reduce<number>((last, score) => score ?? last, 0);
}

export function roll(s: State, t: Throw, record = true): { s: State; result: Shot } {
  const result = throwBall(s.standing, t, record);
  const rolls: State['rolls'] = [...s.rolls];
  const before = frameOf(rolls[s.turn], s.frames);
  const pins = result.down.length;
  const current = [...rolls[s.turn], pins];
  rolls[s.turn] = current;
  const after = frameOf(current, s.frames);
  const frameDone = after.frame !== before.frame;
  const first = current.at(-2) ?? 0;
  const spare = before.ball === 1 && first !== 10 && first + pins === 10;
  const standing = frameDone || pins === 10 || spare
    ? rack()
    : s.standing.map((up, index) => up && !result.down.includes(index));
  const turn: Side = frameDone ? (s.turn === 0 ? 1 : 0) : s.turn;
  const over = s.turn === 1 && after.done;
  let winner: Side | null = null;
  if (over) {
    const a = total(rolls[0], s.frames), b = total(rolls[1], s.frames);
    if (a !== b) winner = a > b ? 0 : 1;
  }
  return { s: { frames: s.frames, rolls, turn, standing, over, winner }, result };
}

const CPU = {
  easy: { tries: 8, x: 10, angle: 2, power: 0.2 },
  normal: { tries: 16, x: 5, angle: 1, power: 0.1 },
  hard: { tries: 32, x: 2, angle: 1, power: 0.05 },
};

const POCKETS: Throw[] = [
  { x: 58, angle: 0, hook: 0, power: 1 },
  { x: W - 58, angle: 0, hook: 0, power: 1 },
];

export function cpuThrow(s: State, rng: Rng, level: Level): Throw {
  const config = CPU[level];
  const pockets = frameOf(s.rolls[s.turn], s.frames).ball === 0 ? POCKETS : [];
  let best: Throw | undefined;
  let high = -1;
  for (let i = 0; i < config.tries; i++) {
    const candidate = pockets[i] ?? {
      x: BALL + Math.round(rng() * (W - 2 * BALL)),
      angle: Math.round(rng() * 16 - 8),
      hook: level === 'easy' ? 0 : Math.round(rng() * 6 - 3),
      power: 0.5 + rng() * 0.5,
    };
    const pins = throwBall(s.standing, candidate, false).down.length;
    if (pins > high) {
      best = candidate;
      high = pins;
    }
  }

  // 모든 난이도에서 후보가 적어도 하나 있다.
  const t = best!;
  const jitter = (span: number) => (rng() * 2 - 1) * span;
  const x = t.x + Math.round(jitter(config.x));
  const angleDelta = level === 'hard'
    ? (rng() < 0.3 ? (rng() < 0.5 ? -1 : 1) : 0)
    : Math.round(jitter(config.angle));
  return normThrow({ x, angle: t.angle + angleDelta, hook: t.hook, power: t.power + jitter(config.power) });
}
