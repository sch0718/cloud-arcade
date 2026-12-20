import type { CharId } from '../data/characters';

export type Side = 0 | 1;

export interface Player {
  char: CharId;
  cpu: boolean;
  /** 폰 두 대 대전에서 상대 폰 쪽 */
  remote?: boolean;
}

/** 이 기기에서 손으로 두는 사람인지 */
export const isLocal = (p: Player) => !p.cpu && !p.remote;

/** 폰 두 대 대전: 같은 판을 두 폰이 함께 돌리고, 손으로 둔 수만 주고받는다 */
export interface GameNet {
  /** 두 폰이 같은 판을 만들도록 함께 쓰는 씨앗 */
  seed: number;
  send(a: unknown): void;
  on(fn: (a: unknown) => void): () => void;
}

export interface Hud {
  /** 지금 차례(없으면 둘 다 표시 안 함) */
  turn: Side | null;
  /** 두 사람 옆에 보이는 점수 글자 */
  scores: [string, string];
  /** 가운데 안내 글 */
  text: string;
  /** 차례 시간제한(없으면 숨김) */
  clock?: { left: number; total: number } | null;
}

/** 게임 화면 컴포넌트가 받는 속성 */
export interface GameProps {
  players: [Player, Player];
  /** 이어하기 상태(없으면 새 판) */
  saved: unknown;
  /** 진행 상태 저장 */
  onSave: (state: unknown) => void;
  onHud: (hud: Partial<Hud>) => void;
  /** 끝: 이긴 쪽, 비기면 null. 협동 게임은 'clear' */
  onEnd: (result: Side | null | 'clear', summary?: string) => void;
  paused: boolean;
  net?: GameNet;
  /** 이 게임을 연달아 할 때 가장 최근 판에서 이긴 쪽(첫 판이거나 비기기만 했으면 없음). 진 사람 먼저 두기에 쓴다 */
  lastWinner?: Side;
}
