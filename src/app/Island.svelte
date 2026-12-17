<script lang="ts">
  import { charById } from '../data/characters';
  import { isMuted, play, setMuted } from '../core/sfx';
  import { GAMES, type GameId } from '../games';
  import CharFace from './CharFace.svelte';
  import Clouds from './Clouds.svelte';
  import type { Player } from './types';

  let {
    players,
    wins,
    onPlay,
    onChangePlayers,
    duo = false,
  }: {
    players: [Player, Player];
    wins: Record<string, [number, number]>;
    onPlay: (id: GameId) => void;
    onChangePlayers: () => void;
    /** 폰 두 대 대전 중 */
    duo?: boolean;
  } = $props();

  let muted = $state(isMuted());
  const total = $derived(
    Object.values(wins).reduce<[number, number]>((s, w) => [s[0] + w[0], s[1] + w[1]], [0, 0]),
  );
  const leader = $derived(total[0] === total[1] ? null : total[0] > total[1] ? 0 : 1);
</script>

<main>
  <Clouds />
  <header>
    <div class="who">
      {#each players as p, i}
        <div class="pl" class:lead={leader === i}>
          {#if leader === i}<span class="crown">👑</span>{/if}
          <CharFace id={p.char} size="var(--face)" mood={leader === i ? 'happy' : 'idle'} />
          <div>
            <b>{charById(p.char).name}</b>
            <small>{p.cpu ? 'CPU' : p.remote ? '상대 폰' : i === 0 ? '1P' : '2P'} · 오늘 {total[i]}승</small>
          </div>
        </div>
        {#if i === 0}<span class="vs">vs</span>{/if}
      {/each}
    </div>
    <div class="tools">
      <button class="btn" onclick={onChangePlayers}>{duo ? '연결 끊기' : '친구 바꾸기'}</button>
      <button
        class="btn"
        aria-label={muted ? '소리 켜기' : '소리 끄기'}
        onclick={() => {
          muted = !muted;
          setMuted(muted);
          play('click');
        }}>{muted ? '🔇' : '🔊'}</button
      >
    </div>
  </header>

  <section class="island">
    {#each GAMES as g, i (g.id)}
      <button
        class="ride panel"
        style:--i={i}
        disabled={duo && !g.duo}
        onclick={() => {
          play('pop');
          onPlay(g.id);
        }}
      >
        <img class="icon" src={g.art} alt="" draggable="false" />
        <b>{g.name}</b>
        <small>{g.desc}</small>
        {#if wins[g.id]}
          <span class="score">{wins[g.id][0]} : {wins[g.id][1]}</span>
        {/if}
        {#if duo && !g.duo}<span class="chip off">한 기기에서만</span>{:else if g.coop}<span class="chip">협동</span>{/if}
      </button>
    {/each}
  </section>
</main>

<style>
  main {
    --face: 58px;
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 20px 28px;
    gap: 20px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .pl {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgb(255 255 255 / 0.7);
    padding: 6px 16px 6px 6px;
    border-radius: 999px;
  }
  .pl small {
    display: block;
    color: var(--ink-soft);
    font-size: 14px;
  }
  .crown {
    position: absolute;
    left: 18px;
    top: -18px;
    font-size: 26px;
  }
  .vs {
    color: #fff;
    font-size: 24px;
  }
  .tools {
    display: flex;
    gap: 10px;
  }
  .island {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-auto-rows: 1fr;
    gap: 22px;
    padding: 10px 6% 30px;
  }
  .ride {
    container-type: size;
    min-height: 0;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 18px;
    transition: transform 0.15s;
    animation: float 4s ease-in-out infinite;
    animation-delay: calc(var(--i) * -0.7s);
  }
  .ride:hover {
    transform: scale(1.04) rotate(-1deg);
  }
  .icon {
    width: min(96px, 42cqh);
    height: min(96px, 42cqh);
    object-fit: contain;
    filter: drop-shadow(0 4px 4px rgb(91 70 54 / 0.2));
  }
  .ride b {
    font-size: 24px;
  }
  .ride small {
    color: var(--ink-soft);
    font-size: 15px;
    text-align: center;
  }
  .score {
    position: absolute;
    top: 12px;
    right: 14px;
    background: var(--accent);
    color: #fff;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 15px;
  }
  .chip {
    position: absolute;
    top: 12px;
    left: 14px;
    background: var(--good);
    color: #fff;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 14px;
  }
  .chip.off {
    background: #b9a99a;
  }
  .ride:disabled {
    opacity: 0.55;
    cursor: default;
  }
@media (max-height: 560px), (max-width: 700px) {
    main {
      --face: 34px;
      padding: 6px 10px 8px;
      gap: 6px;
    }
    .who {
      gap: 6px;
    }
    .pl {
      padding: 3px 10px 3px 3px;
      font-size: 14px;
    }
    .pl small {
      font-size: 11px;
    }
    .crown {
      left: 8px;
      top: -12px;
      font-size: 18px;
    }
    .vs {
      font-size: 16px;
    }
    .tools :global(.btn) {
      font-size: 14px;
      padding: 0.4em 0.8em;
    }
    .island {
      gap: 8px;
      padding: 0;
    }
    .ride {
      padding: 6px;
      gap: 2px;
      border-radius: 16px;
    }
    .ride b {
      font-size: 16px;
    }
    .ride small {
      font-size: 11px;
    }
    .score,
    .chip {
      top: 5px;
      font-size: 11px;
      padding: 1px 7px;
    }
    .score {
      right: 6px;
    }
    .chip {
      left: 6px;
    }
  }
  /* 세로 폰: 2칸씩 */
  @media (max-width: 700px) and (orientation: portrait) {
    .island {
      grid-template-columns: repeat(2, 1fr);
    }
    .who .vs {
      display: none;
    }
  }
  /* 납작한 폰 가로: 설명은 숨김 */
  @media (max-height: 430px) {
    .ride small {
      display: none;
    }
  }
  @keyframes float {
    50% {
      translate: 0 -6px;
    }
  }
</style>
