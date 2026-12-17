<script lang="ts">
  import { CHARACTERS, type CharId } from '../data/characters';
  import { play } from '../core/sfx';
  import CharFace from './CharFace.svelte';
  import Clouds from './Clouds.svelte';
  import { linkKind } from '../net/link';
  import type { Player } from './types';

  let {
    initial,
    onDone,
    onDuo,
  }: { initial: [Player, Player] | null; onDone: (p: [Player, Player]) => void; onDuo: (me: CharId) => void } =
    $props();
  const canDuo = linkKind() !== null;

  let p1 = $state<CharId>(initial?.[0].char ?? 'bunny');
  let p2 = $state<CharId>(initial?.[1].char ?? 'bear');
  let solo = $state(initial?.[1].cpu ?? false);
  /** 지금 고르는 사람 */
  let picking = $state<0 | 1>(0);

  function pick(id: CharId) {
    play('pop');
    if (picking === 0) {
      p1 = id;
      if (p2 === id) p2 = CHARACTERS.find((c) => c.id !== id)!.id;
      picking = 1;
    } else {
      if (id === p1) return;
      p2 = id;
      picking = 0;
    }
  }
</script>

<main>
  <Clouds />
  <h1>구름 위 놀이터</h1>
  <p class="sub">함께 놀 친구를 골라요</p>

  <section class="players">
    {#each [0, 1] as const as side}
      {@const id = side === 0 ? p1 : p2}
      <button class="slot panel" class:active={picking === side} onclick={() => (picking = side)}>
        <span class="tag" class:p2={side === 1}>{side === 0 ? '1P' : solo ? 'CPU' : '2P'}</span>
        <CharFace {id} size="var(--big)" mood={picking === side ? 'happy' : 'idle'} />
        <span class="name">{CHARACTERS.find((c) => c.id === id)!.name}</span>
      </button>
      {#if side === 0}<span class="vs">&amp;</span>{/if}
    {/each}
  </section>

  <section class="grid">
    {#each CHARACTERS as c (c.id)}
      <button
        class="pick panel"
        class:taken={(picking === 1 && c.id === p1) || (picking === 0 && c.id === p2)}
        class:on={(picking === 0 ? p1 : p2) === c.id}
        onclick={() => pick(c.id)}
      >
        <CharFace id={c.id} size="var(--small)" />
        <span>{c.name}<small>{c.animal}</small></span>
      </button>
    {/each}
  </section>

  <div class="row">
    <label class="toggle">
      <input type="checkbox" bind:checked={solo} />
      혼자 하기(2P는 CPU)
    </label>
    <button
      class="btn primary go"
      onclick={() => {
        play('win');
        onDone([
          { char: p1, cpu: false },
          { char: p2, cpu: solo },
        ]);
      }}>놀러 가기 ✈️</button
    >
    {#if canDuo}
      <button class="btn go" onclick={() => onDuo(p1)}>📱 폰 두 대로 하기</button>
    {/if}
  </div>
</main>

<style>
  main {
    --big: 110px;
    --small: 72px;
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 24px;
  }
  h1 {
    margin: 0;
    font-size: 54px;
    color: #fff;
    text-shadow:
      0 4px 0 #f59ac0,
      0 8px 18px rgb(245 154 192 / 0.5);
    letter-spacing: 2px;
  }
  .sub {
    margin: -8px 0 0;
    color: var(--ink-soft);
  }
  .players {
    display: flex;
    align-items: center;
    gap: 20px;
  }
  .vs {
    font-size: 36px;
    color: #fff;
  }
  .slot {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 18px 28px 14px;
    border: 4px solid transparent;
  }
  .slot.active {
    border-color: var(--accent);
    animation: bob 1.2s ease-in-out infinite;
  }
  .tag {
    position: absolute;
    top: -14px;
    background: var(--p1);
    color: #fff;
    border-radius: 999px;
    padding: 2px 12px;
  }
  .tag.p2 {
    background: var(--p2);
  }
  .name {
    font-size: 22px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 12px;
  }
  .pick {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 12px 10px;
    border: 3px solid transparent;
    transition: transform 0.1s;
  }
  .pick:hover {
    transform: translateY(-4px);
  }
  .pick.on {
    border-color: var(--accent);
  }
  .pick.taken {
    opacity: 0.35;
  }
  .pick small {
    display: block;
    font-size: 13px;
    color: var(--ink-soft);
    text-align: center;
  }
  .row {
    display: flex;
    gap: 24px;
    align-items: center;
  }
  .toggle {
    display: flex;
    gap: 8px;
    align-items: center;
    cursor: pointer;
  }
  .toggle input {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .go {
    font-size: 24px;
  }
@media (max-height: 560px), (max-width: 700px) {
    main {
      --big: 60px;
      --small: 42px;
      gap: 8px;
      padding: 8px;
    }
    h1 {
      font-size: 30px;
    }
    .sub {
      margin: -4px 0 0;
      font-size: 14px;
    }
    .players {
      gap: 10px;
    }
    .vs {
      font-size: 22px;
    }
    .slot {
      padding: 10px 16px 6px;
      border-width: 3px;
    }
    .tag {
      top: -10px;
      font-size: 13px;
      padding: 0 9px;
    }
    .name {
      font-size: 16px;
    }
    .grid {
      gap: 6px;
    }
    .pick {
      padding: 6px 6px;
      gap: 2px;
      font-size: 14px;
    }
    .pick small {
      font-size: 11px;
    }
    .row {
      gap: 10px;
      flex-wrap: wrap;
      justify-content: center;
      font-size: 15px;
    }
    .go {
      font-size: 17px;
    }
  }
  @media (max-width: 700px) and (orientation: portrait) {
    .grid {
      grid-template-columns: repeat(3, 1fr);
    }
  }
  @keyframes bob {
    50% {
      transform: translateY(-6px);
    }
  }
</style>
