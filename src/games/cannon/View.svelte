<script lang="ts">
  import { onMount } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { aim as cpuAim, BLAST, body, COL, dirOf, fire, H, HP, init, trace, W, WIND_MAX, type Level, type Shot, type State } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg = { k: 'fire'; a: number; p: number };

  const seed = net?.seed ?? newSeed();
  const rng = makeRng(seed ^ 0x27d4eb2f);
  let s = $state<State>(init(seed));
  let aims = $state([
    { a: 45, p: 0.6 },
    { a: 45, p: 0.6 },
  ]);
  /** 날아가는 중: 경로와 다음 판 */
  let anim = $state<{ shot: Shot; k: number; next: State; dmg: [number, number]; boomT: number } | null>(null);
  let ended = false;
  let svg: SVGSVGElement;
  let drag = $state<{ x: number; y: number } | null>(null);

  const LEVELS: { id: Level; label: string }[] = [
    { id: 'easy', label: '쉬움' },
    { id: 'normal', label: '보통' },
    { id: 'hard', label: '어려움' },
  ];
  let level = $state<Level>(load('cannon:level', 'easy'));
  function setLevel(l: Level) {
    level = l;
    save('cannon:level', l);
  }

  const name = (i: Side) => charById(players[i].char).name;
  const mine = $derived(!anim && !s.over && isLocal(players[s.turn]));

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`❤️ ${s.hp[0]}`, `❤️ ${s.hp[1]}`],
      text: anim ? '슈웅~' : `${name(s.turn)} 차례 · 뒤로 당겼다 놓아요`,
    });
  });

  function doFire(a: number, p: number, fromPeer = false) {
    if (anim || s.over) return;
    const i = s.turn;
    if (!fromPeer && !isLocal(players[i]) && !players[i].cpu) return;
    aims[i] = { a, p };
    const r = fire($state.snapshot(s) as State, a, p);
    anim = { shot: r.shot, k: 0, next: r.s, dmg: r.dmg, boomT: 0 };
    play('pop');
    if (!fromPeer && isLocal(players[i])) net?.send({ k: 'fire', a, p } satisfies Msg);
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
    const last = a.shot.parts[0].path.length - 1;
    if (a.k < last) {
      a.k = Math.min(last, a.k + dt * 60 * 1.3);
      if (a.k >= last && a.shot.parts[0].boom) play('hit');
      return;
    }
    a.boomT += dt;
    if (a.boomT < (a.shot.parts[0].boom ? 0.7 : 0.2)) return;
    s = a.next;
    anim = null;
    if (s.over && !ended) {
      ended = true;
      setTimeout(() => onEnd(s.winner, `체력 ${s.hp[0]} : ${s.hp[1]}`), 900);
    }
  }

  // CPU
  $effect(() => {
    if (paused || anim || s.over || !players[s.turn].cpu) return;
    const snap = $state.snapshot(s) as State;
    const t = setTimeout(() => {
      const r = cpuAim(snap, rng, level);
      doFire(r.angle, r.power);
    }, 1100);
    return () => clearTimeout(t);
  });

  // 상대 폰: 이 폰이 아직 날아가는 중이면 기다렸다가 쏜다
  let pending = $state<Msg[]>([]);
  $effect(() =>
    net?.on((a) => {
      const m = a as Msg;
      if (m.k === 'fire') pending.push(m);
    }),
  );
  $effect(() => {
    if (anim || paused || !pending.length) return;
    const m = pending.shift()!;
    doFire(m.a, m.p, true);
  });

  // ── 겨누기: 아무 데나 눌러 뒤로 당겼다 놓는다
  function toSvg(e: PointerEvent) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: pt.x, y: pt.y };
  }
  function pdown(e: PointerEvent) {
    if (!mine || paused) return;
    svg.setPointerCapture(e.pointerId);
    drag = toSvg(e);
  }
  function pmove(e: PointerEvent) {
    if (!drag) return;
    const c = toSvg(e);
    const lx = (drag.x - c.x) * dirOf(s.turn);
    const ly = drag.y - c.y;
    const len = Math.hypot(lx, ly);
    if (len < 8) return;
    aims[s.turn] = {
      a: Math.round(Math.max(0, Math.min(90, (Math.atan2(-ly, lx) * 180) / Math.PI))),
      p: Math.round(Math.min(1, len / 220) * 100) / 100,
    };
  }
  function pup() {
    if (!drag) return;
    drag = null;
    const a = aims[s.turn];
    if (a.p >= 0.08) doFire(a.a, a.p);
  }
  function nudge(da: number, dp: number) {
    if (!mine) return;
    const a = aims[s.turn];
    aims[s.turn] = { a: Math.max(0, Math.min(90, a.a + da)), p: Math.round(Math.max(0.05, Math.min(1, a.p + dp)) * 100) / 100 };
  }
  function onkeydown(e: KeyboardEvent) {
    if (!mine || paused) return;
    const m: Record<string, () => void> = {
      ArrowUp: () => nudge(1, 0),
      ArrowDown: () => nudge(-1, 0),
      ArrowRight: () => nudge(0, 0.01),
      ArrowLeft: () => nudge(0, -0.01),
      Space: () => doFire(aims[s.turn].a, aims[s.turn].p),
      Enter: () => doFire(aims[s.turn].a, aims[s.turn].p),
    };
    if (!m[e.code]) return;
    e.preventDefault();
    m[e.code]();
  }

  // ── 그리기
  const groundPath = $derived.by(() => {
    let d = `M0 ${H}`;
    s.ground.forEach((y, k) => (d += ` L${k * COL} ${y} L${(k + 1) * COL} ${y}`));
    return d + ` L${W} ${H} Z`;
  });
  /** 미리 보기: 바람 없이 처음 조금만 */
  const preview = $derived.by(() => {
    if (!mine) return [];
    const a = aims[s.turn];
    const t = trace({ ...s, wind: 0 }, a.a, a.p);
    return t.parts[0].path.slice(2, 30).filter((_, k) => k % 3 === 0);
  });
  const ball = $derived(anim ? anim.shot.parts[0].path[Math.floor(anim.k)] : null);
  const boom = $derived(anim && anim.k >= anim.shot.parts[0].path.length - 1 ? anim.shot.parts[0].boom : null);
  const windArrows = $derived('➜'.repeat(Math.ceil((Math.abs(s.wind) / WIND_MAX) * 3)));
  const mood = (i: Side) => {
    if (anim && boom && anim.dmg[i] > 0) return 'sad';
    if (s.over) return s.winner === i ? 'happy' : 'sad';
    return s.turn === i ? 'think' : 'idle';
  };
</script>

<svelte:window {onkeydown} />

<div class="wrap">
  <svg
    bind:this={svg}
    viewBox="0 0 {W} {H}"
    preserveAspectRatio="xMidYMid meet"
    role="application"
    aria-label="대포 놀이판"
    onpointerdown={pdown}
    onpointermove={pmove}
    onpointerup={pup}
    onpointercancel={() => (drag = null)}
  >
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#bfe6ff" />
        <stop offset="1" stop-color="#ffe9f2" />
      </linearGradient>
      <linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9be3b0" />
        <stop offset="0.06" stop-color="#d9b48a" />
        <stop offset="1" stop-color="#b48a64" />
      </linearGradient>
    </defs>
    <rect width={W} height={H} fill="url(#sky)" />
    <path d={groundPath} fill="url(#dirt)" stroke="#7cc995" stroke-width="3" />

    <!-- 바람 -->
    <g transform="translate({W / 2} 34)">
      <text text-anchor="middle" class="wind" transform={s.wind < 0 ? 'scale(-1 1)' : ''}>{s.wind === 0 ? '' : windArrows}</text>
      <text text-anchor="middle" y="28" class="wind-n">바람 {Math.abs(s.wind)}</text>
    </g>

    {#each [0, 1] as const as i (i)}
      {@const b = body(s, i)}
      <g transform="translate({b.x} {b.y})">
        <image href="art/chars/{players[i].char}-{mood(i)}.png" x="-36" y="-46" width="72" height="72" transform={i === 1 ? 'scale(-1 1)' : ''} />
        <rect x="-30" y="-58" width="60" height="8" rx="4" fill="#fff" stroke="#e8dccb" />
        <rect x="-30" y="-58" width={(60 * s.hp[i]) / HP} height="8" rx="4" fill={i === 0 ? 'var(--p1)' : 'var(--p2)'} />
        {#if anim && boom && anim.dmg[i] > 0}
          <text y="-66" text-anchor="middle" class="dmg">-{anim.dmg[i]}</text>
        {/if}
      </g>
    {/each}

    {#each preview as [px, py], k (k)}
      <circle cx={px} cy={py} r={4 - k * 0.3} fill="#5b4636" opacity={0.55 - k * 0.05} />
    {/each}

    {#if ball && !boom}
      <image href="art/food/macaron.png" x={ball[0] - 14} y={ball[1] - 14} width="28" height="28" />
    {/if}
    {#if boom}
      <circle cx={boom.x} cy={boom.y} r={BLAST} class="boom" />
    {/if}
  </svg>

  <p class="rotate-tip">📱 폰을 가로로 돌리면 더 크게 보여요</p>
  <div class="bar">
    {#if players[1].cpu || players[0].cpu}
      <span class="lv">
        CPU
        {#each LEVELS as l (l.id)}
          <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
        {/each}
      </span>
    {/if}
    {#if mine}
      {@const a = aims[s.turn]}
      <span class="ctl">
        각도
        <button onclick={() => nudge(-1, 0)} aria-label="각도 내리기">−</button>
        <b>{a.a}°</b>
        <button onclick={() => nudge(1, 0)} aria-label="각도 올리기">+</button>
      </span>
      <span class="ctl">
        힘
        <button onclick={() => nudge(0, -0.01)} aria-label="힘 줄이기">−</button>
        <b>{Math.round(a.p * 100)}</b>
        <button onclick={() => nudge(0, 0.01)} aria-label="힘 늘리기">+</button>
      </span>
      <button class="fire" onclick={() => doFire(a.a, a.p)}>발사!</button>
    {:else if !s.over && !anim}
      <span class="wait">{name(s.turn)} 겨누는 중…</span>
    {/if}
  </div>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto auto;
    gap: 6px;
    padding: clamp(4px, 1cqmin, 10px);
  }
  svg {
    width: 100%;
    height: 100%;
    border-radius: 16px;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .wind {
    font-size: 30px;
    fill: #5b8fd9;
  }
  .wind-n {
    font-size: 18px;
    fill: #5b4636;
  }
  .dmg {
    font-size: 24px;
    font-weight: 700;
    fill: #e0566a;
  }
  .boom {
    fill: rgb(255 210 122 / 0.7);
    stroke: #ffb27a;
    stroke-width: 4;
    animation: boom 0.6s ease-out forwards;
    transform-box: fill-box;
    transform-origin: center;
  }
  .bar {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    min-height: 40px;
  }
  .ctl,
  .lv {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--card);
    border-radius: 999px;
    padding: 3px 6px;
    font-size: 13px;
  }
  .ctl button {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 2px 0 var(--line);
    font-size: 18px;
  }
  .ctl b {
    min-width: 34px;
    text-align: center;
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
  .fire {
    padding: 8px 22px;
    border-radius: 999px;
    background: #ffd27a;
    box-shadow: 0 3px 0 var(--line);
    font-size: 17px;
    font-weight: 700;
  }
  .wait {
    color: var(--ink-soft);
    font-size: 14px;
  }
  .rotate-tip {
    display: none;
    margin: 0;
    text-align: center;
    font-size: 13px;
    color: var(--ink-soft);
  }
  @container stage (aspect-ratio < 1) {
    .rotate-tip {
      display: block;
    }
  }
  @keyframes boom {
    from {
      scale: 0.2;
      opacity: 1;
    }
    to {
      scale: 1;
      opacity: 0;
    }
  }
</style>
