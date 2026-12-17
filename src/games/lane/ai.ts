// CPU: 앞에 적이 몰려오면 방패, 방패가 있으면 원거리·광역, 돈이 넉넉하면 대장.
import type { Side } from '../../app/types';
import { BASE_X, canSpecial, canSummon, special, summon, UNITS, type Sim } from './sim';

export function think(s: Sim, side: Side): void {
  const mine = s.units.filter((u) => u.side === side);
  const foes = s.units.filter((u) => u.side !== side);
  const near = foes.filter((u) => Math.abs(u.x - BASE_X[side]) < 380).length;
  if (canSpecial(s, side) && near >= 3) special(s, side);

  const tanks = mine.filter((u) => u.type === 1).length;
  const order: number[] = [];
  if (s.money[side] > 420) order.push(5);
  if (near > 0 && tanks < 2) order.push(1);
  if (tanks > 0) order.push(4, 2);
  if (mine.length >= 4) order.push(3);
  order.push(0, 1, 2);
  for (const t of order) {
    // 돈을 조금 모아 두는 버릇
    if (s.money[side] - UNITS[t].cost < 20 && t !== 1 && near === 0 && s.rng() < 0.5) continue;
    if (canSummon(s, side, t)) {
      summon(s, side, t);
      return;
    }
  }
}
