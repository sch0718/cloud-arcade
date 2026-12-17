<script lang="ts">
  import { onMount } from 'svelte';
  import CharFace from '../../app/CharFace.svelte';
  import type { GameProps, Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import {
    addResult,
    better,
    initMatch,
    judgeTap,
    kindOf,
    makeChart,
    MASH_GOAL,
    needle,
    reactPlan,
    reactWinner,
    stopScore,
    WIN,
    type Kind,
    type Match,
    type ReactPlan,
  } from './rules';

  let { players, onHud, onEnd, paused }: GameProps = $props();

  const rng = makeRng(newSeed());
  /** 먼저 누르기의 가짜 음식(진짜 신호는 추로스) */
  const DECOYS = ['croissant', 'macaron', 'baguette', 'paella', 'crepe', 'tapas'];
  const INFO: Record<Kind, { name: string; how: string; btn: string }> = {
    mash: { name: '연타 달리기', how: '마구 눌러서 에펠탑까지 먼저 가요!', btn: '달려!' },
    stop: { name: '딱 멈추기', how: '바늘이 가운데 초록 칸에 올 때 한 번 눌러요', btn: '멈춰!' },
    react: { name: '먼저 누르기', how: '추로스가 나오면 누르세요! 다른 음식에 누르면 반칙', btn: '지금!' },
    rhythm: { name: '박자 맞추기', how: '동그라미가 선에 닿을 때 눌러요', btn: '톡!' },
  };
  const INTRO = 3;
  const RESULT = 2;
  const PERIOD = 1.4;
  const LEAD = 1.8;

  let m = $state<Match>(initMatch(rng));
  const kind = $derived(kindOf(m));
  let phase = $state<'intro' | 'play' | 'result'>('intro');
  /** 결과를 보여 주는 동안은 방금 끝난 판을 그대로 그린다 */
  const view = $derived(phase === 'result' ? m.order[(m.round - 1) % m.order.length] : kind);
  /** 이번 단계가 시작된 뒤 흐른 초(쉬는 동안 멈춤) */
  let t = $state(0);
  let roundWin = $state<Side | null>(null);
  let note = $state('');
  let ended = false;

  let mash = $state<[number, number]>([0, 0]);
  let stopAt = $state<[number | null, number | null]>([null, null]);
  let offset = $state<[number, number]>([0, 0]);
  let plan = $state<ReactPlan>({ decoys: [], signal: 3 });
  let chart = $state<number[]>([]);
  let hits = $state<[number[], number[]]>([[], []]);
  let flash = $state<[string, string]>(['', '']);
  let bump = $state<[number, number]>([0, 0]);

  let cpuNext = 0;
  let cpuTarget = 80;
  let cpuPlan: number[] = [];

  const name = (i: Side) => charById(players[i].char).name;

  function setup() {
    mash = [0, 0];
    stopAt = [null, null];
    offset = [rng() * PERIOD, rng() * PERIOD];
    plan = reactPlan(rng, DECOYS.length);
    chart = makeChart(rng);
    hits = [[], []];
    flash = ['', ''];
    cpuNext = kind === 'react' ? plan.signal + 0.28 + rng() * 0.22 : 0.3;
    cpuTarget = 55 + rng() * 40;
    cpuPlan = chart.map((n) => (rng() < 0.8 ? n + (rng() - 0.5) * 0.16 : -1));
  }
  setup();

  $effect(() => {
    onHud({
      turn: null,
      scores: [`🏅 ${m.wins[0]}판`, `🏅 ${m.wins[1]}판`],
      text: `${m.round + 1}판째 · ${INFO[kind].name} · 먼저 ${WIN}판 이기면 승리`,
    });
  });

  onMount(() => {
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!paused) tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  function tick(dt: number) {
    t += dt;
    if (phase === 'intro') {
      if (t >= INTRO) {
        phase = 'play';
        t = 0;
        play('pop');
      }
      return;
    }
    if (phase === 'result') {
      if (t >= RESULT) next();
      return;
    }
    ([0, 1] as Side[]).forEach((i) => players[i].cpu && cpuAct(i));
    if (phase !== 'play') return;
    if (kind === 'stop' && t >= 7) finishStop();
    if (kind === 'react' && t >= plan.signal + 3) finish(null, '아무도 안 눌렀어요');
    if (kind === 'rhythm' && t >= chart[chart.length - 1] + 1) finishRhythm();
  }

  function cpuAct(i: Side) {
    if (kind === 'mash' && t >= cpuNext) {
      tap(i);
      cpuNext = t + 1 / (6 + rng() * 2.2);
    } else if (kind === 'stop' && stopAt[i] === null) {
      if ((t > 1 && stopScore(needle(t + offset[i], PERIOD)) >= cpuTarget) || t > 6) tap(i);
    } else if (kind === 'react' && t >= cpuNext) {
      tap(i);
    } else if (kind === 'rhythm') {
      cpuPlan.forEach((at, k) => {
        if (at >= 0 && t >= at) {
          cpuPlan[k] = -1;
          tap(i);
        }
      });
    }
  }

  function tap(i: Side) {
    if (paused || phase !== 'play') return;
    bump[i]++;
    if (kind === 'mash') {
      mash[i]++;
      play('click');
      if (mash[i] >= MASH_GOAL) finish(i, `${name(i)} 도착!`);
    } else if (kind === 'stop') {
      if (stopAt[i] !== null) return;
      stopAt[i] = needle(t + offset[i], PERIOD);
      play('place');
      if (stopAt[0] !== null && stopAt[1] !== null) finishStop();
    } else if (kind === 'react') {
      const w = reactWinner(i, t, plan);
      if (w !== i) {
        play('bad');
        finish(w, `${name(i)} 반칙! 추로스가 아니었어요`);
      } else finish(i, `${name(i)} ${(t - plan.signal).toFixed(2)}초 만에!`);
    } else {
      const k = judgeTap(chart, hits[i], t);
      if (k >= 0) {
        hits[i] = [...hits[i], k];
        flash[i] = '좋아!';
        play('pop');
      } else flash[i] = '앗!';
    }
  }

  function finishStop() {
    const sc = stopAt.map((p) => (p === null ? 0 : stopScore(p)));
    finish(better(sc[0], sc[1]), `${sc[0]}점 : ${sc[1]}점`);
  }

  function finishRhythm() {
    finish(better(hits[0].length, hits[1].length), `${hits[0].length}개 : ${hits[1].length}개`);
  }

  function finish(r: Side | null, text: string) {
    if (phase !== 'play') return;
    roundWin = r;
    note = r === null ? `비겼어요 · ${text}` : text;
    m = addResult(m, r);
    phase = 'result';
    t = 0;
    play(r === null ? 'flip' : 'coin');
  }

  function next() {
    if (m.over) {
      if (!ended) {
        ended = true;
        onEnd(m.winner, `${m.wins[0]} : ${m.wins[1]}`);
      }
      return;
    }
    setup();
    phase = 'intro';
    t = 0;
  }

  function onkey(e: KeyboardEvent) {
    if (e.repeat) return;
    const i: Side | null = e.code === 'KeyF' ? 0 : e.code === 'KeyJ' ? 1 : null;
    if (i === null || players[i].cpu) return;
    e.preventDefault();
    tap(i);
  }

  function down(e: PointerEvent, i: Side) {
    e.preventDefault();
    if (!players[i].cpu) tap(i);
  }

  /** 먼저 누르기에서 지금 보이는 것 */
  const shownFood = $derived.by(() => {
    if (phase !== 'play' || kind !== 'react') return null;
    if (t >= plan.signal) return 'churros';
    const d = plan.decoys.find((x) => t >= x.at && t < x.at + 0.7);
    return d ? DECOYS[d.i] : null;
  });
</script>

<svelte:window onkeydown={onkey} />

<div class="wrap">
  {#each [0, 1] as const as i (i)}
    <button
      class="pad"
      class:right={i === 1}
      class:cpu={players[i].cpu}
      onpointerdown={(e) => down(e, i)}
      oncontextmenu={(e) => e.preventDefault()}
      aria-label="{name(i)} 누르기"
    >
      {#key bump[i]}
        <span class="face"><CharFace id={players[i].char} size="var(--face)" mood={phase === 'result' && roundWin === i ? 'happy' : 'idle'} /></span>
      {/key}
      <b>{players[i].cpu ? 'CPU' : INFO[view].btn}</b>
      <kbd>{i === 0 ? 'F' : 'J'}</kbd>
    </button>
  {/each}

  <section class="field panel">
    {#if view === 'mash'}
      <div class="tracks">
        {#each [0, 1] as const as i (i)}
          <div class="track" class:right={i === 1}>
            <span class="runner" style:left="calc({Math.min(1, mash[i] / MASH_GOAL)} * (100% - var(--r)))">
              <CharFace id={players[i].char} size="var(--r)" mood="happy" />
            </span>
            <img class="goal" src="art/places/eiffel.png" alt="결승점" />
          </div>
        {/each}
      </div>
    {:else if view === 'stop'}
      <div class="bars">
        {#each [0, 1] as const as i (i)}
          {@const pos = stopAt[i] ?? (phase === 'play' ? needle(t + offset[i], PERIOD) : 0)}
          <div class="barwrap">
            <span class="who">{name(i)}</span>
            <div class="bar" class:right={i === 1}>
              <span class="zone"></span>
              <span class="needle" class:done={stopAt[i] !== null} style:left="{pos * 100}%"></span>
            </div>
            <span class="pts">{stopAt[i] !== null ? `${stopScore(stopAt[i]!)}점` : ''}</span>
          </div>
        {/each}
      </div>
    {:else if view === 'react'}
      <div class="react">
        {#if shownFood}
          <img class:real={shownFood === 'churros'} src="art/food/{shownFood}.png" alt={shownFood === 'churros' ? '추로스' : '가짜'} />
          {#if shownFood === 'churros'}<b>지금!</b>{/if}
        {:else if phase !== 'result'}
          <span class="dots">기다려요…</span>
        {/if}
      </div>
    {:else}
      <div class="lanes">
        {#each [0, 1] as const as i (i)}
          <div class="lane" class:right={i === 1}>
            {#each chart as n, k (k)}
              {#if phase === 'play' && !hits[i].includes(k) && n - t <= LEAD && n - t >= -0.2}
                <span class="note" style:top="{(1 - (n - t) / LEAD) * 85}%"></span>
              {/if}
            {/each}
            <span class="line"></span>
            <span class="cnt">{hits[i].length}개</span>
            {#if flash[i]}<span class="fl">{flash[i]}</span>{/if}
          </div>
        {/each}
      </div>
    {/if}

    {#if phase === 'intro'}
      <div class="over">
        <small>{m.round + 1}판째</small>
        <h2>{INFO[kind].name}</h2>
        <p>{INFO[kind].how}</p>
        <b class="count">{Math.max(1, INTRO - Math.floor(t))}</b>
      </div>
    {:else if phase === 'result'}
      <div class="over">
        {#if roundWin !== null}
          <CharFace id={players[roundWin].char} size="var(--face)" mood="happy" />
          <h2>{name(roundWin)} 승!</h2>
        {:else}
          <h2>무승부</h2>
        {/if}
        <p>{note}</p>
      </div>
    {/if}
  </section>
</div>

<style>
  .wrap {
    --face: clamp(44px, 16cqmin, 96px);
    height: 100%;
    display: grid;
    grid-template-columns: minmax(84px, 20%) 1fr minmax(84px, 20%);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: 'p0 field p1';
    gap: clamp(6px, 1.6cqmin, 14px);
    padding: clamp(6px, 1.6cqmin, 14px);
  }
  .pad {
    grid-area: p0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 22px;
    background: color-mix(in srgb, var(--p1) 30%, white);
    border: 4px solid var(--p1);
    box-shadow: 0 5px 0 color-mix(in srgb, var(--p1) 60%, #5b4636);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .pad.right {
    grid-area: p1;
    background: color-mix(in srgb, var(--p2) 30%, white);
    border-color: var(--p2);
    box-shadow: 0 5px 0 color-mix(in srgb, var(--p2) 60%, #5b4636);
  }
  .pad:active:not(.cpu) {
    transform: translateY(3px);
    box-shadow: none;
  }
  .pad b {
    font-size: clamp(16px, 5cqmin, 28px);
  }
  .face {
    animation: boing 0.15s;
  }
  .field {
    grid-area: field;
    position: relative;
    min-height: 0;
    overflow: hidden;
    display: grid;
    place-items: center;
    container-type: size;
  }
  .over {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: rgb(255 253 248 / 0.92);
    text-align: center;
    padding: 10px;
  }
  .over h2 {
    margin: 0;
    font-size: clamp(22px, 9cqmin, 40px);
  }
  .over p {
    margin: 0;
    color: var(--ink-soft);
    font-size: clamp(13px, 5cqmin, 18px);
  }
  .over small {
    color: var(--ink-soft);
  }
  .count {
    font-size: clamp(36px, 20cqmin, 80px);
    color: var(--accent);
    line-height: 1.1;
  }
  /* 연타 달리기 */
  .tracks {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6%;
    padding: 4%;
  }
  .track {
    --r: clamp(36px, 22cqh, 80px);
    position: relative;
    height: var(--r);
    border-bottom: 4px dashed var(--p1);
  }
  .track.right {
    border-color: var(--p2);
  }
  .runner {
    position: absolute;
    bottom: 0;
    transition: left 0.08s;
    z-index: 1;
  }
  .goal {
    position: absolute;
    right: 0;
    bottom: 0;
    height: 100%;
    opacity: 0.85;
  }
  /* 딱 멈추기 */
  .bars {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 10%;
    padding: 0 6%;
  }
  .barwrap {
    display: grid;
    grid-template-columns: auto 1fr 4em;
    align-items: center;
    gap: 10px;
  }
  .bar {
    position: relative;
    height: clamp(26px, 14cqh, 48px);
    border-radius: 999px;
    background: linear-gradient(90deg, #ffd0d0, #fff4d6 35%, #fff4d6 65%, #ffd0d0);
    border: 3px solid var(--p1);
  }
  .bar.right {
    border-color: var(--p2);
  }
  .zone {
    position: absolute;
    left: 42%;
    width: 16%;
    top: 0;
    bottom: 0;
    background: #8fe3cf;
  }
  .needle {
    position: absolute;
    top: -8px;
    bottom: -8px;
    width: 6px;
    margin-left: -3px;
    border-radius: 3px;
    background: var(--ink);
  }
  .needle.done {
    background: var(--accent);
    width: 8px;
    margin-left: -4px;
  }
  .pts {
    font-size: clamp(14px, 6cqh, 22px);
  }
  /* 먼저 누르기 */
  .react {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .react img {
    width: clamp(80px, 55cqmin, 220px);
    height: clamp(80px, 55cqmin, 220px);
    object-fit: contain;
  }
  .react img.real {
    animation: boing 0.25s;
  }
  .react b {
    font-size: clamp(24px, 12cqmin, 48px);
    color: var(--accent);
  }
  .dots {
    font-size: clamp(18px, 8cqmin, 32px);
    color: var(--ink-soft);
  }
  /* 박자 맞추기 */
  .lanes {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8%;
    padding: 0 14%;
  }
  .lane {
    position: relative;
    background: color-mix(in srgb, var(--p1) 18%, white);
    border-radius: 16px;
  }
  .lane.right {
    background: color-mix(in srgb, var(--p2) 18%, white);
  }
  .note {
    position: absolute;
    left: 50%;
    width: clamp(22px, 12cqh, 44px);
    aspect-ratio: 1;
    translate: -50% -50%;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 3px 0 #d98f1f;
  }
  .line {
    position: absolute;
    left: 0;
    right: 0;
    top: 85%;
    height: 4px;
    background: var(--ink);
    opacity: 0.6;
  }
  .cnt {
    position: absolute;
    top: 6px;
    left: 0;
    right: 0;
    text-align: center;
    font-size: clamp(13px, 6cqh, 20px);
  }
  .fl {
    position: absolute;
    left: 0;
    right: 0;
    top: 90%;
    text-align: center;
    font-size: clamp(11px, 5cqh, 16px);
  }
  /* 세로 화면: 판 위, 단추 아래 */
  @container stage (aspect-ratio < 1) {
    .wrap {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: minmax(0, 1fr) minmax(120px, 30%);
      grid-template-areas: 'field field' 'p0 p1';
    }
  }
  @keyframes boing {
    50% {
      transform: scale(1.12);
    }
  }
</style>
