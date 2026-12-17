// 동물 군단 줄 싸움 시뮬레이션(화면 없음). 고정 시간 간격으로 step을 부른다.
import type { Side } from '../../app/types';
import type { CharId } from '../../data/characters';
import { makeRng, type Rng } from '../../core/random';

export const WORLD = 1000;
export const BASE_X: [number, number] = [50, 950];
export const BASE_HP = 2800;
export const SPECIAL_FULL = 100;

export interface UnitType {
  char: CharId;
  name: string;
  role: string;
  cost: number;
  hp: number;
  atk: number;
  range: number;
  speed: number;
  /** 공격 간격(초) */
  cd: number;
  /** 다시 부를 수 있을 때까지(초) */
  cool: number;
  splash?: number;
  heal?: number;
}

export const UNITS: UnitType[] = [
  { char: 'hamster', name: '콩이', role: '빠른 돌격', cost: 50, hp: 90, atk: 9, range: 22, speed: 75, cd: 0.6, cool: 1.5 },
  { char: 'bear', name: '곰도리', role: '든든한 방패', cost: 90, hp: 420, atk: 10, range: 24, speed: 26, cd: 1.1, cool: 3 },
  { char: 'penguin', name: '펭구', role: '눈덩이 던지기', cost: 110, hp: 95, atk: 24, range: 170, speed: 32, cd: 1.5, cool: 3 },
  { char: 'bunny', name: '솜이', role: '친구 치료', cost: 130, hp: 110, atk: 4, range: 110, speed: 34, cd: 1.6, cool: 6, heal: 22 },
  { char: 'fox', name: '단풍', role: '불꽃 광역', cost: 160, hp: 150, atk: 26, range: 70, speed: 36, cd: 1.9, cool: 5, splash: 60 },
  { char: 'cat', name: '모찌 대장', role: '거대한 한 방', cost: 320, hp: 900, atk: 80, range: 40, speed: 20, cd: 2.2, cool: 12 },
];

export interface Unit {
  id: number;
  side: Side;
  type: number;
  x: number;
  hp: number;
  /** 다음 공격까지(초) */
  wait: number;
  /** 화면용: 마지막 공격 시각 */
  hitAt: number;
  lane: number;
}

export interface Fx {
  kind: 'hit' | 'heal' | 'boom' | 'special' | 'shot';
  x: number;
  to?: number;
  side: Side;
  at: number;
}

export interface Sim {
  t: number;
  units: Unit[];
  base: [number, number];
  money: [number, number];
  cool: [number[], number[]];
  special: [number, number];
  nextId: number;
  fx: Fx[];
  winner: Side | null;
  rng: Rng;
}

export const INCOME = 14; // 초당 돈
export const MONEY_MAX = 999;
const SPECIAL_RATE = 2.2; // 초당 게이지
const SPECIAL_DMG = 140;
const SPECIAL_RANGE = 380;

export function create(seed = 1): Sim {
  return {
    t: 0,
    units: [],
    base: [BASE_HP, BASE_HP],
    money: [120, 120],
    cool: [UNITS.map(() => 0), UNITS.map(() => 0)],
    special: [0, 0],
    nextId: 1,
    fx: [],
    winner: null,
    rng: makeRng(seed),
  };
}

export function canSummon(s: Sim, side: Side, type: number): boolean {
  return s.winner === null && s.money[side] >= UNITS[type].cost && s.cool[side][type] <= 0;
}

export function summon(s: Sim, side: Side, type: number): boolean {
  if (!canSummon(s, side, type)) return false;
  const u = UNITS[type];
  s.money[side] -= u.cost;
  s.cool[side][type] = u.cool;
  s.units.push({
    id: s.nextId++,
    side,
    type,
    x: BASE_X[side] + (side === 0 ? 30 : -30),
    hp: u.hp,
    wait: 0.3,
    hitAt: -9,
    lane: Math.floor(s.rng() * 3),
  });
  return true;
}

export function canSpecial(s: Sim, side: Side): boolean {
  return s.winner === null && s.special[side] >= SPECIAL_FULL;
}

/** 필살기: 내 성에서 가까운 적부터 일정 거리 안 모두에게 피해 */
export function special(s: Sim, side: Side): boolean {
  if (!canSpecial(s, side)) return false;
  s.special[side] = 0;
  const from = BASE_X[side];
  for (const u of s.units) {
    if (u.side !== side && Math.abs(u.x - from) <= SPECIAL_RANGE) {
      u.hp -= SPECIAL_DMG;
      u.x += side === 0 ? 30 : -30; // 밀어내기
    }
  }
  s.fx.push({ kind: 'special', x: from, side, at: s.t });
  return true;
}

const dir = (side: Side) => (side === 0 ? 1 : -1);

export function step(s: Sim, dt: number): void {
  if (s.winner !== null) return;
  s.t += dt;
  for (const side of [0, 1] as Side[]) {
    s.money[side] = Math.min(MONEY_MAX, s.money[side] + INCOME * dt);
    s.special[side] = Math.min(SPECIAL_FULL, s.special[side] + SPECIAL_RATE * dt);
    s.cool[side] = s.cool[side].map((c) => Math.max(0, c - dt));
  }

  for (const u of s.units) {
    if (u.hp <= 0) continue;
    const T = UNITS[u.type];
    u.wait -= dt;
    // 가장 가까운 적(앞쪽)
    let target: Unit | null = null;
    let best = Infinity;
    for (const e of s.units) {
      if (e.side === u.side || e.hp <= 0) continue;
      const d = (e.x - u.x) * dir(u.side);
      if (d >= -10 && d < best) {
        best = d;
        target = e;
      }
    }
    const baseD = (BASE_X[1 - u.side] - u.x) * dir(u.side);

    if (T.heal) {
      // 치료사: 사거리 안 다친 친구를 치료, 앞에 적이 가까우면 멈춤
      const hurt = s.units.find(
        (f) => f.side === u.side && f !== u && f.hp > 0 && f.hp < UNITS[f.type].hp && Math.abs(f.x - u.x) <= T.range,
      );
      if (hurt && u.wait <= 0) {
        hurt.hp = Math.min(UNITS[hurt.type].hp, hurt.hp + T.heal);
        u.wait = T.cd;
        u.hitAt = s.t;
        s.fx.push({ kind: 'heal', x: hurt.x, side: u.side, at: s.t });
      }
    }

    const inRange = (target && best <= T.range) || baseD <= T.range;
    if (!inRange) {
      u.x += T.speed * dt * dir(u.side);
      continue;
    }
    if (u.wait > 0 || T.heal) continue;
    u.wait = T.cd;
    u.hitAt = s.t;
    if (target && best <= T.range) {
      if (T.range > 100) s.fx.push({ kind: 'shot', x: u.x, to: target.x, side: u.side, at: s.t });
      if (T.splash) {
        for (const e of s.units) {
          if (e.side !== u.side && Math.abs(e.x - target.x) <= T.splash) e.hp -= T.atk;
        }
        s.fx.push({ kind: 'boom', x: target.x, side: u.side, at: s.t });
      } else {
        target.hp -= T.atk;
        s.fx.push({ kind: 'hit', x: target.x, side: u.side, at: s.t });
      }
    } else {
      const other = (1 - u.side) as Side;
      s.base[other] -= T.atk;
      s.fx.push({ kind: 'hit', x: BASE_X[other], side: u.side, at: s.t });
    }
  }

  // 쓰러진 유닛: 상대에게 값의 40%
  for (const u of s.units) {
    if (u.hp <= 0) {
      const other = (1 - u.side) as Side;
      s.money[other] = Math.min(MONEY_MAX, s.money[other] + UNITS[u.type].cost * 0.4);
    }
  }
  s.units = s.units.filter((u) => u.hp > 0);
  s.fx = s.fx.filter((f) => s.t - f.at < 1);

  if (s.base[0] <= 0) s.winner = 1;
  else if (s.base[1] <= 0) s.winner = 0;
}
