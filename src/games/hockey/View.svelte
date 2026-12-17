<script lang="ts">
  import { onMount } from 'svelte';
  import type { GameProps, Side } from '../../app/types';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { fieldBox, LEVELS, toLocal, type Level } from '../field';
  import { cpuTarget, CPU_SPEED, GOAL_TO, GOAL_W, H, HAND_SPEED, init, MAL, PUCK, step, W, type State, type Target } from './sim';

  let { players, onHud, onEnd, paused }: GameProps = $props();

  let s = $state<State>(init(Math.random() < 0.5 ? 0 : 1));
  let ended = false;
  let level = $state<Level>(load('hockey:level', 'easy'));
  function setLevel(l: Level) {
    level = l;
    save('hockey:level', l);
  }

  let boxW = $state(0);
  let boxH = $state(0);
  const portrait = $derived(boxH > boxW);
  const box = $derived(fieldBox(W, H, portrait));
  let g: SVGGElement;

  $effect(() => {
    onHud({
      turn: null,
      scores: [`🏒 ${s.score[0]}`, `🏒 ${s.score[1]}`],
      text: `내 쪽에서 손가락으로 채를 움직여요 · 먼저 ${GOAL_TO}점`,
    });
  });

  // 손가락·키보드가 가리키는 곳
  const targets: [Target, Target] = [null, null];
  const fingers = new Map<number, Side>();
  const keys = new Set<string>();
  const cpuThink = [0, 0];
  const REACT: Record<Level, number> = { easy: 0.2, normal: 0.1, hard: 0.04 };

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - prev) / 1000);
      prev = now;
      if (!paused && !ended) tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  const KEYMAP: [Side, string, number, number][] = [
    [0, 'KeyW', 0, -1],
    [0, 'KeyS', 0, 1],
    [0, 'KeyA', -1, 0],
    [0, 'KeyD', 1, 0],
    [1, 'ArrowUp', 0, -1],
    [1, 'ArrowDown', 0, 1],
    [1, 'ArrowLeft', -1, 0],
    [1, 'ArrowRight', 1, 0],
  ];

  function tick(dt: number) {
    const speed: [number, number] = [HAND_SPEED, HAND_SPEED];
    for (const i of [0, 1] as Side[]) {
      if (players[i].cpu) {
        speed[i] = CPU_SPEED[level];
        cpuThink[i] -= dt;
        if (cpuThink[i] <= 0) {
          cpuThink[i] = REACT[level];
          targets[i] = cpuTarget(s, i, level);
        }
        continue;
      }
      let dx = 0;
      let dy = 0;
      for (const [side, code, kx, ky] of KEYMAP) if (side === i && keys.has(code)) ((dx += kx), (dy += ky));
      if (dx || dy) {
        const m = s.mal[i];
        targets[i] = { x: m.x + dx * 60, y: m.y + dy * 60 };
        speed[i] = 650;
      }
    }
    const before = { vx: s.puck.vx, vy: s.puck.vy, sc: s.score[0] + s.score[1] };
    step(s, targets, dt, speed);
    if (s.score[0] + s.score[1] !== before.sc) play('coin');
    else if (Math.hypot(s.puck.vx - before.vx, s.puck.vy - before.vy) > 250) play('hit');
    if (s.over && !ended) {
      ended = true;
      play('win');
      setTimeout(() => onEnd(s.winner, `${s.score[0]} : ${s.score[1]}`), 1200);
    }
  }

  function sideAt(x: number): Side {
    return x < W / 2 ? 0 : 1;
  }
  function pdown(e: PointerEvent) {
    if (paused) return;
    const p = toLocal(g, e);
    const i = sideAt(p.x);
    if (players[i].cpu || players[i].remote) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, i);
    targets[i] = p;
  }
  function pmove(e: PointerEvent) {
    const i = fingers.get(e.pointerId);
    if (i === undefined) return;
    targets[i] = toLocal(g, e);
  }
  function pup(e: PointerEvent) {
    fingers.delete(e.pointerId);
  }
  function onkeydown(e: KeyboardEvent) {
    if (!KEYMAP.some((k) => k[1] === e.code)) return;
    e.preventDefault();
    keys.add(e.code);
  }
  function onkeyup(e: KeyboardEvent) {
    keys.delete(e.code);
  }

  const goalFlash = $derived(s.wait > 0 && s.lastGoal !== null && s.score[0] + s.score[1] > 0);
  const upright = $derived(portrait ? 90 : 0);
</script>

<svelte:window {onkeydown} {onkeyup} />

<div class="wrap">
  <div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
    <svg
      viewBox={box.vb}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="에어하키 판"
      onpointerdown={pdown}
      onpointermove={pmove}
      onpointerup={pup}
      onpointercancel={pup}
    >
      <g bind:this={g} transform={box.t}>
        <rect x="0" y="0" width={W} height={H} rx="40" class="table" />
        <rect x="0" y="0" width={W / 2} height={H} rx="40" fill="var(--p1)" opacity="0.08" />
        <rect x={W / 2} y="0" width={W / 2} height={H} rx="40" fill="var(--p2)" opacity="0.08" />
        <line x1={W / 2} y1="0" x2={W / 2} y2={H} class="mark" />
        <circle cx={W / 2} cy={H / 2} r="80" class="mark" fill="none" />
        <rect x="-14" y={H / 2 - GOAL_W / 2} width="22" height={GOAL_W} rx="8" fill="var(--p1)" />
        <rect x={W - 8} y={H / 2 - GOAL_W / 2} width="22" height={GOAL_W} rx="8" fill="var(--p2)" />

        {#each [0, 1] as const as i (i)}
          {@const m = s.mal[i]}
          <g transform="translate({m.x} {m.y})">
            <circle r={MAL} fill={i === 0 ? 'var(--p1)' : 'var(--p2)'} stroke="#fff" stroke-width="6" />
            <image
              href="art/chars/{players[i].char}-{s.over ? (s.winner === i ? 'happy' : 'sad') : 'idle'}.png"
              x={-MAL * 0.8}
              y={-MAL * 0.8}
              width={MAL * 1.6}
              height={MAL * 1.6}
              transform="rotate({upright})"
            />
          </g>
        {/each}

        <g transform="translate({s.puck.x} {s.puck.y}) rotate({upright})">
          <image href="art/food/macaron.png" x={-PUCK * 1.15} y={-PUCK * 1.15} width={PUCK * 2.3} height={PUCK * 2.3} />
        </g>

        {#if goalFlash}
          <g transform="translate({W / 2} {H / 2}) rotate({upright})">
            <text text-anchor="middle" dy="0.35em" class="goal">골! 🎉</text>
          </g>
        {/if}
      </g>
    </svg>
  </div>
  {#if players[0].cpu || players[1].cpu}
    <div class="bar">
      <span class="lv">
        CPU
        {#each LEVELS as l (l.id)}
          <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
        {/each}
      </span>
    </div>
  {/if}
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
  .table {
    fill: #f4fbff;
    stroke: #bfe0f5;
    stroke-width: 10;
  }
  .mark {
    stroke: #cfe6f5;
    stroke-width: 5;
  }
  .goal {
    font-size: 64px;
    font-weight: 800;
    fill: #ff7aa0;
  }
  .bar {
    display: flex;
    justify-content: center;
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
