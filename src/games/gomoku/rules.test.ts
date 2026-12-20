import { describe, expect, it } from 'vitest';
import { makeRng } from '../../core/random';
import { choose } from './ai';
import { plan, thinkMs } from './ai';
import {
  apply,
  canStillWin,
  firstAfter,
  forbidden,
  init,
  isDoubleThree,
  legal,
  N,
  PRESETS,
  presetOf,
  winner,
  type Cell,
  type PresetId,
  type Rules,
  type State,
} from './rules';

function playAll(moves: number[], rules?: Rules, first: 0 | 1 = 0): State {
  return moves.reduce((s, m) => apply(s, m), init(rules, first));
}

const R = (id: PresetId) => PRESETS.find((p) => p.id === id)!.rules;

/** 놓을 돌만 그대로 적은 판(모양 시험용). 차례는 side */
function board(stones: [number, number, 0 | 1][], rules: Rules, turn: 0 | 1 = 0, first: 0 | 1 = 0): State {
  const s = init(rules, first);
  for (const [x, y, c] of stones) s.board[y * N + x] = c;
  return { ...s, turn, moves: stones.length };
}

describe('마카롱 오목', () => {
  it('가로 다섯이면 이긴다', () => {
    // 1P: 0..4, 2P: 둘째 줄
    const s = playAll([0, N, 1, N + 1, 2, N + 2, 3, N + 3, 4]);
    expect(winner(s)).toBe(0);
    expect(s.line.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
  });

  it('대각 다섯이면 이긴다', () => {
    const d = (k: number) => k * N + k;
    const s = playAll([d(0), 14, d(1), 13, d(2), 12, d(3), 11, d(4)]);
    expect(winner(s)).toBe(0);
  });

  it('넷은 아직 아니다', () => {
    const s = playAll([0, N, 1, N + 1, 2, N + 2, 3]);
    expect(winner(s)).toBeUndefined();
  });

  it('CPU는 상대의 열린 넷을 막는다', () => {
    // 1P가 가운데 줄에 넷(5~8), 2P 차례
    const row = 7 * N;
    let s = playAll([row + 5, 0, row + 6, 2, row + 7, 4, row + 8]);
    expect(s.turn).toBe(1);
    const m = choose(s, makeRng(1));
    expect([row + 4, row + 9]).toContain(m);
    s = apply(s, m);
    expect(s.over).toBe(false);
  });

  const p = (x: number, y: number) => y * N + x;

  it('33은 둘 수 없다', () => {
    // 1P: 가로 (5,7)(6,7), 세로 (7,5)(7,6) → (7,7)이 33. 2P는 멀리
    const s = playAll([p(5, 7), p(0, 0), p(6, 7), p(0, 2), p(7, 5), p(0, 4), p(7, 6), p(0, 6)]);
    expect(s.turn).toBe(0);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(true);
    expect(legal(s)).not.toContain(p(7, 7));
    expect(apply(s, p(7, 7))).toBe(s);
  });

  it('열린 삼 하나는 괜찮고, 막힌 삼은 세지 않는다', () => {
    const s = playAll([p(5, 7), p(0, 0), p(6, 7), p(0, 2)]);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(false);
    // 세로 줄 한쪽이 2P에 막히면 열린 삼이 아니다
    const t = playAll([p(5, 7), p(7, 4), p(6, 7), p(0, 2), p(7, 5), p(0, 4), p(7, 6), p(0, 6)]);
    expect(isDoubleThree(t.board, p(7, 7), 0)).toBe(false);
  });

  it('다섯이 되는 수는 33이어도 둘 수 있다', () => {
    // 가로 넷 (3..6,7) + 세로 열린 둘 → (7,7)은 다섯
    const s = playAll([p(3, 7), p(0, 0), p(4, 7), p(0, 2), p(5, 7), p(0, 4), p(6, 7), p(0, 6), p(7, 5), p(0, 8), p(7, 6), p(0, 10)]);
    expect(isDoubleThree(s.board, p(7, 7), 0)).toBe(false);
    expect(winner(apply(s, p(7, 7)))).toBe(0);
  });

  it('43은 33이 아니다(열린 넷 + 열린 삼)', () => {
    // 가로 (4..6,7) + 세로 (7,5)(7,6) → (7,7)이면 가로 열린 넷, 세로 열린 삼
    const s = board([[4, 7, 0], [5, 7, 0], [6, 7, 0], [7, 5, 0], [7, 6, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1], [0, 8, 1]], R('basic'));
    expect(forbidden(s, p(7, 7), 0)).toBeNull();
    expect(legal(s)).toContain(p(7, 7));
    // 막힌 넷 + 열린 삼도 마찬가지
    const t = board([[3, 7, 1], [4, 7, 0], [5, 7, 0], [6, 7, 0], [7, 5, 0], [7, 6, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1]], R('basic'));
    expect(forbidden(t, p(7, 7), 0)).toBeNull();
  });

  it('띈 삼(X.XX)도 열린 삼으로 센다', () => {
    // 가로 (4,7)(6,7) + (7,7)에 두면 .X.XX. 열린 삼, 세로 (7,5)(7,6)
    const s = board([[4, 7, 0], [6, 7, 0], [7, 5, 0], [7, 6, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1]], R('basic'));
    expect(forbidden(s, p(7, 7), 0)).toBe('33');
  });

  it('44 금지는 고르면 걸리고, 기본 규칙에서는 된다', () => {
    // 가로 (4..6,7) 한쪽 막힘 + 세로 (7,4..6) 한쪽 막힘 → (7,7)은 넷 둘
    const st: [number, number, 0 | 1][] = [[3, 7, 1], [4, 7, 0], [5, 7, 0], [6, 7, 0], [7, 3, 1], [7, 4, 0], [7, 5, 0], [7, 6, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1]];
    expect(forbidden(board(st, R('basic')), p(7, 7), 0)).toBeNull();
    expect(forbidden(board(st, R('renju')), p(7, 7), 0)).toBe('44');
    // 한 줄 안의 44(X.XXX.X)도 44
    const line: [number, number, 0 | 1][] = [[2, 7, 0], [4, 7, 0], [6, 7, 0], [8, 7, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1]];
    expect(forbidden(board(line, R('renju')), p(5, 7), 0)).toBe('44');
  });

  it('렌주: 금수는 먼저 두는 사람만', () => {
    const st: [number, number, 0 | 1][] = [[5, 7, 1], [6, 7, 1], [7, 5, 1], [7, 6, 1], [0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0]];
    // 1P가 먼저 → 2P(1)는 33도 된다
    expect(forbidden(board(st, R('renju'), 1, 0), p(7, 7), 1)).toBeNull();
    // 2P가 먼저 → 2P가 금수
    expect(forbidden(board(st, R('renju'), 1, 1), p(7, 7), 1)).toBe('33');
  });

  const six: [number, number, 0 | 1][] = [[2, 7, 0], [3, 7, 0], [4, 7, 0], [6, 7, 0], [7, 7, 0], [0, 0, 1], [0, 2, 1], [0, 4, 1], [0, 6, 1], [0, 8, 1]];

  it('장목: 기본은 이기고, 동네 오목·고모쿠는 이기지 않는다', () => {
    expect(winner(apply(board(six, R('basic')), p(5, 7)))).toBe(0);
    for (const id of ['korean', 'gomoku'] as const) {
      const s = apply(board(six, R(id)), p(5, 7));
      expect(s.board[p(5, 7)]).toBe(0);
      expect(winner(s)).toBeUndefined();
    }
  });

  it('렌주: 먼저 두는 사람은 장목 금지, 나중 사람은 장목으로 이긴다', () => {
    expect(forbidden(board(six, R('renju'), 0, 0), p(5, 7), 0)).toBe('long');
    expect(winner(apply(board(six, R('renju'), 0, 1), p(5, 7)))).toBe(0);
  });

  it('카로: 양 끝이 상대 돌로 막힌 다섯은 이기지 않는다', () => {
    const st: [number, number, 0 | 1][] = [[2, 7, 1], [3, 7, 0], [4, 7, 0], [5, 7, 0], [6, 7, 0], [8, 7, 1], [0, 0, 1], [0, 2, 1], [0, 4, 1]];
    expect(winner(apply(board(st, R('caro')), p(7, 7)))).toBeUndefined();
    expect(winner(apply(board(st, R('free')), p(7, 7)))).toBe(0);
    // 한쪽만 막히면 이긴다
    const open = st.filter(([x]) => x !== 8);
    expect(winner(apply(board(open, R('caro')), p(7, 7)))).toBe(0);
  });

  it('규칙 묶음을 알아본다', () => {
    expect(presetOf(R('renju'))).toBe('renju');
    expect(presetOf({ ...R('basic'), caro: true })).toBeNull();
  });

  // 어느 방향으로도 같은 돌이 셋 이상 이어지지 않는 채우기
  const fill = (x: number, y: number) => (((x >> 1) + y) % 2) as 0 | 1;

  it('판이 모자라 아무도 이길 수 없으면 다 채우기 전에 비긴다', () => {
    const s = init(R('basic'));
    const empty = [p(0, 0), p(14, 14), p(7, 7), p(3, 11)];
    for (let i = 0; i < N * N; i++) s.board[i] = empty.includes(i) ? null : fill(i % N, Math.floor(i / N));
    const placed = s.board.filter((c) => c !== null).length;
    s.moves = placed;
    expect(canStillWin(s, 0)).toBe(false);
    expect(canStillWin(s, 1)).toBe(false);
    // 하나만 두어도 바로 비김(빈칸 3개 남음)
    const t = apply({ ...s, turn: fill(0, 0) }, p(0, 0));
    expect(t.over).toBe(true);
    expect(winner(t)).toBeNull();
    expect(t.board.filter((c) => c === null).length).toBe(3);
  });

  it('남은 수로 다섯을 못 채우면 이길 수 없다', () => {
    // 가로 한 줄만 비어 있고 나머지는 섞여 있는 판: 0이 다섯을 채우려면 다섯 수가 필요
    const b: Cell[] = Array(N * N).fill(null);
    for (let i = 0; i < N * N; i++) if (Math.floor(i / N) !== 7) b[i] = fill(i % N, Math.floor(i / N));
    const s: State = { ...init(R('free')), board: b, turn: 0 };
    expect(canStillWin(s, 0)).toBe(true);
    // 그 줄도 상대 돌로 네 칸마다 끊으면 아무도 못 이긴다
    for (const x of [0, 4, 8, 12]) b[p(x, 7)] = 1;
    for (const x of [2, 6, 10, 14]) b[p(x, 7)] = 0;
    expect(canStillWin({ ...s, board: b }, 0)).toBe(false);
    expect(canStillWin({ ...s, board: b }, 1)).toBe(false);
  });

  it('딱 다섯 규칙에서는 바깥에 내 돌이 붙은 자리는 다섯 자리가 아니다', () => {
    const b: Cell[] = Array(N * N).fill(null);
    for (let i = 0; i < N * N; i++) if (Math.floor(i / N) !== 7) b[i] = fill(i % N, Math.floor(i / N));
    // 7번 줄: 1 0 _ _ _ _ 0 1 0 1 0 1 0 1 0 → 상대 돌 없는 여섯 칸 양 끝이 내 돌이라, 어떤 다섯을 채워도 여섯이 된다
    const row = [1, 0, null, null, null, null, 0, 1, 0, 1, 0, 1, 0, 1, 0] as Cell[];
    row.forEach((c, x) => (b[p(x, 7)] = c));
    // 남은 수가 넉넉하도록 네 귀도 비운다(귀를 지나는 다섯 칸에는 상대 돌이 있다)
    for (const k of [p(0, 0), p(14, 0), p(0, 14), p(14, 14)]) b[k] = null;
    const s: State = { ...init(R('gomoku')), board: b, turn: 0 };
    expect(canStillWin(s, 0)).toBe(false);
    expect(canStillWin({ ...s, rules: R('free') }, 0)).toBe(true);
  });

  it('진 사람이 다음 판에 먼저 둔다', () => {
    expect(firstAfter(undefined)).toBe(0);
    expect(firstAfter(0)).toBe(1);
    expect(firstAfter(1)).toBe(0);
    const s = init(R('basic'), 1);
    expect(s.turn).toBe(1);
    expect(apply(s, p(7, 7)).board[p(7, 7)]).toBe(1);
  });

  it('CPU는 바로 이기는 자리를 먼저 보고, 생각하는 시간은 사람처럼 1초 안팎', () => {
    const s = playAll([p(3, 7), p(0, 0), p(4, 7), p(0, 2), p(5, 7), p(0, 4), p(6, 7), p(0, 6)]);
    const { move, why } = plan(s, makeRng(2));
    expect(why).toBe('win');
    expect([p(2, 7), p(7, 7)]).toContain(move);
    const rng = makeRng(3);
    for (let k = 0; k < 20; k++) {
      expect(thinkMs(s, 'block', rng)).toBeGreaterThanOrEqual(900);
      const t = thinkMs({ ...s, moves: 30 }, 'think', rng);
      expect(t).toBeGreaterThanOrEqual(1500);
      expect(t).toBeLessThanOrEqual(5000);
    }
  });

  it('CPU는 금수 자리를 두지 않는다', () => {
    const s = board([[5, 7, 0], [6, 7, 0], [7, 5, 0], [7, 6, 0], [3, 3, 1], [9, 9, 1], [3, 9, 1], [9, 3, 1]], R('basic'));
    for (let k = 0; k < 10; k++) expect(plan(s, makeRng(k)).move).not.toBe(p(7, 7));
  });
});
