// 맛집 짝 맞추기. 맞추면 한 번 더, 틀리면 'hide'로 덮고 차례가 넘어간다.
import type { Side } from '../../app/types';
import { makeRng, shuffle } from '../../core/random';

export interface State {
  /** 칸마다 카드 열쇠(같은 열쇠 두 장이 한 쌍) */
  cards: string[];
  /** 칸마다 맞춘 사람, 아직이면 -1 */
  owner: number[];
  /** 지금 펼친 칸(0~2장) */
  open: number[];
  turn: Side;
  scores: [number, number];
  over: boolean;
}

export type Action = { kind: 'flip'; i: number } | { kind: 'hide' };

export function init(keys: string[], seed: number): State {
  const cards = shuffle(makeRng(seed), [...keys, ...keys]);
  return { cards, owner: cards.map(() => -1), open: [], turn: 0, scores: [0, 0], over: false };
}

/** 두 장이 펼쳐졌는데 다른 그림이라 덮어야 하는 상태 */
export function mustHide(s: State): boolean {
  return s.open.length === 2;
}

export function canFlip(s: State, i: number): boolean {
  return !s.over && !mustHide(s) && s.owner[i] < 0 && !s.open.includes(i);
}

export function apply(s: State, a: Action): State {
  if (a.kind === 'hide') {
    if (!mustHide(s)) return s;
    return { ...s, open: [], turn: s.turn === 0 ? 1 : 0 };
  }
  if (!canFlip(s, a.i)) return s;
  const open = [...s.open, a.i];
  if (open.length < 2) return { ...s, open };
  const [x, y] = open;
  if (s.cards[x] !== s.cards[y]) return { ...s, open };
  const owner = s.owner.slice();
  owner[x] = owner[y] = s.turn;
  const scores: [number, number] = [...s.scores];
  scores[s.turn]++;
  const over = owner.every((o) => o >= 0);
  return { ...s, owner, open: [], scores, over };
}

export function winner(s: State): Side | null | undefined {
  if (!s.over) return undefined;
  return s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
}
