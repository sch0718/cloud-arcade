<script lang="ts">
  import { onMount } from 'svelte';
  import CharFace from '../../app/CharFace.svelte';
  import type { GameProps, Side } from '../../app/types';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { DODGE, FIELD, gap, GOAL, init, NONE, REACH, tick, WINDUP, type Input, type State } from './rules';

  let { players, onHud, onEnd, paused }: GameProps = $props();

  let s = $state<State>(init());
  let ended = false;
  const name = (i: Side) => charById(players[i].char).name;

  // 누르고 있는 이동 단추, 한 번 누른 때리기·피하기
  const held: [Set<string>, Set<string>] = [new Set(), new Set()];
  const tap: [{ attack: boolean; dodge: boolean }, { attack: boolean; dodge: boolean }] = [
    { attack: false, dodge: false },
    { attack: false, dodge: false },
  ];

  $effect(() => {
    onHud({
      turn: null,
      scores: [`✋ ${s.score[0]}점`, `✋ ${s.score[1]}점`],
      text: `거리를 재다가 짝! 손이 닿는 순간 피하기 · 먼저 ${GOAL}점`,
    });
  });

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!paused && !ended) step(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  function input(i: Side, dt: number): Input {
    if (players[i].cpu) return cpu(i, dt);
    const h = held[i];
    // 화면 방향 단추를 앞뒤로 바꾼다(0번은 오른쪽이 앞, 1번은 왼쪽이 앞)
    const screen = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0);
    const move = (i === 0 ? screen : -screen) as -1 | 0 | 1;
    const r = { move, attack: tap[i].attack, dodge: tap[i].dodge };
    tap[i].attack = tap[i].dodge = false;
    return r;
  }

  function step(dt: number) {
    const before = s.event;
    s = tick(s, [input(0, dt), input(1, dt)], dt);
    const e = s.event;
    if (e && e !== before && e.age === 0) play(e.k === 'hit' ? 'hit' : e.k === 'dodged' ? 'coin' : 'flip');
    if (s.over && !ended) {
      ended = true;
      setTimeout(() => onEnd(s.winner, `${s.score[0]} : ${s.score[1]}`), 1200);
    }
  }

  // ── CPU: 손 닿는 거리 바로 바깥을 맴돌다가, 상대가 굳으면 파고들어 때린다
  const brain = [
    { want: REACH + 0.5, next: 0, dodgeAt: -1, reacted: false },
    { want: REACH + 0.5, next: 0, dodgeAt: -1, reacted: false },
  ];
  let clock = 0;
  function cpu(i: Side, dt: number): Input {
    if (i === 0 || !players[0].cpu) clock += dt;
    const b = brain[i];
    const me = s.f[i];
    const op = s.f[1 - i];
    const g = gap(s);
    // 상대가 손을 들면 반응해서 몸을 뺀다(가끔 늦거나 이르다)
    if (op.act === 'windup') {
      if (!b.reacted) {
        b.reacted = true;
        b.dodgeAt = clock + 0.1 + Math.random() * 0.4;
      }
    } else b.reacted = false;
    if (b.dodgeAt > 0 && clock >= b.dodgeAt) {
      b.dodgeAt = -1;
      if (me.act === 'idle' && g <= REACH + 0.3) return { ...NONE, dodge: true };
    }
    if (me.act !== 'idle') return NONE;
    // 상대가 굳었으면 기회
    if ((op.act === 'recover' || op.act === 'dodge') && g < REACH + 1.2) {
      if (g <= REACH - 0.2) return { ...NONE, attack: true };
      return { ...NONE, move: 1 };
    }
    if (clock >= b.next) {
      b.next = clock + 0.5 + Math.random() * 1.2;
      b.want = REACH + (Math.random() < 0.35 ? -0.5 : 0.2 + Math.random() * 0.8);
    }
    if (g <= REACH - 0.15 && Math.random() < dt * 1.6) return { ...NONE, attack: true };
    if (g > b.want + 0.15) return { ...NONE, move: 1 };
    if (g < b.want - 0.15) return { ...NONE, move: -1 };
    return NONE;
  }

  // ── 조작
  type Key = 'left' | 'right' | 'attack' | 'dodge';
  const KEYS: Record<string, [Side, Key]> = {
    KeyA: [0, 'left'],
    KeyD: [0, 'right'],
    KeyW: [0, 'attack'],
    KeyS: [0, 'dodge'],
    ArrowLeft: [1, 'left'],
    ArrowRight: [1, 'right'],
    ArrowUp: [1, 'attack'],
    ArrowDown: [1, 'dodge'],
  };
  function down(i: Side, k: Key) {
    if (players[i].cpu || paused) return;
    if (k === 'attack' || k === 'dodge') tap[i][k] = true;
    else held[i].add(k);
  }
  const up = (i: Side, k: Key) => held[i].delete(k);
  function onkeydown(e: KeyboardEvent) {
    const m = KEYS[e.code];
    if (!m) return;
    e.preventDefault();
    if (e.repeat) return;
    down(m[0], m[1]);
  }
  function onkeyup(e: KeyboardEvent) {
    const m = KEYS[e.code];
    if (m) up(m[0], m[1]);
  }
  function pd(e: PointerEvent, i: Side, k: Key) {
    e.preventDefault();
    down(i, k);
  }

  // ── 그리기
  const pct = (x: number) => (x / FIELD) * 100;
  const lift = (i: Side) => {
    const f = s.f[i];
    return f.act === 'windup' ? Math.min(1, f.t / WINDUP) : 0;
  };
  /** 손을 뻗은 거리(때린 직후 잠깐) */
  const out = (i: Side) => {
    const e = s.event;
    if (!e || e.by !== i || e.age > 0.18) return 0;
    return e.k === 'whiff' ? REACH : Math.min(gap(s), REACH) - 0.4;
  };
  const mood = (i: Side) => {
    const f = s.f[i];
    if (f.act === 'hurt') return 'sad';
    if (s.event && s.event.age < 1 && s.event.k === 'hit' && s.event.by === i) return 'happy';
    if (f.act === 'windup') return 'think';
    return 'idle';
  };
  const MSG = { hit: '짝!', dodged: '휙~ 피했다!', whiff: '헛손질' };
</script>

<svelte:window {onkeydown} {onkeyup} />

<div class="wrap">
  {#each [0, 1] as const as i (i)}
    <div class="pad" class:right={i === 1} class:cpu={players[i].cpu}>
      {#if players[i].cpu}
        <b class="cpu-label">{name(i)}<br />(CPU)</b>
      {:else}
        <button
          class="l"
          onpointerdown={(e) => pd(e, i, 'left')}
          onpointerup={() => up(i, 'left')}
          onpointercancel={() => up(i, 'left')}
          onpointerleave={() => up(i, 'left')}
          aria-label="왼쪽으로">◀</button
        >
        <button
          class="r"
          onpointerdown={(e) => pd(e, i, 'right')}
          onpointerup={() => up(i, 'right')}
          onpointercancel={() => up(i, 'right')}
          onpointerleave={() => up(i, 'right')}
          aria-label="오른쪽으로">▶</button
        >
        <button class="atk" onpointerdown={(e) => pd(e, i, 'attack')}>짝!<kbd>{i === 0 ? 'W' : '↑'}</kbd></button>
        <button class="dg" onpointerdown={(e) => pd(e, i, 'dodge')}>피하기<kbd>{i === 0 ? 'S' : '↓'}</kbd></button>
      {/if}
    </div>
  {/each}

  <section class="field panel">
    <div class="floor">
      {#each [0, 1] as const as i (i)}
        {@const f = s.f[i]}
        {@const d = i === 0 ? 1 : -1}
        <!-- 손이 닿는 거리 -->
        <span class="range" class:right={i === 1} style:left="{pct(i === 0 ? f.x : f.x - REACH)}%" style:width="{pct(REACH)}%"></span>
        <div
          class="who"
          class:hurt={f.act === 'hurt'}
          class:recover={f.act === 'recover'}
          style:left="{pct(f.x)}%"
          style:--lean="{f.act === 'dodge' ? -20 * d * Math.sin((Math.min(f.t, DODGE) / DODGE) * Math.PI) : 0}deg"
        >
          <span class="hand" style:--lift={lift(i)} style:--out="{pct(out(i))}cqw" style:--flip={d}>✋</span>
          <CharFace id={players[i].char} size="var(--face)" mood={mood(i)} />
          {#if f.act === 'hurt'}<span class="blush"></span>{/if}
        </div>
      {/each}
    </div>
    {#if s.event && s.event.age < 1}
      <p class="msg" class:good={s.event.k === 'dodged'} class:soft={s.event.k === 'whiff'}>{MSG[s.event.k]}</p>
    {/if}
    <p class="tip"><kbd>A D</kbd> <kbd>← →</kbd> 앞뒤로 · 색 띠가 손이 닿는 거리예요. 헛손질하거나 피하기를 당하면 잠깐 굳어요!</p>
  </section>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-columns: minmax(100px, 18%) 1fr minmax(100px, 18%);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: 'p0 field p1';
    gap: clamp(6px, 1.4cqmin, 12px);
    padding: clamp(6px, 1.4cqmin, 12px);
  }
  .pad {
    grid-area: p0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1.3fr 1fr;
    grid-template-areas: 'l r' 'atk atk' 'dg dg';
    gap: 6px;
  }
  .pad.right {
    grid-area: p1;
  }
  .pad.cpu {
    place-items: center;
    grid-template-areas: none;
    grid-template-columns: 1fr;
    grid-template-rows: 1fr;
  }
  .cpu-label {
    color: var(--ink-soft);
    text-align: center;
  }
  .pad button {
    border-radius: 18px;
    background: var(--card);
    box-shadow: 0 4px 0 var(--line);
    font-size: clamp(16px, 4.5cqmin, 26px);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
  }
  .pad button:active {
    transform: translateY(3px);
    box-shadow: none;
  }
  .pad .l {
    grid-area: l;
  }
  .pad .r {
    grid-area: r;
  }
  .pad .atk {
    grid-area: atk;
    background: color-mix(in srgb, var(--p1) 35%, white);
    border: 3px solid var(--p1);
  }
  .pad.right .atk {
    background: color-mix(in srgb, var(--p2) 35%, white);
    border-color: var(--p2);
  }
  .pad .dg {
    grid-area: dg;
    font-size: clamp(14px, 3.6cqmin, 20px);
  }
  .pad kbd {
    font-size: 10px;
  }
  .field {
    grid-area: field;
    position: relative;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: center;
    container-type: inline-size;
  }
  .floor {
    /* 캐릭터 폭 = 바닥 한 칸(1/10)쯤: 가장 붙어도 겹치지 않게 */
    --face: min(15cqw, 130px);
    position: relative;
    height: calc(var(--face) * 1.9);
    margin: 0 4%;
    border-bottom: 4px solid var(--line);
  }
  .range {
    position: absolute;
    bottom: -5px;
    height: 6px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--p1) 55%, transparent);
  }
  .range.right {
    bottom: -11px;
    background: color-mix(in srgb, var(--p2) 55%, transparent);
  }
  .who {
    position: absolute;
    bottom: 0;
    translate: -50% 0;
    transform-origin: 50% 100%;
    rotate: var(--lean);
  }
  .who.hurt {
    animation: shake 0.3s;
  }
  .who.recover {
    filter: saturate(0.5) brightness(0.95);
  }
  .hand {
    position: absolute;
    z-index: 2;
    top: 20%;
    left: calc(50% + var(--face) * 0.42 * var(--flip) - var(--face) * 0.21);
    font-size: calc(var(--face) * 0.42);
    translate: calc(var(--out) * var(--flip)) calc(var(--lift) * -70%);
    rotate: calc(var(--lift) * -30deg * var(--flip));
    scale: var(--flip) 1;
    transition: translate 0.06s;
  }
  .blush {
    position: absolute;
    top: 45%;
    left: 30%;
    width: 40%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: rgb(255 90 110 / 0.45);
  }
  .msg {
    position: absolute;
    top: 6%;
    left: 0;
    right: 0;
    margin: 0;
    text-align: center;
    color: #e0566a;
    font-size: clamp(22px, 7cqw, 42px);
    animation: pop 0.25s;
  }
  .msg.good {
    color: #3bb59a;
  }
  .msg.soft {
    color: var(--ink-soft);
    font-size: clamp(16px, 4cqw, 26px);
  }
  .tip {
    position: absolute;
    bottom: 4px;
    left: 0;
    right: 0;
    margin: 0;
    padding: 0 6px;
    text-align: center;
    font-size: 12px;
    color: var(--ink-soft);
  }
  @media (pointer: coarse) {
    .tip kbd {
      display: none;
    }
  }
  @container stage (aspect-ratio < 1) {
    .wrap {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: minmax(0, 1fr) minmax(170px, 34%);
      grid-template-areas: 'field field' 'p0 p1';
    }
  }
  @keyframes shake {
    25% {
      translate: calc(-50% - 6px) 0;
    }
    75% {
      translate: calc(-50% + 6px) 0;
    }
  }
  @keyframes pop {
    from {
      scale: 0.6;
    }
  }
</style>
