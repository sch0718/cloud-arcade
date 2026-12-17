// 위치 가중치 + 2수 앞 읽기.
import type { Side } from '../../app/types';
import { apply, count, legal, type State } from './rules';

const W = [
  120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5,
  -5, 3, 3, 3, 3, -5, 5, 5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5,
  -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120,
];

function score(s: State, me: Side): number {
  if (s.over) {
    const [a, b] = count(s);
    const d = me === 0 ? a - b : b - a;
    return d * 1000;
  }
  let v = 0;
  s.board.forEach((c, i) => {
    if (c === me) v += W[i];
    else if (c !== null) v -= W[i];
  });
  const mob = legal(s).length;
  v += (s.turn === me ? 1 : -1) * mob * 4;
  return v;
}

function search(s: State, me: Side, depth: number): number {
  if (depth === 0 || s.over) return score(s, me);
  const moves = legal(s);
  const vals = moves.map((m) => search(apply(s, m), me, depth - 1));
  return s.turn === me ? Math.max(...vals) : Math.min(...vals);
}

export function choose(s: State, rng: () => number = Math.random): number {
  const me = s.turn;
  const moves = legal(s);
  let best = -Infinity;
  let picks: number[] = [];
  for (const m of moves) {
    const v = search(apply(s, m), me, 2) + rng() * 3;
    if (v > best) {
      best = v;
      picks = [m];
    } else if (v === best) picks.push(m);
  }
  return picks[0];
}
