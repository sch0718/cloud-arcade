// 빈칸마다 「내가 두면 얼마나 좋은지 + 상대가 두면 얼마나 위험한지」를 줄 모양으로 점수 매긴다.
import type { Side } from '../../app/types';
import { at, DIRS, isDoubleThree, N, type State } from './rules';

function lineScore(board: State['board'], i: number, side: Side): number {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  let total = 0;
  for (const [dx, dy] of DIRS) {
    let len = 1;
    let open = 0;
    for (const sgn of [1, -1]) {
      let x = x0 + dx * sgn;
      let y = y0 + dy * sgn;
      while (at(board, x, y) === side) {
        len++;
        x += dx * sgn;
        y += dy * sgn;
      }
      if (at(board, x, y) === null) open++;
    }
    if (len >= 5) total += 1_000_000;
    else if (len === 4) total += open === 2 ? 100_000 : open === 1 ? 12_000 : 0;
    else if (len === 3) total += open === 2 ? 8_000 : open === 1 ? 600 : 0;
    else if (len === 2) total += open === 2 ? 400 : open === 1 ? 50 : 0;
    else total += open * 5;
  }
  return total;
}

export function choose(s: State, rng: () => number = Math.random): number {
  const me = s.turn;
  const foe: Side = me === 0 ? 1 : 0;
  if (s.moves === 0) return Math.floor(N / 2) * N + Math.floor(N / 2);
  let best = -1;
  let pick = -1;
  for (let i = 0; i < N * N; i++) {
    if (s.board[i] !== null || isDoubleThree(s.board, i, me)) continue;
    // 돌 가까이(2칸 안)만 본다
    const x = i % N;
    const y = Math.floor(i / N);
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++)
      for (let dx = -2; dx <= 2 && !near; dx++) {
        const c = at(s.board, x + dx, y + dy);
        if (c === 0 || c === 1) near = true;
      }
    if (!near) continue;
    const v = lineScore(s.board, i, me) * 1.1 + lineScore(s.board, i, foe) + rng() * 20;
    if (v > best) {
      best = v;
      pick = i;
    }
  }
  return pick;
}
