// 차례 시간제한. key가 바뀔 때마다 처음부터 세고, null이면 멈춘다(CPU 차례·끝난 판).
// 남은 시간은 onHud의 clock으로 머리줄에 보이고, 다 되면 onTimeout을 부른다.
import type { Hud } from './types';

export const TURN_SECONDS = { gomoku: 20, reversi: 20, memory: 10, baseball: 30, alley: 30 } as const;

export function turnClock(o: {
  seconds: number;
  key: () => string | number | null;
  paused: () => boolean;
  onHud: (h: Partial<Hud>) => void;
  onTimeout: () => void;
}) {
  $effect(() => {
    const k = o.key();
    if (k === null) {
      o.onHud({ clock: null });
      return;
    }
    const total = o.seconds;
    let left = total;
    o.onHud({ clock: { left, total } });
    const id = setInterval(() => {
      if (o.paused()) return;
      left = Math.max(0, left - 0.25);
      o.onHud({ clock: { left, total } });
      if (left <= 0) {
        clearInterval(id);
        o.onTimeout();
      }
    }, 250);
    return () => clearInterval(id);
  });
}
