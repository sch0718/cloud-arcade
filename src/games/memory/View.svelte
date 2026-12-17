<script lang="ts">
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps } from '../../app/types';
  import { makeRng, newSeed, shuffle } from '../../core/random';
  import { play } from '../../core/sfx';
  import { card, FOOD_IDS, PLACE_IDS, type CardInfo } from '../../data/cards';
  import { charById } from '../../data/characters';
  import { Memory } from './ai';
  import { apply, canFlip, init, mustHide, winner, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  function newGame(): State {
    // 폰 두 대면 같은 씨앗으로 같은 카드 배치
    const seed = net?.seed ?? newSeed();
    const rng = makeRng(seed);
    const keys = [...shuffle(rng, FOOD_IDS).slice(0, 6), ...shuffle(rng, PLACE_IDS).slice(0, 4)];
    return init(keys, seed);
  }

  let s = $state<State>(saved && !(saved as State).over ? (saved as State) : newGame());
  let info = $state<CardInfo | null>(null);
  let infoTimer = 0;
  const mem = [new Memory(0.65), new Memory(0.65)];
  const human = $derived(isLocal(players[s.turn]));

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`🃏 ${s.scores[0]}쌍`, `🃏 ${s.scores[1]}쌍`],
      text: s.over ? '' : `${charById(players[s.turn].char).name} 차례 · 남은 짝 ${s.owner.filter((o) => o < 0).length / 2}`,
    });
  });

  function flip(i: number, fromPeer = false) {
    // 상대가 먼저 덮고 넘어왔으면 여기서도 바로 덮는다
    if (fromPeer && mustHide(s)) s = apply(s, { kind: 'hide' });
    if (!canFlip(s, i)) return;
    if (!fromPeer) net?.send(i);
    s = apply(s, { kind: 'flip', i });
    mem.forEach((m) => m.see(s, i));
    play('flip');
    if (s.owner[i] >= 0) {
      play('coin');
      info = card(s.cards[i]);
      clearTimeout(infoTimer);
      infoTimer = setTimeout(() => (info = null), 2600) as unknown as number;
    }
    onSave($state.snapshot(s));
    const w = winner(s);
    if (w !== undefined) setTimeout(() => onEnd(w, `${s.scores[0]} : ${s.scores[1]}`), 1600);
  }

  // 틀리면 잠시 보여 주고 덮기
  $effect(() => {
    if (!mustHide(s) || paused) return;
    const t = setTimeout(() => {
      s = apply(s, { kind: 'hide' });
      play('click');
      onSave($state.snapshot(s));
    }, 1100);
    return () => clearTimeout(t);
  });

  turnClock({
    seconds: TURN_SECONDS.memory,
    key: () =>
      s.over || players[s.turn].cpu || mustHide(s) ? null : `${s.turn}:${s.open.join(',')}:${s.scores[0] + s.scores[1]}`,
    paused: () => paused,
    onHud,
    onTimeout: () => {
      if (!isLocal(players[s.turn])) return;
      const can = s.cards.map((_, i) => i).filter((i) => canFlip(s, i));
      if (can.length) flip(can[Math.floor(Math.random() * can.length)]);
    },
  });

  // 상대 폰이 뒤집은 카드
  $effect(() => net?.on((a) => flip(a as number, true)));

  // CPU
  $effect(() => {
    if (s.over || paused || !players[s.turn].cpu || mustHide(s)) return;
    const t = setTimeout(() => flip(mem[s.turn].choose(s)), 750);
    return () => clearTimeout(t);
  });
</script>

<div class="wrap">
  <div class="grid">
    {#each s.cards as key, i (i)}
      {@const c = card(key)}
      {@const up = s.owner[i] >= 0 || s.open.includes(i)}
      <button
        class="card"
        class:up
        class:p1={s.owner[i] === 0}
        class:p2={s.owner[i] === 1}
        disabled={!human || paused || !canFlip(s, i)}
        onclick={() => flip(i)}
        aria-label={up ? c.name : '덮인 카드'}
      >
        <span class="inner">
          <span class="back">☁️</span>
          <span class="front">
            {#if c.art}<img src={c.art} alt="" draggable="false" />{:else}<span class="em">{c.emoji}</span>{/if}
            <small>{c.name}</small>
          </span>
        </span>
      </button>
    {/each}
  </div>
  {#if info}
    <div class="info panel">
      {#if info.art}<img src={info.art} alt="" />{/if}
      <div>
        <b>{info.name} <small>{info.cityName}</small></b>
        <p>{info.text}</p>
      </div>
    </div>
  {/if}
</div>

<style>
  .wrap {
    position: relative;
    height: 100%;
    display: grid;
    place-items: center;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: clamp(5px, 1.6cqmin, 12px);
    grid-template-rows: repeat(4, 1fr);
    width: min(100cqw - 16px, (100cqh - 16px) * 5 / 4.3);
    aspect-ratio: 5 / 4.3;
  }
  .card {
    perspective: 800px;
    min-height: 0;
  }
  .inner {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    transition: transform 0.35s;
    transform-style: preserve-3d;
  }
  .up .inner {
    transform: rotateY(180deg);
  }
  .back,
  .front {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 16px;
    backface-visibility: hidden;
    box-shadow: 0 4px 0 var(--line), 0 6px 14px rgb(91 70 54 / 0.15);
  }
  .back {
    background:
      radial-gradient(circle at 30% 30%, #fff8 0 12%, transparent 13%),
      radial-gradient(circle at 70% 65%, #fff6 0 9%, transparent 10%),
      linear-gradient(135deg, #a8dcff, #ffc4dd);
    font-size: clamp(18px, 5cqmin, 40px);
  }
  .card:not(:disabled):hover .back {
    filter: brightness(1.06);
    transform: translateY(-3px);
  }
  .front {
    transform: rotateY(180deg);
    background: var(--card);
    grid-template-rows: 1fr auto;
    padding: 6px;
    container-type: size;
  }
  .p1 .front {
    background: #ffeaf1;
    outline: 3px solid var(--p1);
  }
  .p2 .front {
    background: #e7f3ff;
    outline: 3px solid var(--p2);
  }
  .front img {
    width: 66cqmin;
    height: 66cqmin;
    object-fit: contain;
  }
  .em {
    font-size: 50cqmin;
  }
  .front small {
    font-size: 13px;
    text-align: center;
    line-height: 1.2;
  }
  .info {
    position: absolute;
    bottom: 18px;
    left: 50%;
    translate: -50% 0;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 22px 12px 12px;
    max-width: min(640px, 90%);
    animation: up 0.25s ease-out;
  }
  .info img {
    width: 72px;
    height: 72px;
  }
  .info b small {
    color: var(--ink-soft);
    font-size: 14px;
    margin-left: 6px;
  }
  .info p {
    margin: 4px 0 0;
    color: var(--ink-soft);
    line-height: 1.5;
  }
  @keyframes up {
    from {
      translate: -50% 20px;
      opacity: 0;
    }
  }
  /* 아주 넓은 화면(폰 가로): 7칸 × 3줄 */
  @container stage (aspect-ratio > 1.8) {
    .grid {
      grid-template-columns: repeat(7, 1fr);
      grid-template-rows: repeat(3, 1fr);
      width: min(100cqw - 16px, (100cqh - 16px) * 7 / 3.3);
      aspect-ratio: 7 / 3.3;
    }
  }
  /* 세로 화면: 4칸 × 5줄 */
  @container stage (aspect-ratio < 1) {
    .grid {
      grid-template-columns: repeat(4, 1fr);
      grid-template-rows: repeat(5, 1fr);
      width: min(100cqw - 16px, (100cqh - 16px) * 4 / 5.4);
      aspect-ratio: 4 / 5.4;
    }
  }
  /* 아주 긴 세로 화면: 카드를 길쭉하게 */
  @container stage (aspect-ratio < 0.65) {
    .grid {
      width: min(100cqw - 16px, (100cqh - 16px) * 4 / 6.8);
      aspect-ratio: 4 / 6.8;
    }
  }
</style>
