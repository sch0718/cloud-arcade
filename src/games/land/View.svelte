<script lang="ts">
  import { onMount } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { fieldBox, LEVELS, toLocal, type Level } from '../field';
  import { CELL, flick, flickTo, GX, GY, H, init, MAX_FLICKS, MAXD, percent, place, planTurn, STONE, TURNS, W, type Plan, type State } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg = { k: 'place'; x: number; y: number } | { k: 'flick'; a: number; p: number };
  type P = [number, number];

  const rng = makeRng((net?.seed ?? newSeed()) ^ 0x1a9d);
  let s = $state<State>(init());
  let anim = $state<{ from: P; to: P; t: number; next: State } | null>(null);
  let banner = $state<string | null>(null);
  let ended = false;
  let level = $state<Level>(load('land:level', 'easy'));
  function setLevel(l: Level) {
    level = l;
    save('land:level', l);
  }

  let boxW = $state(0);
  let boxH = $state(0);
  const portrait = $derived(boxH > boxW);
  const box = $derived(fieldBox(W, H, portrait));
  let g: SVGGElement;

  const name = (i: Side) => charById(players[i].char).name;
  const busy = $derived(!!anim || !!banner);
  const mine = $derived(!busy && !s.over && isLocal(players[s.turn]));
  const left = $derived(MAX_FLICKS - Math.max(0, s.path.length - 1));

  $effect(() => {
    const round = Math.min(TURNS, Math.floor(s.played / 2) + 1);
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`🪨 ${percent(s, 0)}%`, `🪨 ${percent(s, 1)}%`],
      text: s.over
        ? '끝!'
        : `${round}/${TURNS}판 · ${name(s.turn)} 차례 · ${s.phase === 'place' ? '내 땅을 눌러 돌을 놓아요' : `튕기기 ${left}번 남음, 내 땅으로 돌아와요`}`,
    });
  });

  function act(m: Msg, fromPeer = false) {
    if (busy || s.over) return;
    const i = s.turn;
    if (!fromPeer && !isLocal(players[i]) && !players[i].cpu) return;
    if (m.k === 'place') {
      const n = place($state.snapshot(s) as State, m.x, m.y);
      if (!n) return;
      s = n;
      play('place');
    } else {
      if (s.phase !== 'flick') return;
      const from = s.path[s.path.length - 1] as P;
      const r = flick($state.snapshot(s) as State, m.a, m.p);
      anim = { from, to: r.stop, t: 0, next: r.s };
      play('flip');
    }
    if (!fromPeer && isLocal(players[i])) net?.send(m);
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
    a.t += dt / 0.55;
    if (a.t < 1.25) return;
    const before = s.played;
    s = a.next;
    anim = null;
    if (s.played > before && s.last) {
      const l = s.last;
      banner =
        l.why === 'ok'
          ? `${name(l.who)} 땅 +${l.gained}칸!`
          : l.why === 'out'
            ? '앗, 판 밖으로 나갔어요'
            : l.why === 'foe'
              ? '앗, 상대 땅에 멈췄어요'
              : '세 번 안에 못 돌아왔어요';
      play(l.why === 'ok' ? 'coin' : 'bad');
      setTimeout(() => (banner = null), 1500);
    } else play('click');
    if (s.over && !ended) {
      ended = true;
      setTimeout(() => {
        play('win');
        onEnd(s.winner, `땅 ${percent(s, 0)}% : ${percent(s, 1)}%`);
      }, 1700);
    }
  }

  // CPU
  let plan: Plan | null = null;
  $effect(() => {
    if (paused || busy || s.over || !players[s.turn].cpu) return;
    const snap = $state.snapshot(s) as State;
    const t = setTimeout(() => {
      if (snap.phase === 'place') {
        plan = planTurn(snap, rng, level);
        act({ k: 'place', x: plan.start[0], y: plan.start[1] });
      } else {
        plan ??= planTurn(snap, rng, level);
        const to = plan.via[snap.path.length - 1] ?? plan.start;
        const f = flickTo(snap.path[snap.path.length - 1] as P, to, rng, level);
        act({ k: 'flick', a: f.angle, p: f.power });
      }
    }, 800);
    return () => clearTimeout(t);
  });

  // 상대 폰: 이 폰이 아직 움직이는 중이면 기다렸다가 둔다
  let pending = $state<Msg[]>([]);
  $effect(() => net?.on((m) => pending.push(m as Msg)));
  $effect(() => {
    if (busy || paused || !pending.length) return;
    act(pending.shift()!, true);
  });

  // ── 조작: 놓기는 내 땅을 누르고, 튕기기는 아무 데나 눌러 반대로 당겼다 놓는다
  let drag = $state<{ x: number; y: number } | null>(null);
  let aimNow = $state<{ a: number; p: number } | null>(null);
  function pdown(e: PointerEvent) {
    if (!mine || paused) return;
    const q = toLocal(g, e);
    if (s.phase === 'place') {
      act({ k: 'place', x: q.x, y: q.y });
      return;
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag = q;
    aimNow = null;
  }
  function pmove(e: PointerEvent) {
    if (!drag) return;
    const q = toLocal(g, e);
    const dx = drag.x - q.x;
    const dy = drag.y - q.y;
    const len = Math.hypot(dx, dy);
    aimNow = len < 10 ? null : { a: Math.atan2(dy, dx), p: Math.min(1, len / 240) };
  }
  function pup() {
    if (!drag) return;
    drag = null;
    if (aimNow) act({ k: 'flick', a: aimNow.a, p: aimNow.p });
    aimNow = null;
  }

  // ── 그리기: 칸을 줄마다 이어 붙여 한 길로
  function landPath(cells: number[], who: number) {
    let d = '';
    for (let gy = 0; gy < GY; gy++) {
      let run = -1;
      for (let gx = 0; gx <= GX; gx++) {
        const on = gx < GX && cells[gy * GX + gx] === who;
        if (on && run < 0) run = gx;
        if (!on && run >= 0) {
          d += `M${run * CELL} ${gy * CELL}h${(gx - run) * CELL}v${CELL}h${-(gx - run) * CELL}z`;
          run = -1;
        }
      }
    }
    return d;
  }
  const land = $derived([landPath(s.cells, 0), landPath(s.cells, 1)]);
  const ease = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;
  const stone = $derived.by<P | null>(() => {
    if (anim) {
      const k = ease(anim.t);
      return [anim.from[0] + (anim.to[0] - anim.from[0]) * k, anim.from[1] + (anim.to[1] - anim.from[1]) * k];
    }
    return s.phase === 'flick' ? (s.path[s.path.length - 1] as P) : null;
  });
  const trail = $derived.by(() => {
    const pts = (anim ? [...s.path, stone!] : s.path) as P[];
    return pts.map((p) => p.join(',')).join(' ');
  });
  const color = (i: Side) => (i === 0 ? 'var(--p1)' : 'var(--p2)');
  const upright = $derived(portrait ? 90 : 0);
</script>

<div class="wrap">
  <div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
    <svg
      viewBox={box.vb}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="땅따먹기 판"
      onpointerdown={pdown}
      onpointermove={pmove}
      onpointerup={pup}
      onpointercancel={() => ((drag = null), (aimNow = null))}
    >
      <g bind:this={g} transform={box.t}>
        <rect width={W} height={H} rx="18" class="dirt" />
        <path d={land[0]} fill="var(--p1)" opacity={mine && s.phase === 'place' && s.turn === 0 ? 0.75 : 0.5} />
        <path d={land[1]} fill="var(--p2)" opacity={mine && s.phase === 'place' && s.turn === 1 ? 0.75 : 0.5} />
        <rect width={W} height={H} rx="18" fill="none" stroke="#c99a6e" stroke-width="8" />

        {#if s.path.length > 1 || anim}
          <polyline points={trail} fill="none" stroke={color(s.turn)} stroke-width="5" stroke-dasharray="10 8" stroke-linecap="round" />
        {/if}
        {#each s.path as [x, y], k (k)}
          <circle cx={x} cy={y} r="5" fill={color(s.turn)} />
        {/each}

        {#if mine && s.phase === 'flick' && aimNow && stone}
          {@const len = 24 + aimNow.p * 120}
          <line x1={stone[0]} y1={stone[1]} x2={stone[0] + Math.cos(aimNow.a) * len} y2={stone[1] + Math.sin(aimNow.a) * len} class="aim" stroke={color(s.turn)} />
          <g transform="translate({stone[0]} {stone[1] - 28}) rotate({upright})">
            <text text-anchor="middle" class="pow">{Math.round(aimNow.p * 100)}</text>
          </g>
          <circle cx={stone[0]} cy={stone[1]} r={MAXD} fill="none" stroke="#5b4636" stroke-opacity="0.12" stroke-width="2" stroke-dasharray="6 8" />
        {/if}

        {#if stone}
          <circle cx={stone[0]} cy={stone[1]} r={STONE + 3} class="stone" />
        {/if}

        {#if banner}
          <g transform="translate({W / 2} {H / 2}) rotate({upright})">
            <rect x="-250" y="-34" width="500" height="68" rx="34" fill="#fffdf8" stroke="#ecd9c6" stroke-width="3" />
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
    <span class="tip">
      {#if mine}
        {s.phase === 'place' ? '내 땅 아무 데나 눌러 돌을 놓아요' : '아무 데나 눌러 보낼 쪽 반대로 당겼다 놓아요'}
      {:else if !busy && !s.over}
        {name(s.turn)} 생각 중…
      {/if}
    </span>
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
  .dirt {
    fill: #f1dcbc;
  }
  .stone {
    fill: #9c8f84;
    stroke: #fff;
    stroke-width: 4;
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
    font-size: 26px;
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
