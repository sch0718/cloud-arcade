// 숫자 야구: 1~9 중 서로 다른 세 자리 숫자를 숨기고, 상대 숫자를 먼저 맞히면 이긴다.
import type { Side } from '../../app/types';
import { randInt, type Rng } from '../../core/random';

export const LEN = 3;

export interface Try {
  g: string;
  s: number;
  b: number;
}

export interface State {
  /** 각자 숨긴 숫자(아직 안 정했으면 null) */
  secrets: [string | null, string | null];
  /** 각자 상대 숫자를 맞히려고 부른 기록 */
  tries: [Try[], Try[]];
  turn: Side;
  /** 먼저 둔 1P가 맞혔을 때: 2P에게 마지막 한 번 */
  lastChance: boolean;
  over: boolean;
  /** 이긴 쪽, 비기면 null */
  winner: Side | null;
}

export function init(): State {
  return { secrets: [null, null], tries: [[], []], turn: 0, lastChance: false, over: false, winner: null };
}

export function valid(code: string): boolean {
  return new RegExp(`^[1-9]{${LEN}}$`).test(code) && new Set(code).size === LEN;
}

export function judge(secret: string, guess: string): { s: number; b: number } {
  let s = 0;
  let b = 0;
  for (let i = 0; i < LEN; i++) {
    if (guess[i] === secret[i]) s++;
    else if (secret.includes(guess[i])) b++;
  }
  return { s, b };
}

export function setSecret(st: State, side: Side, code: string): State {
  if (!valid(code) || st.secrets[side]) return st;
  const secrets: State['secrets'] = [...st.secrets];
  secrets[side] = code;
  return { ...st, secrets };
}

export const ready = (st: State) => st.secrets[0] !== null && st.secrets[1] !== null;

/** 지금 차례인 사람이 상대 숫자를 부른다 */
export function guess(st: State, code: string): State {
  if (st.over || !ready(st) || !valid(code)) return st;
  const me = st.turn;
  const op = (1 - me) as Side;
  const t = { g: code, ...judge(st.secrets[op]!, code) };
  const tries: State['tries'] = [[...st.tries[0]], [...st.tries[1]]];
  tries[me].push(t);
  const hit = t.s === LEN;
  if (me === 0) {
    // 1P가 맞혀도 2P에게 같은 횟수의 기회를 준다
    return { ...st, tries, turn: 1, lastChance: hit };
  }
  if (st.lastChance) return { ...st, tries, over: true, winner: hit ? null : 0 };
  if (hit) return { ...st, tries, over: true, winner: 1 };
  return { ...st, tries, turn: 0 };
}

let ALL: string[] | null = null;
export function allCodes(): string[] {
  if (!ALL) {
    ALL = [];
    for (let n = 123; n <= 987; n++) if (valid(String(n))) ALL.push(String(n));
  }
  return ALL;
}

export function randomCode(rng: Rng): string {
  const all = allCodes();
  return all[randInt(rng, all.length)];
}

/** CPU: 지금까지 결과와 어긋나지 않는 숫자 중 하나를 고른다 */
export function cpuGuess(tries: Try[], rng: Rng): string {
  const ok = allCodes().filter((c) => tries.every((t) => {
    const r = judge(c, t.g);
    return r.s === t.s && r.b === t.b;
  }));
  const pool = ok.length ? ok : allCodes();
  return pool[randInt(rng, pool.length)];
}
