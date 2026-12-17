// CPU는 본 카드를 일정 확률로 기억한다.
import type { State } from './rules';

export class Memory {
  seen = new Map<number, string>();
  constructor(
    private recall = 0.7,
    private rng: () => number = Math.random,
  ) {}

  /** 펼쳐진 카드를 본다(사람이 뒤집은 것도) */
  see(s: State, i: number) {
    if (this.rng() < this.recall) this.seen.set(i, s.cards[i]);
  }

  choose(s: State): number {
    const left = (i: number) => s.owner[i] < 0 && !s.open.includes(i);
    const known = [...this.seen].filter(([i]) => left(i));
    if (s.open.length === 1) {
      const first = s.open[0];
      const pair = known.find(([i, k]) => i !== first && k === s.cards[first]);
      if (pair) return pair[0];
    } else {
      const byKey = new Map<string, number[]>();
      for (const [i, k] of known) byKey.set(k, [...(byKey.get(k) ?? []), i]);
      for (const idx of byKey.values()) if (idx.length >= 2) return idx[0];
    }
    const unseen = s.cards.map((_, i) => i).filter((i) => left(i) && !this.seen.has(i));
    const pool = unseen.length ? unseen : s.cards.map((_, i) => i).filter(left);
    return pool[Math.floor(this.rng() * pool.length)];
  }
}
