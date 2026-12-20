// 빈칸마다 「내가 두면 얼마나 좋은지 + 상대가 두면 얼마나 위험한지」를 줄 모양으로 점수 매긴다.
// 바로 이기는 자리와 상대가 바로 이기는 자리는 먼저 본다. 금수 자리는 두지도, 막지도 않는다.
import type { Side } from '../../app/types';
import { at, DIRS, forbidden, N, winLine, type State } from './rules';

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

/** side가 i에 두면 바로 이기나 */
function winsAt(s: State, i: number, side: Side): boolean {
  if (s.board[i] !== null || forbidden(s, i, side)) return false;
  const b = s.board.slice();
  b[i] = side;
  return winLine(b, i, side, s).length > 0;
}

/** 돌 가까이(2칸 안) 빈칸 */
function nearby(s: State): number[] {
  const out: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (s.board[i] !== null) continue;
    const x = i % N;
    const y = Math.floor(i / N);
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++)
      for (let dx = -2; dx <= 2 && !near; dx++) {
        const c = at(s.board, x + dx, y + dy);
        if (c === 0 || c === 1) near = true;
      }
    if (near) out.push(i);
  }
  return out;
}

export type Why = 'open' | 'win' | 'block' | 'think';

/** 둘 자리와 그렇게 고른 까닭 */
export function plan(s: State, rng: () => number = Math.random): { move: number; why: Why } {
  const me = s.turn;
  const foe: Side = me === 0 ? 1 : 0;
  const center = Math.floor(N / 2) * N + Math.floor(N / 2);
  if (s.moves === 0) return { move: center, why: 'open' };
  const cand = nearby(s).filter((i) => !forbidden(s, i, me));
  if (cand.length === 0) {
    // 가까이 둘 곳이 없으면 아무 데나
    const any = s.board.findIndex((c, i) => c === null && !forbidden(s, i, me));
    return { move: any, why: 'think' };
  }
  const win = cand.find((i) => winsAt(s, i, me));
  if (win !== undefined) return { move: win, why: 'win' };
  const block = cand.find((i) => winsAt(s, i, foe));
  if (block !== undefined) return { move: block, why: 'block' };
  let best = -1;
  let pick = cand[0];
  for (const i of cand) {
    // 상대가 못 두는 금수 자리는 막을 필요가 없다
    const danger = forbidden(s, i, foe) ? 0 : lineScore(s.board, i, foe);
    const v = lineScore(s.board, i, me) * 1.1 + danger + rng() * 20;
    if (v > best) {
      best = v;
      pick = i;
    }
  }
  return { move: pick, why: s.moves < 3 ? 'open' : 'think' };
}

export function choose(s: State, rng: () => number = Math.random): number {
  return plan(s, rng).move;
}

/**
 * 사람처럼 생각하는 시간(ms). 첫 몇 수와 뻔한 수(이기기·막기)는 빨리,
 * 판이 복잡해질수록 조금 더 오래 고민한다.
 */
export function thinkMs(s: State, why: Why, rng: () => number = Math.random): number {
  const r = rng();
  if (why === 'open') return 900 + r * 900;
  if (why === 'win' || why === 'block') return 1000 + r * 1000;
  const busy = Math.min(s.moves, 40) / 40;
  return 1600 + busy * 1200 + r * 1800;
}
