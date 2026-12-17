// 손바닥 짝!: 둘이 앞뒤로 움직이며 거리를 재다가 때린다. 손이 닿는 순간 몸을 빼면 피한다.
// 바닥 길이 FIELD, 0번은 왼쪽(오른쪽을 봄), 1번은 오른쪽(왼쪽을 봄).
import type { Side } from '../../app/types';

export const FIELD = 10;
export const MIN_GAP = 1.8;
export const START_GAP = 6;
/** 손이 닿는 거리(둘 사이 간격 기준) */
export const REACH = 3.1;
export const SPEED = 3.4;
/** 손을 들어 올리는 시간: 이 시간이 끝나는 순간 때린다 */
export const WINDUP = 0.3;
/** 몸을 빼는 시간과 그 뒤 다시 뺄 수 있을 때까지 */
export const DODGE = 0.3;
export const DODGE_CD = 0.45;
/** 몸을 빼면서 뒤로 밀리는 거리 */
export const DODGE_SLIDE = 0.6;
/** 때린 뒤 굳는 시간: 맞혔을 때, 허공을 쳤을 때, 상대가 피했을 때 */
export const RECOVER = { hit: 0.3, whiff: 0.5, dodged: 0.8 };
/** 점수 난 뒤 쉬는 시간 */
export const FREEZE = 1.2;
export const GOAL = 5;

export type Act = 'idle' | 'windup' | 'recover' | 'dodge' | 'hurt';

export interface Fighter {
  x: number;
  act: Act;
  /** 지금 동작에 들어간 지 */
  t: number;
  /** 지금 동작의 길이(recover·hurt) */
  dur: number;
  /** 다시 몸을 뺄 수 있을 때까지 */
  cd: number;
}

export type EventKind = 'hit' | 'dodged' | 'whiff';

export interface State {
  f: [Fighter, Fighter];
  score: [number, number];
  /** 점수 난 뒤 남은 쉬는 시간 */
  freeze: number;
  over: boolean;
  winner: Side | null;
  /** 방금 일어난 일(화면 표시용). by: 때린 쪽 */
  event: { k: EventKind; by: Side; age: number } | null;
}

export interface Input {
  /** 앞(상대 쪽) 1, 뒤 -1 */
  move: -1 | 0 | 1;
  attack: boolean;
  dodge: boolean;
}

export const NONE: Input = { move: 0, attack: false, dodge: false };

const fighter = (x: number): Fighter => ({ x, act: 'idle', t: 0, dur: 0, cd: 0 });

export function init(): State {
  const mid = FIELD / 2;
  return {
    f: [fighter(mid - START_GAP / 2), fighter(mid + START_GAP / 2)],
    score: [0, 0],
    freeze: 0,
    over: false,
    winner: null,
    event: null,
  };
}

export const gap = (s: State) => s.f[1].x - s.f[0].x;
/** 앞으로 가는 방향(화면 x) */
const dir = (i: Side) => (i === 0 ? 1 : -1);

function clampPos(s: State) {
  const [a, b] = s.f;
  a.x = Math.max(0.4, a.x);
  b.x = Math.min(FIELD - 0.4, b.x);
  if (b.x - a.x < MIN_GAP) {
    const m = (a.x + b.x) / 2;
    a.x = m - MIN_GAP / 2;
    b.x = m + MIN_GAP / 2;
  }
}

export function tick(prev: State, inputs: [Input, Input], dt: number): State {
  if (prev.over) return prev;
  const s: State = {
    ...prev,
    f: [{ ...prev.f[0] }, { ...prev.f[1] }],
    score: [...prev.score],
    event: prev.event ? { ...prev.event, age: prev.event.age + dt } : null,
  };
  if (s.freeze > 0) {
    s.freeze -= dt;
    if (s.freeze <= 0) {
      const fresh = init();
      s.f = fresh.f;
      s.freeze = 0;
      s.event = null;
    }
    return s;
  }

  // 1) 입력
  ([0, 1] as Side[]).forEach((i) => {
    const me = s.f[i];
    const inp = inputs[i];
    me.t += dt;
    me.cd = Math.max(0, me.cd - dt);
    if (me.act === 'idle') {
      if (inp.attack) {
        me.act = 'windup';
        me.t = 0;
      } else if (inp.dodge && me.cd <= 0) {
        me.act = 'dodge';
        me.t = 0;
      } else me.x += inp.move * dir(i) * SPEED * dt;
    } else if (me.act === 'dodge') {
      me.x -= dir(i) * (DODGE_SLIDE / DODGE) * dt;
      if (me.t >= DODGE) {
        me.act = 'idle';
        me.t = 0;
        me.cd = DODGE_CD;
      }
    } else if ((me.act === 'recover' || me.act === 'hurt') && me.t >= me.dur) {
      me.act = 'idle';
      me.t = 0;
    }
  });
  clampPos(s);

  // 2) 손이 닿는 순간
  for (const i of [0, 1] as Side[]) {
    const me = s.f[i];
    if (me.act !== 'windup' || me.t < WINDUP) continue;
    const op = s.f[1 - i];
    let k: EventKind;
    if (gap(s) > REACH) k = 'whiff';
    else if (op.act === 'dodge') k = 'dodged';
    else k = 'hit';
    me.act = 'recover';
    me.t = 0;
    me.dur = RECOVER[k];
    s.event = { k, by: i, age: 0 };
    if (k === 'hit') {
      op.act = 'hurt';
      op.t = 0;
      op.dur = FREEZE;
      s.score[i]++;
      s.freeze = FREEZE;
      if (s.score[i] >= GOAL) {
        s.over = true;
        s.winner = i;
      }
      break;
    }
  }
  return s;
}
