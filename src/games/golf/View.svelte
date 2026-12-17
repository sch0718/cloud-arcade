<script lang="ts">
  import { onMount } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { fieldBox, LEVELS, toLocal, type Level } from '../field';
  import { aim as cpuAim, BALL, COURSES, CUP, H, init, shoot, totals, W, type Roll, type State } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg = { k: 'shot'; a: number; p: number };

  const rng = makeRng((net?.seed ?? newSeed()) ^ 0x51ed27);
  let s = $state<State>(init());
  let anim = $state<{ roll: Roll; k: number; who: Side; next: State; holeDone: boolean; after: number } | null>(null);
  /** 홀 끝 알림 */
  let banner = $state<string | null>(null);
  let ended = false;
  let level = $state<Level>(load('golf:level', 'easy'));
  function setLevel(l: Level) {
    level = l;
    save('golf:level', l);
  }

  let boxW = $state(0);
  let boxH = $state(0);
  const portrait = $derived(boxH > boxW);
  const box = $derived(fieldBox(W, H, portrait));
  let g: SVGGElement;

  const name = (i: Side) => charById(players[i].char).name;
  const c = $derived(COURSES[s.hole]);
  const busy = $derived(!!anim || !!banner);
  const mine = $derived(!busy && !s.over && isLocal(players[s.turn]));

  $effect(() => {
    const t = totals(s);
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`⛳ ${t[0] + s.strokes[0]}타`, `⛳ ${t[1] + s.strokes[1]}타`],
      text: `${s.hole + 1}/${COURSES.length}홀 ${c.name} · 기준 ${c.par}타 · ${name(s.turn)} 차례`,
    });
  });

  function doShot(a: number, p: number, fromPeer = false) {
    if (busy || s.over) return;
    const i = s.turn;
    if (!fromPeer && !isLocal(players[i]) && !players[i].cpu) return;
    const r = shoot($state.snapshot(s) as State, a, p);
    anim = { roll: r.roll, k: 0, who: i, next: r.s, holeDone: r.holeDone, after: 0 };
    play('place');
    if (!fromPeer && isLocal(players[i])) net?.send({ k: 'shot', a, p } satisfies Msg);
  }

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!paused && anim) stepAnim(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  function stepAnim(dt: number) {
    const a = anim!;
    const last = a.roll.path.length - 1;
    if (a.k < last) {
      a.k = Math.min(last, a.k + dt * 60 * 1.6);
      if (a.k >= last) play(a.roll.inCup ? 'coin' : 'click');
      return;
    }
    a.after += dt;
    if (a.after < (a.roll.inCup ? 0.6 : 0.25)) return;
    const prevS = s;
    s = a.next;
    anim = null;
    if (a.holeDone) {
      const strokes = [s.card[0].at(-1), s.card[1].at(-1)];
      banner = `${COURSES[prevS.hole].name} 끝! ${name(0)} ${strokes[0]}타 · ${name(1)} ${strokes[1]}타`;
      setTimeout(() => (banner = null), 2000);
    }
    if (s.over && !ended) {
      ended = true;
      const t = totals(s);
      play('win');
      setTimeout(() => onEnd(s.winner, `${t[0]}타 : ${t[1]}타`), 2200);
    }
  }

  // CPU
  $effect(() => {
    if (paused || busy || s.over || !players[s.turn].cpu) return;
    const snap = $state.snapshot(s) as State;
    const t = setTimeout(() => {
      const r = cpuAim(snap, rng, level);
      doShot(r.angle, r.power);
    }, 900);
    return () => clearTimeout(t);
  });

  // 상대 폰: 이 폰이 아직 굴러가는 중이면 기다렸다가 친다
  let pending = $state<Msg[]>([]);
  $effect(() =>
    net?.on((m) => {
      const x = m as Msg;
      if (x.k === 'shot') pending.push(x);
    }),
  );
  $effect(() => {
    if (busy || paused || !pending.length) return;
    const x = pending.shift()!;
    doShot(x.a, x.p, true);
  });

  // ── 겨누기: 아무 데나 눌러 치고 싶은 쪽의 반대로 당겼다 놓는다
  let drag = $state<{ x: number; y: number } | null>(null);
  let aimNow = $state<{ a: number; p: number } | null>(null);
  function pdown(e: PointerEvent) {
    if (!mine || paused) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag = toLocal(g, e);
    aimNow = null;
  }
  function pmove(e: PointerEvent) {
    if (!drag) return;
    const q = toLocal(g, e);
    const dx = drag.x - q.x;
    const dy = drag.y - q.y;
    const len = Math.hypot(dx, dy);
    aimNow = len < 10 ? null : { a: Math.atan2(dy, dx), p: Math.min(1, len / 260) };
  }
  function pup() {
    if (!drag) return;
    drag = null;
    if (aimNow) doShot(aimNow.a, aimNow.p);
    aimNow = null;
  }
  // 맥 키보드: ←→ 방향, ↑↓ 힘, 스페이스 치기
  let keyAim = $state({ a: 0, p: 0.4 });
  function onkeydown(e: KeyboardEvent) {
    if (!mine || paused) return;
    const m: Record<string, () => void> = {
      ArrowLeft: () => (keyAim.a -= 0.05),
      ArrowRight: () => (keyAim.a += 0.05),
      ArrowUp: () => (keyAim.p = Math.min(1, keyAim.p + 0.03)),
      ArrowDown: () => (keyAim.p = Math.max(0.05, keyAim.p - 0.03)),
      Space: () => doShot(keyAim.a, keyAim.p),
      Enter: () => doShot(keyAim.a, keyAim.p),
    };
    if (!m[e.code]) return;
    e.preventDefault();
    m[e.code]();
    if (e.code.startsWith('Arrow')) aimNow = { ...keyAim };
  }

  const ballAt = (i: Side): [number, number] | null => {
    if (anim && anim.who === i) return anim.roll.path[Math.floor(anim.k)];
    if (s.done[i]) return null;
    return s.pos[i];
  };
  const poly = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ');
  const upright = $derived(portrait ? 90 : 0);
</script>

<svelte:window {onkeydown} />

<div class="wrap">
  <div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
    <svg
      viewBox={box.vb}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="미니 골프 코스"
      onpointerdown={pdown}
      onpointermove={pmove}
      onpointerup={pup}
      onpointercancel={() => ((drag = null), (aimNow = null))}
    >
      <g bind:this={g} transform={box.t}>
        <rect width={W} height={H} rx="24" fill="#fff6ea" />
        <polygon points={poly(c.outline)} class="grass" />
        {#each c.sand ?? [] as [x, y, w, h], k (k)}
          <rect {x} {y} width={w} height={h} rx="30" class="sand" />
        {/each}
        {#each c.blocks ?? [] as b, k (k)}
          <polygon points={poly(b)} class="block" />
        {/each}
        {#each c.bumps ?? [] as [x, y, r], k (k)}
          <circle cx={x} cy={y} {r} class="bump" />
        {/each}
        <circle cx={c.cup[0]} cy={c.cup[1]} r={CUP} fill="#3d3a35" />
        <line x1={c.cup[0]} y1={c.cup[1]} x2={c.cup[0]} y2={c.cup[1] - 56} stroke="#8a7262" stroke-width="3" />
        <polygon points="{c.cup[0]},{c.cup[1] - 56} {c.cup[0] + 30},{c.cup[1] - 47} {c.cup[0]},{c.cup[1] - 38}" fill="#ff7aa0" />

        {#if mine && aimNow}
          {@const from = s.pos[s.turn]}
          {@const len = 30 + aimNow.p * 150}
          <line
            x1={from[0]}
            y1={from[1]}
            x2={from[0] + Math.cos(aimNow.a) * len}
            y2={from[1] + Math.sin(aimNow.a) * len}
            class="aim"
            stroke={s.turn === 0 ? 'var(--p1)' : 'var(--p2)'}
          />
          <g transform="translate({from[0]} {from[1] - 30}) rotate({upright})">
            <text text-anchor="middle" class="pow">{Math.round(aimNow.p * 100)}</text>
          </g>
        {/if}

        {#each [0, 1] as const as i (i)}
          {@const b = ballAt(i)}
          {#if b}
            <circle cx={b[0]} cy={b[1]} r={BALL} fill={i === 0 ? 'var(--p1)' : 'var(--p2)'} stroke="#fff" stroke-width="3" />
            {#if !anim && s.turn === i && !s.over}
              <circle cx={b[0]} cy={b[1]} r={BALL + 9} fill="none" stroke={i === 0 ? 'var(--p1)' : 'var(--p2)'} stroke-width="2" stroke-dasharray="4 4" />
            {/if}
          {/if}
        {/each}

        {#if banner}
          <g transform="translate({W / 2} {H / 2}) rotate({upright})">
            <rect x="-330" y="-34" width="660" height="68" rx="34" fill="#fffdf8" stroke="#ecd9c6" stroke-width="3" />
            <text text-anchor="middle" dy="0.35em" class="banner">{banner}</text>
          </g>
        {/if}
      </g>
    </svg>
  </div>
  <div class="bar">
    {#if players[0].cpu || players[1].cpu}
      <span class="lv">
        CPU
        {#each LEVELS as l (l.id)}
          <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
        {/each}
      </span>
    {/if}
    <span class="tip">{mine ? '아무 데나 눌러 치고 싶은 쪽 반대로 당겼다 놓아요' : busy ? '' : `${name(s.turn)} 겨누는 중…`}</span>
  </div>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 6px;
    padding: clamp(4px, 1cqmin, 10px);
  }
  .box {
    min-height: 0;
    min-width: 0;
  }
  svg {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .grass {
    fill: #9be3b0;
    stroke: #c99a6e;
    stroke-width: 12;
    stroke-linejoin: round;
  }
  .sand {
    fill: #f3dca6;
  }
  .block {
    fill: #c99a6e;
    stroke: #c99a6e;
    stroke-width: 6;
    stroke-linejoin: round;
  }
  .bump {
    fill: #ffb3c8;
    stroke: #ff8fb1;
    stroke-width: 5;
  }
  .aim {
    stroke-width: 7;
    stroke-linecap: round;
    stroke-dasharray: 2 12;
  }
  .pow {
    font-size: 22px;
    font-weight: 700;
    fill: #5b4636;
  }
  .banner {
    font-size: 24px;
    font-weight: 700;
    fill: #5b4636;
  }
  .bar {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    min-height: 30px;
  }
  .tip {
    font-size: 13px;
    color: var(--ink-soft);
  }
  .lv {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--card);
    border-radius: 999px;
    padding: 3px 6px;
    font-size: 13px;
  }
  .lv button {
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 999px;
    color: var(--ink-soft);
  }
  .lv button.on {
    background: var(--p2);
    color: #fff;
  }
</style>
