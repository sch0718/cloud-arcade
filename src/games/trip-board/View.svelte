<script lang="ts">
  import { onDestroy } from 'svelte';
  import CharFace from '../../app/CharFace.svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { newSeed } from '../../core/random';
  import { play } from '../../core/sfx';
  import { placeArt } from '../../data/art';
  import { card } from '../../data/cards';
  import { charById } from '../../data/characters';
  import { CITY_NAMES, PLACES, QUIZZES } from '../../data/trip';
  import { decide } from './ai';
  import { apply, assets, BOARD, init, legalFly, priceOf, rentOf, shopCost, type Action, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  const LENGTHS: [number, string][] = [
    [12, '짧게 (12차례)'],
    [20, '보통 (20차례, 약 5바퀴)'],
    [30, '길게 (30차례)'],
  ];
  const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const SPECIAL: Record<string, [string, string]> = {
    start: ['✈️', '출발'],
    food: ['🍽️', '맛집 카드'],
    quiz: ['❓', '퀴즈'],
    airport: ['🛫', '공항'],
  };

  let s = $state<State | null>(saved && (saved as State).phase.kind !== 'over' ? (saved as State) : null);
  /** 화면에 보이는 말 위치(한 칸씩 움직이는 연출) */
  let shown = $state<[number, number]>(s ? [...s.pos] : [0, 0]);
  let moving = $state(false);
  let rolling = $state(false);

  const human = $derived(s ? isLocal(players[s.turn]) : false);
  /** 상대 폰에서 온 수(연출 중이면 끝난 뒤 차례로) */
  let inbox = $state<Action[]>([]);
  const busy = $derived(moving || rolling);

  function pos(i: number): [number, number] {
    if (i <= 7) return [8, 8 - i];
    if (i <= 13) return [8 - (i - 7), 1];
    if (i <= 21) return [1, i - 13];
    return [i - 20, 8];
  }

  const place = (i: number) => PLACES.find((p) => p.id === BOARD[i].place);

  $effect(() => {
    if (!s) {
      onHud({ turn: null, scores: ['', ''], text: '얼마나 놀지 골라요' });
      return;
    }
    const land = (side: Side) => s!.owner.filter((o) => o === side).length;
    onHud({
      turn: s.phase.kind === 'over' ? null : s.turn,
      scores: [`💶 €${s.money[0]} · 🏛️ ${land(0)}곳`, `💶 €${s.money[1]} · 🏛️ ${land(1)}곳`],
      text:
        s.phase.kind === 'over'
          ? ''
          : `${charById(players[s.turn].char).name} 차례 · ${Math.min(s.turnsDone[s.turn] + 1, s.maxTurns)}/${s.maxTurns}`,
    });
  });

  function start(n: number, fromPeer = false) {
    if (s) return;
    if (!fromPeer) net?.send({ start: n });
    play('pop');
    s = init(n, net?.seed ?? newSeed());
    shown = [0, 0];
    onSave($state.snapshot(s));
  }

  async function act(a: Action, fromPeer = false) {
    if (!s || busy || paused) return;
    if (!fromPeer && net) {
      if (!human) return;
      net.send({ a });
    }
    const prev = $state.snapshot(s) as State;
    const side = prev.turn;
    if (a.kind === 'roll') {
      rolling = true;
      play('dice');
      await wait(450);
      if (!alive) return;
      rolling = false;
    }
    const next = apply(prev, a);
    if (next === prev) return;
    if (a.kind === 'roll' && next.dice) {
      // 주사위 수만큼 한 칸씩
      s = { ...next, pos: prev.pos } as State;
      moving = true;
      const steps = next.dice[0] + next.dice[1];
      for (let k = 1; k <= steps; k++) {
        shown[side] = (prev.pos[side] + k) % BOARD.length;
        play('click');
        await wait(130);
        if (!alive) return;
      }
      moving = false;
    }
    s = next;
    shown = [...next.pos];
    if (a.kind === 'buy' || a.kind === 'upgrade') play('coin');
    if (a.kind === 'answer') play(next.lastQuiz?.right ? 'win' : 'bad');
    if (a.kind === 'fly') play('pop');
    onSave($state.snapshot(s));
    if (next.phase.kind === 'over') {
      const a0 = assets(next, 0);
      const a1 = assets(next, 1);
      setTimeout(() => onEnd(next.winner, `여행 자산 €${a0} : €${a1}`), 1400);
    }
  }

  let alive = true;
  onDestroy(() => (alive = false));

  function wait(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  $effect(() =>
    net?.on((m) => {
      const msg = m as { start?: number; a?: Action };
      if (msg.start) start(msg.start, true);
      if (msg.a) inbox = [...inbox, msg.a];
    }),
  );
  $effect(() => {
    if (!inbox.length || busy || paused || !s) return;
    const [a, ...rest] = inbox;
    inbox = rest;
    act(a, true);
  });

  // CPU
  $effect(() => {
    if (!s || paused || busy || !players[s.turn].cpu || s.phase.kind === 'over') return;
    const cur = $state.snapshot(s) as State;
    const t = setTimeout(() => act(decide(cur)), cur.phase.kind === 'roll' ? 700 : 1300);
    return () => clearTimeout(t);
  });

  function onKey(e: KeyboardEvent) {
    if (!s || !human) return;
    if ((e.key === ' ' || e.key === 'Enter') && s.phase.kind === 'roll') {
      e.preventDefault();
      act({ kind: 'roll' });
    }
  }

  const quiz = $derived(s?.phase.kind === 'quiz' ? QUIZZES.find((q) => q.id === (s!.phase as { quiz: string }).quiz) : null);
  const lastQuiz = $derived(s?.lastQuiz ? QUIZZES.find((q) => q.id === s!.lastQuiz!.quiz) : null);
  const flyTargets = $derived(s?.phase.kind === 'fly' ? new Set(legalFly(s)) : new Set<number>());
</script>

<svelte:window onkeydown={onKey} />

{#snippet placeCard(i: number)}
  {@const p = place(i)!}
  <div class="pcard">
    <img src={placeArt(p.id)} alt="" />
    <div>
      <b>{p.name}</b> <small>{CITY_NAMES[p.city]}{#if p.date} · {p.date} 방문 예정{/if}</small>
      <p>{p.blurb}</p>
      <p class="fact">💡 {p.fact}</p>
    </div>
  </div>
{/snippet}

<div class="wrap">
  {#if !s}
    <div class="pick panel">
      <h2>우리 여행 한 바퀴 🎲</h2>
      <p>
        파리 → 세비야 → 바르셀로나, 우리가 갈 명소를 사 모아요.<br />
        남의 명소에 서면 구경 값을 내요. 한 도시를 다 모으면 구경 값이 두 배!
      </p>
      <div class="lv">
        {#each LENGTHS as [n, label]}
          <button class="btn primary" onclick={() => start(n)}>{label}</button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="board">
      {#each BOARD as c, i (i)}
        {@const [r, col] = pos(i)}
        {@const p = place(i)}
        {@const o = s.owner[i]}
        <button
          class="cell {c.kind} {c.city ?? ''}"
          class:o1={o === 0}
          class:o2={o === 1}
          class:target={flyTargets.has(i)}
          style:grid-row={r}
          style:grid-column={col}
          disabled={!(human && flyTargets.has(i) && !busy)}
          onclick={() => act({ kind: 'fly', to: i })}
          title={p ? `${p.name} €${p.price}` : SPECIAL[c.kind][1]}
        >
          {#if p}
            <img src={placeArt(p.id)} alt="" draggable="false" />
            <span class="nm">{p.name}</span>
            <span class="pr">€{p.price}</span>
            {#if p.date}<span class="dt">{p.date}</span>{/if}
            {#if s.level[i]}<span class="shop">🎁</span>{/if}
          {:else}
            <span class="sp">{SPECIAL[c.kind][0]}</span>
            <span class="nm">{SPECIAL[c.kind][1]}</span>
            {#if c.city}<span class="pr">{CITY_NAMES[c.city]}</span>{/if}
          {/if}
          <span class="tokens">
            {#each [0, 1] as const as side}
              {#if shown[side] === i}
                <span class="tok" class:now={s.turn === side}><CharFace id={players[side].char} size={30} /></span>
              {/if}
            {/each}
          </span>
        </button>
      {/each}

      <div class="center">
        <div class="dice" class:rolling>
          {#if s.dice}
            <span>{DIE[s.dice[0]]}</span><span>{DIE[s.dice[1]]}</span>
          {:else}
            <span>🎲</span>
          {/if}
        </div>

        <div class="act">
          {#if s.phase.kind === 'roll'}
            {#if lastQuiz && s.lastQuiz}
              <div class="note" class:good={s.lastQuiz.right}>
                {s.lastQuiz.right ? '⭕ 정답!' : '❌ 아쉬워요'} · {lastQuiz.explain}
              </div>
            {:else if s.food}
              {@const f = card(s.food)}
              <div class="note">
                {#if f.art}<img src={f.art} alt="" />{:else}<span class="em">{f.emoji}</span>{/if}
                <span><b>{f.name}</b> {f.text}</span>
              </div>
            {/if}
            {#if human}
              <button class="btn primary big" disabled={busy} onclick={() => act({ kind: 'roll' })}>
                주사위 굴리기 <small class="kbd">Space</small>
              </button>
            {:else}
              <p class="wait">{charById(players[s.turn].char).name}이(가) 주사위를 굴려요…</p>
            {/if}
          {:else if s.phase.kind === 'buy'}
            {@render placeCard(s.phase.cell)}
            <div class="row">
              <button class="btn primary" disabled={!human || busy} onclick={() => act({ kind: 'buy' })}
                >€{priceOf(s.phase.cell)}에 사기</button
              >
              <button class="btn" disabled={!human || busy} onclick={() => act({ kind: 'skip' })}>안 살래요</button>
            </div>
          {:else if s.phase.kind === 'upgrade'}
            {@render placeCard(s.phase.cell)}
            <p class="q">기념품 가게를 열면 구경 값이 €{rentOf(s, s.phase.cell)} → 훨씬 비싸져요!</p>
            <div class="row">
              <button class="btn primary" disabled={!human || busy} onclick={() => act({ kind: 'upgrade' })}
                >€{shopCost(s.phase.cell)}에 가게 열기 🎁</button
              >
              <button class="btn" disabled={!human || busy} onclick={() => act({ kind: 'skip' })}>괜찮아요</button>
            </div>
          {:else if s.phase.kind === 'quiz' && quiz}
            <p class="q">❓ {quiz.q}</p>
            <div class="choices">
              {#each quiz.choices as ch, k}
                <button class="btn" disabled={!human || busy} onclick={() => act({ kind: 'answer', choice: k })}>{ch}</button>
              {/each}
            </div>
          {:else if s.phase.kind === 'fly'}
            <p class="q">🛫 공항이에요! 가고 싶은 명소를 판에서 눌러요.</p>
            <button class="btn" disabled={!human || busy} onclick={() => act({ kind: 'skip' })}>여기 있을래요</button>
          {/if}
        </div>

        <ul class="log">
          {#each s.log.slice(-3) as line, k (s.log.length - 3 + k)}
            <li>{line}</li>
          {/each}
        </ul>
      </div>
    </div>
  {/if}
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    place-items: center;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
  }
  .pick {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 30px 44px;
    text-align: center;
  }
  .pick h2 {
    margin: 0;
    font-size: 32px;
  }
  .pick p {
    margin: 0;
    color: var(--ink-soft);
    line-height: 1.7;
  }
  .lv {
    display: flex;
    gap: 10px;
  }
  .board {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    grid-template-rows: repeat(8, 1fr);
    gap: clamp(2px, 0.6cqmin, 4px);
    /* 화면을 꽉 채우되 칸이 너무 납작하거나 길쭉해지지 않게 */
    width: min(100cqw - 10px, (100cqh - 10px) * 1.8);
    height: min(100cqh - 10px, (100cqw - 10px) / 0.56);
  }
  .cell {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 0;
    min-width: 0;
    border-radius: 12px;
    background: var(--card);
    box-shadow: 0 3px 0 var(--line);
    padding: 2px;
    overflow: hidden;
    container-type: size;
  }
  .cell.paris {
    background: #eef4ff;
  }
  .cell.sevilla {
    background: #fff2e2;
  }
  .cell.barcelona {
    background: #eafaf0;
  }
  .cell.start,
  .cell.airport,
  .cell.food,
  .cell.quiz {
    background: #fff6d8;
  }
  .cell.o1 {
    box-shadow:
      inset 0 0 0 3px var(--p1),
      0 3px 0 var(--line);
  }
  .cell.o2 {
    box-shadow:
      inset 0 0 0 3px var(--p2),
      0 3px 0 var(--line);
  }
  .cell.target {
    animation: blink 0.8s ease-in-out infinite alternate;
    cursor: pointer;
  }
  .cell img {
    height: 46cqh;
    width: auto;
    max-width: 90%;
    object-fit: contain;
  }
  .nm {
    font-size: max(10px, 12cqh);
    line-height: 1.1;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .pr {
    font-size: max(9px, 10cqh);
    color: #d9822b;
  }
  .dt {
    position: absolute;
    left: 3px;
    top: 2px;
    font-size: max(9px, 9cqh);
    color: var(--ink-soft);
  }
  .shop {
    position: absolute;
    right: 3px;
    top: 1px;
    font-size: 14cqh;
  }
  .sp {
    font-size: 36cqh;
  }
  .tokens {
    position: absolute;
    bottom: 2px;
    right: 2px;
    display: flex;
  }
  .tok {
    transition: transform 0.12s;
  }
  .tok.now {
    transform: translateY(-3px) scale(1.1);
  }
  .center {
    grid-row: 2 / 8;
    grid-column: 2 / 8;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 10px 18px;
    min-height: 0;
    overflow: auto;
  }
  .dice {
    display: flex;
    gap: 6px;
    font-size: 64px;
    line-height: 1;
    color: var(--ink);
  }
  .dice.rolling span {
    display: inline-block;
    animation: spin 0.15s linear infinite;
  }
  .act {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .big {
    font-size: 22px;
  }
  .big small {
    font-size: 13px;
    opacity: 0.8;
  }
  .wait,
  .q {
    margin: 0;
    color: var(--ink-soft);
    text-align: center;
  }
  .q {
    color: var(--ink);
    font-size: 19px;
  }
  .row {
    display: flex;
    gap: 10px;
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    width: min(100%, 520px);
  }
  .pcard {
    display: flex;
    gap: 12px;
    align-items: center;
    background: var(--card);
    border-radius: 16px;
    padding: 10px 14px;
    box-shadow: var(--shadow);
    max-width: 560px;
  }
  .pcard img {
    width: 90px;
    height: 90px;
    object-fit: contain;
  }
  .pcard small {
    color: var(--ink-soft);
    font-size: 13px;
  }
  .pcard p {
    margin: 4px 0 0;
    font-size: 15px;
    line-height: 1.45;
  }
  .pcard .fact {
    color: var(--ink-soft);
  }
  .note {
    display: flex;
    gap: 10px;
    align-items: center;
    background: #fff;
    border-radius: 14px;
    padding: 8px 14px;
    max-width: 560px;
    font-size: 15px;
    line-height: 1.45;
  }
  .note.good {
    background: #eafaf0;
  }
  .note img {
    width: 56px;
    height: 56px;
  }
  .em {
    font-size: 40px;
  }
  .log {
    list-style: none;
    margin: 0;
    padding: 0;
    text-align: center;
    color: var(--ink-soft);
    font-size: 14px;
    line-height: 1.5;
  }
  .log li:last-child {
    color: var(--ink);
  }
  /* 세로 화면: 칸이 좁으니 이름은 두 줄까지 */
  @container stage (aspect-ratio < 1) {
    .nm {
      white-space: normal;
      text-overflow: clip;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      font-size: max(9px, min(9cqh, 15cqw));
      word-break: keep-all;
    }
  }
  /* 폰: 가운데 글과 그림을 작게 */
  @media (max-height: 560px), (max-width: 700px) {
    .cell {
      border-radius: 7px;
    }
    .center {
      gap: 6px;
      padding: 4px 6px;
    }
    .dice {
      font-size: 38px;
    }
    .big {
      font-size: 16px;
    }
    .q {
      font-size: 14px;
    }
    .choices {
      gap: 5px;
    }
    .choices :global(.btn) {
      font-size: 13px;
      padding: 0.4em 0.6em;
    }
    .pcard {
      gap: 8px;
      padding: 6px 8px;
    }
    .pcard img {
      width: 48px;
      height: 48px;
    }
    .pcard p,
    .note {
      font-size: 12px;
      line-height: 1.35;
    }
    .note img {
      width: 36px;
      height: 36px;
    }
    .log {
      font-size: 11px;
    }
    .pick {
      padding: 16px 20px;
    }
    .pick h2 {
      font-size: 22px;
    }
  }
  @keyframes blink {
    to {
      background: #ffe2a8;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
