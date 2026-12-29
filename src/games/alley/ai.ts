// CPU: 두 사람의 남은 걸음 차이를 보고 고른다. 담장은 상대의 가장 짧은 길을 끊는 자리만 살핀다.
import type { Side } from '../../app/types';
import type { Level } from '../field';
import { apply, col, dist, path, row, S, steps, wallBan, type Act, type Dir, type State } from './rules';

function score(s: State, me: Side): number {
  const foe = (1 - me) as Side;
  if (s.over) return s.win === me ? 10000 - s.moves : s.win === foe ? -10000 + s.moves : 0;
  // 지금 둘 차례인 쪽이 반걸음 앞선다
  // 담장 한 개는 한 걸음 반쯤으로 친다(CPU끼리 견줘 고른 값)
  return (dist(s, foe) - dist(s, me)) * 10 + (s.turn === me ? 5 : -5) + (s.left[me] - s.left[foe]) * 14;
}

/** 상대 길의 이웃한 두 칸 사이를 막는 담장들 */
function cuts(s: State): Act[] {
  if (!s.left[s.turn]) return [];
  const foe = (1 - s.turn) as Side;
  const p = path(s.walls, s.pos[foe], foe)!;
  const out: Act[] = [];
  const seen = new Set<string>();
  for (let k = 1; k < p.length; k++) {
    const [a, b] = [Math.min(p[k - 1], p[k]), Math.max(p[k - 1], p[k])];
    const d: Dir = row(a) === row(b) ? 'v' : 'h';
    const spots = d === 'h' ? [[row(a), col(a)], [row(a), col(a) - 1]] : [[row(a), col(a)], [row(a) - 1, col(a)]];
    for (const [r, c] of spots) {
      if (r < 0 || r >= S || c < 0 || c >= S) continue;
      const at = r * S + c;
      if (seen.has(d + at) || wallBan(s, d, at)) continue;
      seen.add(d + at);
      out.push({ k: 'wall', d, at });
    }
  }
  return out;
}

const moves = (s: State): Act[] => [...steps(s).map((to): Act => ({ k: 'go', to })), ...cuts(s)];

/** 상대가 가장 좋은 수로 답했을 때의 값 */
function afterReply(s: State, me: Side, floor: number): number {
  if (s.over) return score(s, me);
  let low = Infinity;
  for (const a of moves(s)) {
    low = Math.min(low, score(apply(s, a), me));
    if (low < floor) break;
  }
  return low;
}

export function choose(s: State, level: Level = 'normal', rng: () => number = Math.random): Act {
  const me = s.turn;
  const pool = moves(s);
  // 쉬움은 상대의 답을 내다보지 않고, 보통은 가끔 놓친다
  const deep = level === 'hard' || (level === 'normal' && rng() < 0.6);
  const noise = level === 'hard' ? 2 : level === 'normal' ? 6 : 16;
  let best = pool[0];
  let top = -Infinity;
  for (const a of pool) {
    const n = apply(s, a);
    const v = (deep ? afterReply(n, me, top - noise) : score(n, me)) + rng() * noise;
    if (v > top) {
      top = v;
      best = a;
    }
  }
  return best;
}
