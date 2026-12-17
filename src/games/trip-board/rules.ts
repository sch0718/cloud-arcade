// 우리 여행 한 바퀴(주사위 땅 사기 게임). 순수 함수만 둔다.
import type { Side } from '../../app/types';
import { makeRng } from '../../core/random';
import { FOODS, PLACES, QUIZZES, type City } from '../../data/trip';

export type CellKind = 'start' | 'place' | 'food' | 'quiz' | 'airport';

export interface Cell {
  kind: CellKind;
  /** place: 장소 id */
  place?: string;
  city?: City;
}

const P = (place: string): Cell => {
  const p = PLACES.find((x) => x.id === place)!;
  return { kind: 'place', place, city: p.city };
};

/** 28칸 고리. 0번이 출발(오른쪽 아래), 시계 반대 방향으로 돈다. */
export const BOARD: Cell[] = [
  { kind: 'start' },
  P('paris-saintechapelle'),
  P('paris-louvre'),
  { kind: 'food', city: 'paris' },
  P('paris-montmartre'),
  P('paris-garnier'),
  P('paris-eiffel'),
  { kind: 'quiz', city: 'paris' },
  P('paris-versailles'),
  P('paris-orsay'),
  P('paris-champs'),
  { kind: 'airport', city: 'paris' },
  P('sevilla-alcazar'),
  P('sevilla-catedral'),
  { kind: 'food', city: 'sevilla' },
  P('sevilla-plazaespana'),
  P('sevilla-torredeloro'),
  P('sevilla-santacruz'),
  P('sevilla-setas'),
  { kind: 'quiz', city: 'sevilla' },
  { kind: 'airport', city: 'sevilla' },
  P('bcn-sagrada'),
  P('bcn-batllo'),
  P('bcn-guell'),
  P('bcn-bunkers'),
  P('bcn-boqueria'),
  P('bcn-montjuic'),
  P('bcn-gotic'),
];

export const START_MONEY = 1500;
export const SALARY = 200;
export const QUIZ_PRIZE = 150;

export function priceOf(cell: number): number {
  return PLACES.find((p) => p.id === BOARD[cell].place)!.price;
}

export function shopCost(cell: number): number {
  return Math.round(priceOf(cell) / 2 / 10) * 10;
}

export type Phase =
  | { kind: 'roll' }
  | { kind: 'buy'; cell: number }
  | { kind: 'upgrade'; cell: number }
  | { kind: 'quiz'; quiz: string }
  | { kind: 'fly' }
  | { kind: 'over' };

export interface State {
  turn: Side;
  pos: [number, number];
  money: [number, number];
  /** 칸마다 주인(-1 없음) */
  owner: number[];
  /** 칸마다 기념품 가게(0·1) */
  level: number[];
  phase: Phase;
  dice: [number, number] | null;
  /** 같은 눈으로 더 굴린 횟수 */
  doubles: number;
  /** 사람마다 끝낸 차례 수 */
  turnsDone: [number, number];
  maxTurns: number;
  seed: number;
  /** 최근 일(화면 알림용, 마지막이 최신) */
  log: string[];
  /** 마지막에 뽑은 맛집 카드 */
  food: string | null;
  /** 마지막 퀴즈 결과 */
  lastQuiz: { quiz: string; right: boolean } | null;
  winner: Side | null;
}

export type Action =
  | { kind: 'roll' }
  | { kind: 'buy' }
  | { kind: 'upgrade' }
  | { kind: 'skip' }
  | { kind: 'answer'; choice: number }
  | { kind: 'fly'; to: number };

export function init(maxTurns: number, seed: number): State {
  return {
    turn: 0,
    pos: [0, 0],
    money: [START_MONEY, START_MONEY],
    owner: BOARD.map(() => -1),
    level: BOARD.map(() => 0),
    phase: { kind: 'roll' },
    dice: null,
    doubles: 0,
    turnsDone: [0, 0],
    maxTurns,
    seed,
    log: [],
    food: null,
    lastQuiz: null,
    winner: null,
  };
}

function rand(s: State, n: number): number {
  const rng = makeRng(s.seed);
  const v = Math.floor(rng() * n);
  s.seed = Math.floor(rng() * 2 ** 32);
  return v;
}

const round10 = (v: number) => Math.round(v / 10) * 10;

/** 이 칸의 통행료 */
export function rentOf(s: State, cell: number): number {
  const o = s.owner[cell];
  if (o < 0) return 0;
  const city = BOARD[cell].city;
  const all = BOARD.every((c, i) => c.kind !== 'place' || c.city !== city || s.owner[i] === o);
  return round10(priceOf(cell) * 0.3 * (s.level[cell] ? 2.5 : 1) * (all ? 2 : 1));
}

export function assets(s: State, side: Side): number {
  let v = s.money[side];
  s.owner.forEach((o, i) => {
    if (o === side) v += priceOf(i) + s.level[i] * shopCost(i);
  });
  return v;
}

function other(side: Side): Side {
  return side === 0 ? 1 : 0;
}

/** 돈이 모자라면 싼 땅부터 반값에 판다 */
function raise(s: State, side: Side, need: number) {
  const mine = s.owner
    .map((o, i) => (o === side ? i : -1))
    .filter((i) => i >= 0)
    .sort((a, b) => priceOf(a) - priceOf(b));
  for (const i of mine) {
    if (s.money[side] >= need) break;
    const back = round10((priceOf(i) + s.level[i] * shopCost(i)) / 2);
    s.money[side] += back;
    s.owner[i] = -1;
    s.level[i] = 0;
    s.log.push(`${placeName(i)}을(를) €${back}에 팔았어요`);
  }
}

export function placeName(cell: number): string {
  return PLACES.find((p) => p.id === BOARD[cell].place)?.name ?? '';
}

function pay(s: State, from: Side, to: Side | null, amount: number): boolean {
  if (s.money[from] < amount) raise(s, from, amount);
  if (s.money[from] < amount) {
    // 파산
    if (to !== null) s.money[to] += s.money[from];
    s.money[from] = 0;
    s.winner = other(from);
    s.phase = { kind: 'over' };
    s.log.push('여행 경비가 바닥났어요!');
    return false;
  }
  s.money[from] -= amount;
  if (to !== null) s.money[to] += amount;
  return true;
}

function moveTo(s: State, to: number) {
  const side = s.turn;
  if (to < s.pos[side]) {
    s.money[side] += SALARY;
    s.log.push(`출발점을 지나 여행 경비 €${SALARY}!`);
  }
  s.pos[side] = to;
}

/** 도착한 칸 처리 */
function land(s: State) {
  const side = s.turn;
  const cell = s.pos[side];
  const c = BOARD[cell];
  if (c.kind === 'place') {
    const o = s.owner[cell];
    if (o < 0) {
      if (s.money[side] >= priceOf(cell)) s.phase = { kind: 'buy', cell };
      else {
        s.log.push(`${placeName(cell)}을(를) 사기엔 돈이 모자라요`);
        endTurn(s);
      }
    } else if (o === side) {
      if (s.level[cell] === 0 && s.money[side] >= shopCost(cell)) s.phase = { kind: 'upgrade', cell };
      else endTurn(s);
    } else {
      const rent = rentOf(s, cell);
      s.log.push(`${placeName(cell)} 구경 값 €${rent}`);
      if (pay(s, side, other(side), rent)) endTurn(s);
    }
    return;
  }
  if (c.kind === 'food') {
    const foods = FOODS.filter((f) => f.city === c.city);
    const f = foods[rand(s, foods.length)];
    s.food = f.id;
    const good = rand(s, 2) === 0;
    const amount = (rand(s, 3) + 1) * 50;
    if (good) {
      s.money[side] += amount;
      s.log.push(`${f.name} 맛집 후기가 뽑혀서 €${amount}!`);
      endTurn(s);
    } else {
      s.log.push(`${f.name}이(가) 너무 맛있어서 하나 더! -€${amount}`);
      if (pay(s, side, null, amount)) endTurn(s);
    }
    return;
  }
  if (c.kind === 'quiz') {
    const qs = QUIZZES.filter((q) => q.city === c.city || rand(s, 3) === 0);
    s.phase = { kind: 'quiz', quiz: qs[rand(s, qs.length)].id };
    return;
  }
  if (c.kind === 'airport') {
    s.phase = { kind: 'fly' };
    return;
  }
  endTurn(s);
}

function endTurn(s: State) {
  if (s.winner !== null) return;
  if (s.dice && s.dice[0] === s.dice[1] && s.doubles < 2) {
    s.doubles++;
    s.phase = { kind: 'roll' };
    s.log.push('같은 눈! 한 번 더 굴려요');
    return;
  }
  s.turnsDone[s.turn]++;
  s.doubles = 0;
  if (s.turnsDone[0] >= s.maxTurns && s.turnsDone[1] >= s.maxTurns) {
    const a = assets(s, 0);
    const b = assets(s, 1);
    s.winner = a === b ? null : a > b ? 0 : 1;
    s.phase = { kind: 'over' };
    return;
  }
  s.turn = other(s.turn);
  s.phase = { kind: 'roll' };
}

export function legalFly(s: State): number[] {
  return BOARD.map((c, i) => (c.kind === 'place' && i !== s.pos[s.turn] ? i : -1)).filter((i) => i >= 0);
}

export function apply(prev: State, a: Action): State {
  if (prev.phase.kind === 'over') return prev;
  const s: State = structuredClone(prev);
  s.log = s.log.slice(-6);
  const side = s.turn;
  const ph = s.phase;
  switch (a.kind) {
    case 'roll': {
      if (ph.kind !== 'roll') return prev;
      s.dice = [rand(s, 6) + 1, rand(s, 6) + 1];
      s.food = null;
      s.lastQuiz = null;
      moveTo(s, (s.pos[side] + s.dice[0] + s.dice[1]) % BOARD.length);
      land(s);
      return s;
    }
    case 'buy': {
      if (ph.kind !== 'buy') return prev;
      s.money[side] -= priceOf(ph.cell);
      s.owner[ph.cell] = side;
      s.log.push(`${placeName(ph.cell)}을(를) 샀어요!`);
      endTurn(s);
      return s;
    }
    case 'upgrade': {
      if (ph.kind !== 'upgrade') return prev;
      s.money[side] -= shopCost(ph.cell);
      s.level[ph.cell] = 1;
      s.log.push(`${placeName(ph.cell)}에 기념품 가게를 열었어요`);
      endTurn(s);
      return s;
    }
    case 'skip': {
      if (ph.kind !== 'buy' && ph.kind !== 'upgrade' && ph.kind !== 'fly') return prev;
      endTurn(s);
      return s;
    }
    case 'answer': {
      if (ph.kind !== 'quiz') return prev;
      const q = QUIZZES.find((x) => x.id === ph.quiz)!;
      const right = a.choice === q.answer;
      s.lastQuiz = { quiz: q.id, right };
      if (right) {
        s.money[side] += QUIZ_PRIZE;
        s.log.push(`퀴즈 정답! €${QUIZ_PRIZE}`);
      } else s.log.push('아쉽게 틀렸어요');
      endTurn(s);
      return s;
    }
    case 'fly': {
      if (ph.kind !== 'fly' || !legalFly(s).includes(a.to)) return prev;
      s.log.push(`비행기를 타고 ${placeName(a.to)}(으)로!`);
      moveTo(s, a.to);
      land(s);
      return s;
    }
  }
}
