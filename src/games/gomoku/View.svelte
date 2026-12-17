<script lang="ts">
  import Piece from '../../app/Piece.svelte';
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps } from '../../app/types';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { choose } from './ai';
  import { apply, init, isDoubleThree, N, winner, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  const KINDS = ['pink', 'mint'];
  let s = $state<State>(saved && !(saved as State).over ? (saved as State) : init());
  let hover = $state<number | null>(null);
  const human = $derived(isLocal(players[s.turn]));

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: ['🩷 딸기 마카롱', '🩵 민트 마카롱'],
      text: s.over ? '' : `${charById(players[s.turn].char).name} 차례 · ${s.moves + 1}수째`,
    });
  });

  $effect(() => {
    if (s.over || paused || !players[s.turn].cpu) return;
    const t = setTimeout(() => put(choose(s)), 550);
    return () => clearTimeout(t);
  });

  turnClock({
    seconds: TURN_SECONDS.gomoku,
    key: () => (s.over || players[s.turn].cpu ? null : s.moves),
    paused: () => paused,
    onHud,
    onTimeout: () => isLocal(players[s.turn]) && put(choose(s)),
  });

  let warn = $state(false);
  let warnTimer = 0;

  // 상대 폰이 둔 수
  $effect(() => net?.on((a) => put(a as number, true)));

  function put(i: number, fromPeer = false) {
    if (s.over || s.board[i] !== null) return;
    if (isDoubleThree(s.board, i, s.turn)) {
      play('bad');
      warn = true;
      clearTimeout(warnTimer);
      warnTimer = setTimeout(() => (warn = false), 1800) as unknown as number;
      return;
    }
    if (!fromPeer) net?.send(i);
    s = apply(s, i);
    play('place');
    onSave($state.snapshot(s));
    const w = winner(s);
    if (w !== undefined) setTimeout(() => onEnd(w, `${s.moves}수 만에 끝났어요`), 1100);
  }
</script>

<div class="wrap">
  <div class="board" style:--n={N}>
    <!-- 선은 배경으로, 돌은 교차점 위 칸에 -->
    {#each s.board as c, i (i)}
      <button
        class="pt"
        class:win={s.line.includes(i)}
        disabled={!human || paused || s.over || c !== null}
        onclick={() => put(i)}
        onpointerenter={() => (hover = i)}
        onpointerleave={() => (hover = null)}
        aria-label="{Math.floor(i / N) + 1}행 {(i % N) + 1}열"
      >
        {#if c !== null}
          <span class="drop" class:last={s.last === i}><Piece kind={KINDS[c]} size="84cqmin" /></span>
        {:else if hover === i && human && !s.over}
          {#if isDoubleThree(s.board, i, s.turn)}
            <span class="ban">✕</span>
          {:else}
            <Piece kind={KINDS[s.turn]} size="84cqmin" ghost />
          {/if}
        {/if}
      </button>
    {/each}
  </div>
  {#if warn}<p class="warn">33은 둘 수 없어요</p>{/if}
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    place-items: center;
  }
  .board {
    --size: calc(min(100cqw, 100cqh) - 20px);
    --cell: calc(var(--size) / var(--n));
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    grid-template-rows: repeat(var(--n), 1fr);
    width: var(--size);
    aspect-ratio: 1;
    border-radius: 18px;
    background-color: #fde7c8;
    position: relative;
    box-shadow: 0 8px 0 #e0b98a, 0 16px 30px rgb(91 70 54 / 0.25);
    padding: 0;
    clip-path: inset(0 round 18px);
  }
  .board::before {
    content: '';
    position: absolute;
    inset: calc(var(--cell) / 2 - 1px);
    border-right: 2px solid #c79a6b;
    border-bottom: 2px solid #c79a6b;
    background-image:
      linear-gradient(#c79a6b 2px, transparent 2px), linear-gradient(90deg, #c79a6b 2px, transparent 2px);
    background-size: var(--cell) var(--cell);
    pointer-events: none;
  }
  .pt {
    position: relative;
    container-type: size;
    min-height: 0;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
  }
  .pt:not(:disabled) {
    cursor: pointer;
  }
  .drop {
    display: inline-block;
    animation: drop 0.22s ease-out;
  }
  .last {
    outline: 3px solid var(--accent);
    border-radius: 50%;
  }
  .win .drop {
    animation: pulse 0.6s ease-in-out infinite alternate;
  }
  @keyframes drop {
    from {
      transform: translateY(-14px) scale(1.3);
      opacity: 0;
    }
  }
  @keyframes pulse {
    to {
      transform: scale(1.25);
    }
  }
  .wrap {
    position: relative;
  }
  .ban {
    font-size: 70cqmin;
    color: #e06060;
    line-height: 1;
  }
  .warn {
    position: absolute;
    left: 50%;
    bottom: 8px;
    translate: -50% 0;
    margin: 0;
    padding: 6px 16px;
    border-radius: 999px;
    background: #fff;
    color: #d04848;
    box-shadow: var(--shadow);
  }
</style>
