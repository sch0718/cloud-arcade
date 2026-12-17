<script lang="ts">
  import Piece from '../../app/Piece.svelte';
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps } from '../../app/types';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { choose } from './ai';
  import { apply, count, init, legal, N, winner, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  const KINDS = ['croissant', 'churro'];
  let s = $state<State>(saved && !(saved as State).over ? (saved as State) : init());
  const moves = $derived(new Set(legal(s)));
  const human = $derived(isLocal(players[s.turn]));

  $effect(() => {
    const [a, b] = count(s);
    const who = charById(players[s.turn].char).name;
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`🥐 ${a}개`, `🍫 ${b}개`],
      text: s.over ? '' : s.passed ? `둘 곳이 없어서 ${who} 차례가 한 번 더!` : `${who} 차례`,
    });
  });

  // CPU 차례
  $effect(() => {
    if (s.over || paused || !players[s.turn].cpu) return;
    const t = setTimeout(() => put(choose(s)), 650);
    return () => clearTimeout(t);
  });

  turnClock({
    seconds: TURN_SECONDS.reversi,
    key: () => {
      const [a, b] = count(s);
      return s.over || players[s.turn].cpu ? null : `${a + b}:${s.turn}`;
    },
    paused: () => paused,
    onHud,
    onTimeout: () => isLocal(players[s.turn]) && put(choose(s)),
  });

  // 상대 폰이 둔 수
  $effect(() => net?.on((a) => put(a as number, true)));

  function put(i: number, fromPeer = false) {
    if (!moves.has(i)) return;
    if (!fromPeer) net?.send(i);
    s = apply(s, i);
    play('place');
    setTimeout(() => play('flip'), 120);
    onSave($state.snapshot(s));
    const w = winner(s);
    if (w !== undefined) {
      const [a, b] = count(s);
      setTimeout(() => onEnd(w, `🥐 ${a} : ${b} 🍫`), 900);
    }
  }
</script>

<div class="wrap">
  <div class="board" style:--n={N}>
    {#each s.board as c, i (i)}
      <button
        class="cell"
        class:alt={(Math.floor(i / N) + i) % 2 === 1}
        class:can={human && !paused && moves.has(i)}
        class:last={s.last === i}
        disabled={!human || !moves.has(i)}
        onclick={() => put(i)}
        aria-label="{Math.floor(i / N) + 1}행 {(i % N) + 1}열"
      >
        {#if c !== null}
          {#key c}
            <span class="flip" class:fresh={s.flipped.includes(i) || s.last === i}>
              <Piece kind={KINDS[c]} size="84cqmin" />
            </span>
          {/key}
        {:else if human && moves.has(i)}
          <span class="dot"></span>
        {/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    place-items: center;
  }
  .board {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    grid-template-rows: repeat(var(--n), 1fr);
    gap: clamp(2px, 0.6cqmin, 4px);
    padding: clamp(5px, 1.5cqmin, 12px);
    width: calc(min(100cqw, 100cqh) - 20px);
    aspect-ratio: 1;
    background: #b98a5e;
    border-radius: 24px;
    box-shadow: 0 8px 0 #8d6440, 0 16px 30px rgb(91 70 54 / 0.3);
  }
  .cell {
    container-type: size;
    min-height: 0;
    display: grid;
    place-items: center;
    background: #f7e3c4;
    border-radius: 10px;
  }
  .cell.alt {
    background: #f3dab4;
  }
  .cell.can {
    cursor: pointer;
  }
  .cell.can:hover {
    background: #fff3dd;
  }
  .cell.last {
    outline: 3px solid var(--accent);
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: rgb(255 184 77 / 0.7);
  }
  .fresh {
    display: inline-block;
    animation: flip 0.35s ease-out;
  }
  @keyframes flip {
    from {
      transform: rotateY(90deg) scale(0.8);
    }
  }
</style>
