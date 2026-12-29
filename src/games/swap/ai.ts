// CPU: 지금 보이는 판만 보고 고른다(다음에 떨어질 간식은 모른다).
import type { Level } from '../field';
import { legal, value, type Board } from './rules';

/** 한 수를 두고 다음 수까지 쉬는 시간(초) */
export const THINK: Record<Level, number> = { easy: 3.4, normal: 2.1, hard: 1.2 };
/** 바꿀 곳 중 몇 개를 찾아내 견주는지 */
const LOOK: Record<Level, number> = { easy: 1, normal: 3, hard: 99 };

export function choose(b: Board, level: Level, rng: () => number = Math.random): [number, number] | null {
  const pool = legal(b);
  let best: [number, number] | null = null;
  let top = -1;
  for (let k = 0; k < LOOK[level] && pool.length; k++) {
    const m = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const v = value(b, ...m);
    if (v > top) {
      top = v;
      best = m;
    }
  }
  return best;
}
