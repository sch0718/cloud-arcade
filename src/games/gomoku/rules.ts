// 마카롱 오목. 15x15. 금수(33·44·장목)·승리 조건은 판마다 고른 규칙(Rules)을 따른다.
// 렌주처럼 금수를 먼저 두는 사람에게만 걸 수도 있고, 둘 다에게 걸 수도 있다.
import type { Side } from '../../app/types';

export const N = 15;
export type Cell = Side | null;

/** 여섯 개 이상 한 줄(장목)을 어떻게 볼지 */
export type Long = 'win' | 'nowin' | 'ban';

export interface Rules {
  /** 열린 삼 두 줄을 한 번에(33) 못 둔다 */
  ban33: boolean;
  /** 넷 두 줄을 한 번에(44) 못 둔다 */
  ban44: boolean;
  /** 장목: 이긴다 / 이기지 않는다(둘 수는 있음) / 못 둔다 */
  long: Long;
  /** 위 세 가지를 누구에게 거나: 둘 다, 또는 먼저 두는 사람만(렌주) */
  who: 'both' | 'first';
  /** 양 끝이 모두 상대 돌로 막힌 다섯은 이기지 않는다(카로). 장목은 예외 */
  caro: boolean;
}

export type PresetId = 'basic' | 'korean' | 'free' | 'gomoku' | 'renju' | 'caro';

export const PRESETS: { id: PresetId; name: string; desc: string; rules: Rules }[] = [
  {
    id: 'basic',
    name: '기본',
    desc: '둘 다 33 금지, 44·43은 돼요. 여섯 개 이상도 이겨요.',
    rules: { ban33: true, ban44: false, long: 'win', who: 'both', caro: false },
  },
  {
    id: 'korean',
    name: '동네 오목',
    desc: '둘 다 33 금지, 44·43은 돼요. 딱 다섯만 이기고 여섯 개 이상은 승리가 아니에요.',
    rules: { ban33: true, ban44: false, long: 'nowin', who: 'both', caro: false },
  },
  {
    id: 'free',
    name: '자유룰',
    desc: '금수 없이 다섯 개 이상이면 이겨요.',
    rules: { ban33: false, ban44: false, long: 'win', who: 'both', caro: false },
  },
  {
    id: 'gomoku',
    name: '고모쿠',
    desc: '금수 없이 딱 다섯만 이겨요. 여섯 개 이상은 승리가 아니에요.',
    rules: { ban33: false, ban44: false, long: 'nowin', who: 'both', caro: false },
  },
  {
    id: 'renju',
    name: '렌주룰',
    desc: '먼저 두는 사람만 33·44·장목을 못 둬요(43은 돼요). 나중 사람은 제한이 없고 장목도 이겨요.',
    rules: { ban33: true, ban44: true, long: 'ban', who: 'first', caro: false },
  },
  {
    id: 'caro',
    name: '카로',
    desc: '금수는 없지만, 양 끝이 상대 돌로 막힌 다섯은 이기지 않아요. 여섯 개 이상은 이겨요.',
    rules: { ban33: false, ban44: false, long: 'win', who: 'both', caro: true },
  },
];

export const DEFAULT_RULES: Rules = PRESETS[0].rules;

export function sameRules(a: Rules, b: Rules): boolean {
  return a.ban33 === b.ban33 && a.ban44 === b.ban44 && a.long === b.long && a.who === b.who && a.caro === b.caro;
}

/** 규칙에 맞는 묶음 이름(없으면 null = 직접 고름) */
export function presetOf(r: Rules): PresetId | null {
  return PRESETS.find((p) => sameRules(p.rules, r))?.id ?? null;
}

/** 규칙 한 줄 요약 */
export function describe(r: Rules): string {
  const bans = [r.ban33 && '33', r.ban44 && '44', r.long === 'ban' && '장목'].filter(Boolean).join('·');
  const parts = [bans ? `${bans} 금지${r.who === 'first' ? '(먼저 두는 사람만)' : ''}` : '금수 없음'];
  if (r.long === 'nowin') parts.push(`딱 다섯만 승리${r.who === 'first' ? '(먼저 두는 사람)' : ''}`);
  if (r.caro) parts.push('양 끝 막힌 다섯은 무효');
  return parts.join(' · ');
}

export interface State {
  board: Cell[];
  turn: Side;
  /** 이 판에 먼저 둔 쪽 */
  first: Side;
  rules: Rules;
  over: boolean;
  win: Side | null;
  line: number[];
  last: number | null;
  moves: number;
}

export const DIRS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function init(rules: Rules = DEFAULT_RULES, first: Side = 0): State {
  return {
    board: Array(N * N).fill(null),
    turn: first,
    first,
    rules: { ...rules },
    over: false,
    win: null,
    line: [],
    last: null,
    moves: 0,
  };
}

/** 저장해 둔 판이 지금 모양인지(규칙이 없던 예전 판은 버린다) */
export function isState(v: unknown): v is State {
  const s = v as State;
  return !!s && Array.isArray(s.board) && s.board.length === N * N && !!s.rules && (s.first === 0 || s.first === 1);
}

export function at(board: Cell[], x: number, y: number): Cell | undefined {
  if (x < 0 || y < 0 || x >= N || y >= N) return undefined;
  return board[y * N + x];
}

/** 이 사람에게 금수·장목 규칙이 걸리나 */
export function restricted(r: Rules, first: Side, side: Side): boolean {
  return r.who === 'both' || side === first;
}

/** 금수와 승리 조건 판단에 필요한 것만 */
interface Ctx {
  rules: Rules;
  first: Side;
}

/** i를 지나는 (dx,dy) 방향 side의 이어진 줄 */
function run(board: Cell[], i: number, side: Side, dx: number, dy: number): number[] {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  const cells = [i];
  for (const sgn of [1, -1]) {
    let x = x0 + dx * sgn;
    let y = y0 + dy * sgn;
    while (at(board, x, y) === side) {
      cells.push(y * N + x);
      x += dx * sgn;
      y += dy * sgn;
    }
  }
  return cells;
}

/** 줄 양 끝 바로 바깥 칸(판 밖이면 undefined) */
function ends(board: Cell[], cells: number[], dx: number, dy: number): [Cell | undefined, Cell | undefined] {
  const key = (k: number) => (k % N) * dx + Math.floor(k / N) * dy;
  let lo = cells[0];
  let hi = cells[0];
  for (const c of cells) {
    if (key(c) < key(lo)) lo = c;
    if (key(c) > key(hi)) hi = c;
  }
  return [at(board, (lo % N) - dx, Math.floor(lo / N) - dy), at(board, (hi % N) + dx, Math.floor(hi / N) + dy)];
}

/** 이 길이·양 끝이면 side가 이기는 줄인가 */
function winning(c: Ctx, side: Side, len: number, end: [Cell | undefined, Cell | undefined]): boolean {
  if (len < 5) return false;
  const strict = restricted(c.rules, c.first, side);
  if (len > 5) return !strict || c.rules.long === 'win';
  if (c.rules.caro) {
    const foe = side === 0 ? 1 : 0;
    if (end[0] === foe && end[1] === foe) return false;
  }
  return true;
}

/** 돌이 놓인 i에서 side가 이긴 줄(없으면 빈 배열) */
export function winLine(board: Cell[], i: number, side: Side, c: Ctx): number[] {
  for (const [dx, dy] of DIRS) {
    const cells = run(board, i, side, dx, dy);
    if (winning(c, side, cells.length, ends(board, cells, dx, dy))) return cells;
  }
  return [];
}

/** i를 지나는 side의 한 줄(가장 긴 것) */
export function lineThrough(board: Cell[], i: number, side: Side): number[] {
  let best: number[] = [];
  for (const [dx, dy] of DIRS) {
    const cells = run(board, i, side, dx, dy);
    if (cells.length > best.length) best = cells;
  }
  return best;
}

/** 돌이 놓인 i 방향 (dx,dy)에서, 한 수 더 두면 i를 품은 이기는 줄이 되는 빈칸 */
function fivePoints(b: Cell[], i: number, side: Side, dx: number, dy: number, c: Ctx): number[] {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  const out: number[] = [];
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const x = x0 + dx * k;
    const y = y0 + dy * k;
    if (at(b, x, y) !== null) continue;
    const j = y * N + x;
    b[j] = side;
    const cells = run(b, j, side, dx, dy);
    if (cells.includes(i) && winning(c, side, cells.length, ends(b, cells, dx, dy))) out.push(j);
    b[j] = null;
  }
  return out;
}

/** 줄 위 위치(가로·대각은 x, 세로는 y) */
const pos = (k: number, dx: number) => (dx !== 0 ? k % N : Math.floor(k / N));

/** 이 방향의 넷 개수. 열린 넷(.XXXX.)은 하나, 한 줄 안의 44(X.XXX.X 등)는 둘 */
function foursIn(b: Cell[], i: number, side: Side, dx: number, dy: number, c: Ctx): number {
  const p = fivePoints(b, i, side, dx, dy, c);
  // 두 자리가 다섯 칸 떨어져 있으면 같은 넷의 양 끝(열린 넷)
  if (p.length === 2 && Math.abs(pos(p[0], dx) - pos(p[1], dx)) === 5) return 1;
  return p.length;
}

/** 열린 넷(양 끝 둘 다 다섯이 되는 넷)이 이 방향에 있나 */
function straightFour(b: Cell[], i: number, side: Side, dx: number, dy: number, c: Ctx): boolean {
  const p = fivePoints(b, i, side, dx, dy, c);
  for (const a of p) for (const z of p) if (Math.abs(pos(a, dx) - pos(z, dx)) === 5) return true;
  return false;
}

/**
 * 돌이 놓인 i 방향에 열린 삼이 있나: 아직 넷은 아니고, 한 수 더 두면 열린 넷이 되며
 * 그 자리가 금수가 아니어야 한다(거짓금수는 세지 않음).
 */
function openThreeIn(b: Cell[], i: number, side: Side, dx: number, dy: number, c: Ctx, depth: number): boolean {
  if (fivePoints(b, i, side, dx, dy, c).length > 0) return false;
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const x = x0 + dx * k;
    const y = y0 + dy * k;
    if (at(b, x, y) !== null) continue;
    const j = y * N + x;
    b[j] = side;
    const ok = straightFour(b, i, side, dx, dy, c);
    b[j] = null;
    if (ok && (depth <= 0 || !forbiddenAt(b, j, side, c, depth - 1))) return true;
  }
  return false;
}

export type Ban = '33' | '44' | 'long';

function forbiddenAt(board: Cell[], i: number, side: Side, c: Ctx, depth: number): Ban | null {
  const r = c.rules;
  if (board[i] !== null || !restricted(r, c.first, side)) return null;
  if (!r.ban33 && !r.ban44 && r.long !== 'ban') return null;
  const b = board.slice();
  b[i] = side;
  // 이기는 다섯이 되면 무엇이 겹쳐도 둘 수 있다
  if (winLine(b, i, side, c).length) return null;
  if (r.long === 'ban' && lineThrough(b, i, side).length > 5) return 'long';
  if (r.ban44) {
    let n = 0;
    for (const [dx, dy] of DIRS) n += foursIn(b, i, side, dx, dy, c);
    if (n >= 2) return '44';
  }
  if (r.ban33) {
    let n = 0;
    for (const [dx, dy] of DIRS) if (openThreeIn(b, i, side, dx, dy, c, depth)) n++;
    if (n >= 2) return '33';
  }
  return null;
}

/** side가 i에 두면 금수인가(무엇 때문인지) */
export function forbidden(s: Pick<State, 'board' | 'rules' | 'first'>, i: number, side: Side): Ban | null {
  return forbiddenAt(s.board, i, side, s, 2);
}

/** 예전 이름: 33인가 */
export function isDoubleThree(board: Cell[], i: number, side: Side, rules: Rules = DEFAULT_RULES, first: Side = 0): boolean {
  return forbidden({ board, rules: { ...rules, ban44: false, long: rules.long === 'ban' ? 'nowin' : rules.long }, first }, i, side) === '33';
}

/** 지금 차례에 둘 곳이 하나라도 있나 */
export function hasMove(s: State): boolean {
  return !s.over && s.board.some((c, i) => c === null && !forbidden(s, i, s.turn));
}

export function legal(s: State): number[] {
  if (s.over) return [];
  const out: number[] = [];
  s.board.forEach((c, i) => c === null && !forbidden(s, i, s.turn) && out.push(i));
  return out;
}

/**
 * side가 아직 이길 수 있는 다섯 칸 자리가 있나.
 * 상대 돌이 없는 다섯 칸 중, 남은 수 안에 채울 수 있고 규칙상 승리가 되는 곳이 하나라도 있으면 된다.
 */
export function canStillWin(s: Pick<State, 'board' | 'rules' | 'first' | 'turn'>, side: Side): boolean {
  const { board, rules } = s;
  const foe = side === 0 ? 1 : 0;
  const empty = board.filter((c) => c === null).length;
  const myMoves = s.turn === side ? Math.ceil(empty / 2) : Math.floor(empty / 2);
  const exact = restricted(rules, s.first, side) && rules.long !== 'win';
  for (const [dx, dy] of DIRS) {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (at(board, x + dx * 4, y + dy * 4) === undefined) continue;
        let need = 0;
        let blocked = false;
        for (let k = 0; k < 5 && !blocked; k++) {
          const c = at(board, x + dx * k, y + dy * k);
          if (c === foe) blocked = true;
          else if (c === null) need++;
        }
        if (blocked || need > myMoves) continue;
        const before = at(board, x - dx, y - dy);
        const after = at(board, x + dx * 5, y + dy * 5);
        // 딱 다섯만 이기면, 바로 바깥에 내 돌이 있으면 여섯이 된다(장목이 이기는 쪽은 상관없음)
        if (exact && (before === side || after === side)) continue;
        if (rules.caro && before === foe && after === foe) continue;
        return true;
      }
  }
  return false;
}

export function apply(s: State, i: number): State {
  if (s.over || s.board[i] !== null || forbidden(s, i, s.turn)) return s;
  const board = s.board.slice();
  board[i] = s.turn;
  const moves = s.moves + 1;
  const line = winLine(board, i, s.turn, s);
  if (line.length) {
    return { ...s, board, over: true, win: s.turn, line, last: i, moves };
  }
  const next: State = { ...s, board, turn: s.turn === 0 ? 1 : 0, line: [], last: i, moves };
  // 판이 모자라 둘 다 더는 이길 수 없거나, 둘 곳이 없으면 비김
  if ((!canStillWin(next, 0) && !canStillWin(next, 1)) || !hasMove(next)) {
    return { ...next, over: true, win: null };
  }
  return next;
}

export function winner(s: State): Side | null | undefined {
  return s.over ? s.win : undefined;
}

/** 진 사람이 먼저: 이 자리에서 마지막으로 이긴 쪽의 상대가 먼저 둔다(첫 판은 1P, 비긴 판은 건너뜀) */
export function firstAfter(lastWinner: Side | undefined): Side {
  return lastWinner === 0 ? 1 : 0;
}
