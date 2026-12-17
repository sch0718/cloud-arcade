// CPU: 여유가 있으면 사고, 퀴즈는 60% 확률로 맞히고, 비행기는 가장 좋은 빈 명소로.
import { QUIZZES } from '../../data/trip';
import { legalFly, priceOf, shopCost, type Action, type State } from './rules';

export function decide(s: State, rng: () => number = Math.random): Action {
  const side = s.turn;
  const ph = s.phase;
  switch (ph.kind) {
    case 'buy':
      return s.money[side] - priceOf(ph.cell) >= 150 ? { kind: 'buy' } : { kind: 'skip' };
    case 'upgrade':
      return s.money[side] - shopCost(ph.cell) >= 250 ? { kind: 'upgrade' } : { kind: 'skip' };
    case 'quiz': {
      const q = QUIZZES.find((x) => x.id === ph.quiz)!;
      const right = rng() < 0.6;
      return { kind: 'answer', choice: right ? q.answer : (q.answer + 1 + Math.floor(rng() * 3)) % 4 };
    }
    case 'fly': {
      const free = legalFly(s)
        .filter((i) => s.owner[i] < 0 && priceOf(i) <= s.money[side] - 150)
        .sort((a, b) => priceOf(b) - priceOf(a));
      return free.length ? { kind: 'fly', to: free[0] } : { kind: 'skip' };
    }
    default:
      return { kind: 'roll' };
  }
}
