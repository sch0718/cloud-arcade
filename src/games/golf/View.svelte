<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { fieldBox, LEVELS, toLocal, type Level } from '../field';
  import { aim as cpuAim, aimLength, BALL, CLUBS, COURSES, CUP, H, init, shoot, totals, W, type Club, type Roll, type State } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg = { k: 'shot'; c: Club; a: number; p: number };

  const seed = untrack(() => net?.seed ?? newSeed());
  const rng = makeRng(seed ^ 0x51ed27);
  let s = $state<State>(init(seed));
  let anim = $state<{ roll: Roll; k: number; who: Side; next: State; holeDone: boolean; after: number } | null>(null);
  const DECOR: { src: string; x: number; y: number; s: number }[][] = [
    [{ src: 'eiffel', x: 660, y: -35, s: 220 }],
    [{ src: 'orsay', x: 660, y: 20, s: 230 }, { src: 'cite', x: 40, y: 300, s: 250 }],
    [{ src: 'plaza-espana', x: -40, y: 354, s: 190 }],
    [{ src: 'sagrada', x: 825, y: -56, s: 172 }],
    [{ src: 'beach', x: 645, y: -62, s: 190 }],
    [{ src: 'montmartre', x: 826, y: 380, s: 174 }],
  ];
  const holeIntro = (hole: number) => `${hole + 1}홀 · ${COURSES[hole].name} · 기준 ${COURSES[hole].par}타`;
  let intro = $state<string | null>(holeIntro(0));
  /** 홀 끝 알림 */
  let banner = $state<string | null>(null);
  let bannerTimer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let level = $state<Level>(load('golf:level', 'easy'));
  const sides = [0, 1] as const;
  const degree = Math.PI / 180;
  const towardsCup = ({ hole, pos, turn }: State) => {
    const [x, y] = pos[turn];
    const [cx, cy] = COURSES[hole].cup;
    return Math.atan2(cy - y, cx - x);
  };
  let clubs = $state<[Club, Club]>(['putter', 'putter']);
  let angle = $state(untrack(() => towardsCup(s)));
  let gauge = $state<{ t: number } | null>(null);
  const power = $derived(gauge ? 1 - Math.abs(((gauge.t / 0.8) % 2) - 1) : 0);
  const degrees = $derived(((Math.round(angle / degree) % 360) + 360) % 360);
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
  const busy = $derived(!!anim || !!intro || !!banner);
  const mine = $derived(!busy && !s.over && isLocal(players[s.turn]));
  const canAim = $derived(mine && !paused && !gauge);
  const aimLen = $derived(mine ? (clubs[s.turn] === 'putter' ? aimLength(s.hole, $state.snapshot(s.pos[s.turn]), angle) : 90) : 0);
  const sum = $derived(totals($state.snapshot(s)));
  const parTotal = COURSES.reduce((total, course) => total + course.par, 0);
  function score(i: Side) {
    const par = COURSES.slice(0, s.card[i].length).reduce((total, course) => total + course.par, 0);
    const diff = sum[i] - par;
    return `${sum[i]} (${diff === 0 ? '±0' : diff > 0 ? `+${diff}` : diff})`;
  }

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`⛳ ${sum[0] + (s.over ? 0 : s.strokes[0])}타`, `⛳ ${sum[1] + (s.over ? 0 : s.strokes[1])}타`],
      text: `${s.hole + 1}/${COURSES.length}홀 ${c.name} · 기준 ${c.par}타 · ${name(s.turn)} 차례`,
    });
  });

  $effect(() => {
    if (!intro || banner) return;
    const t = setTimeout(() => (intro = null), 1400);
    return () => clearTimeout(t);
  });

  function doShot(c: Club, a: number, p: number, fromPeer = false) {
    if (busy || paused || s.over) return;
    const i = s.turn;
    if (!fromPeer && !isLocal(players[i]) && !players[i].cpu) return;
    const r = shoot($state.snapshot(s) as State, c, a, p);
    anim = { roll: r.roll, k: 0, who: i, next: r.s, holeDone: r.holeDone, after: 0 };
    play('place');
    if (!fromPeer && isLocal(players[i])) net?.send({ k: 'shot', c, a, p } satisfies Msg);
  }

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!paused) {
        if (gauge) gauge.t += dt;
        if (anim) stepAnim(dt);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(bannerTimer);
      clearTimeout(endTimer);
    };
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
    if (a.after < (a.roll.penalty ? 0.9 : a.roll.inCup ? 0.6 : 0.25)) return;
    const prevS = s;
    s = a.next;
    anim = null;
    if (s.hole !== prevS.hole) {
      clubs = ['putter', 'putter'];
      intro = holeIntro(s.hole);
    }
    if (s.hole !== prevS.hole || s.turn !== prevS.turn) {
      gauge = null;
      angle = towardsCup(s);
    }
    if (a.holeDone) {
      const strokes = [s.card[0].at(-1), s.card[1].at(-1)];
      banner = `${COURSES[prevS.hole].name} 끝! ${name(0)} ${strokes[0]}타 · ${name(1)} ${strokes[1]}타`;
      bannerTimer = setTimeout(() => (banner = null), 2000);
    }
    if (s.over) {
      const t = sum;
      play('win');
      endTimer = setTimeout(() => onEnd(s.winner, `${t[0]}타 : ${t[1]}타`), 2200);
    }
  }

  // CPU
  $effect(() => {
    if (paused || busy || s.over || !players[s.turn].cpu) return;
    const snap = $state.snapshot(s) as State;
    const t = setTimeout(() => {
      const r = cpuAim(snap, rng, level);
      doShot(r.club, r.angle, r.power);
    }, 900);
    return () => clearTimeout(t);
  });

  // 상대 폰: 이 폰이 아직 굴러가는 중이면 기다렸다가 친다
  let pending = $state<Msg[]>([]);
  $effect(() =>
    net?.on((m) => {
      const x = m as Msg;
      if (x?.k === 'shot') pending.push(x);
    }),
  );
  $effect(() => {
    if (busy || paused || !pending.length) return;
    const x = pending.shift()!;
    doShot(x.c, x.a, x.p, true);
  });

  let pointer: number | null = null;
  function aimAt(e: PointerEvent) {
    if (!canAim || pointer !== e.pointerId) return;
    const q = toLocal(g, e);
    const [x, y] = s.pos[s.turn];
    angle = Math.atan2(q.y - y, q.x - x);
  }
  function pdown(e: PointerEvent) {
    if (!canAim || pointer !== null || e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    aimAt(e);
  }
  function pend(e: PointerEvent) {
    if (pointer === e.pointerId) pointer = null;
  }

  function chooseClub(club: Club) {
    if (canAim) clubs[s.turn] = club;
  }
  function turnAim(dir: number) {
    if (canAim) angle += dir * degree;
  }
  function hit() {
    if (!mine || paused) return;
    if (!gauge) {
      gauge = { t: 0 };
      return;
    }
    const p = Math.max(0.05, power);
    gauge = null;
    doShot(clubs[s.turn], angle, p);
  }

  function onkeydown(e: KeyboardEvent) {
    const hitKey = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
    const arrow = e.code === 'ArrowLeft' || e.code === 'ArrowRight';
    // 화살표는 누르고 있으면 계속 돌고, 나머지 키의 반복 입력은 무시한다
    if (e.repeat && !arrow) {
      if (hitKey) e.preventDefault();
      return;
    }
    if (!mine || paused || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    if (hitKey) {
      if (e.target instanceof Element && e.target.closest('button, summary')) return;
      e.preventDefault();
      hit();
      return;
    }
    if (!canAim) return;
    if (arrow) {
      e.preventDefault();
      turnAim(e.code === 'ArrowLeft' ? -1 : 1);
    } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
      e.preventDefault();
      chooseClub(CLUBS[Number(e.code.at(-1)) - 1].id);
    }
  }

  const ballAt = (i: Side): [number, number] | null => {
    if (anim && anim.who === i) {
      if (anim.roll.penalty && anim.after > 0) return anim.roll.end;
      return anim.roll.path[Math.floor(anim.k)];
    }
    if (s.done[i]) return null;
    return s.pos[i];
  };
  const poly = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ');
  const upright = $derived(portrait ? 90 : 0);
  const airHeight = (k: number, air: number) => k < air ? Math.sin((Math.PI * k) / air) * 70 : 0;
  const lift = ([x, y]: [number, number], h: number): [number, number] => portrait ? [x + h, y] : [x, y - h];
  const trail = $derived.by(() => {
    if (!anim) return '';
    const { path, air } = anim.roll;
    return poly(path.slice(0, Math.floor(anim.k) + 1).map((p, k) => lift(p, airHeight(k, air))));
  });
  const penaltyText = $derived(anim?.after && anim.roll.penalty ? (anim.roll.penalty === 'water' ? '퐁당! +1타' : 'OB! +1타') : null);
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
      onpointermove={aimAt}
      onlostpointercapture={pend}
    >
      <g bind:this={g} transform={box.t}>
        <defs>
          <pattern id="golf-mow" width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect width="56" height="56" fill="#8fd69a" />
            <rect width="28" height="56" fill="#9fe0a8" />
          </pattern>
          <pattern id="golf-grassbg" width="18" height="18" patternUnits="userSpaceOnUse">
            <rect width="18" height="18" fill="#cfe9c4" />
            <path d="M3 14l2-5M10 16l1-5M14 9l2-4" stroke="#b6dca8" stroke-width="1.4" />
          </pattern>
          <linearGradient id="golf-water" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#7fd0f2" />
            <stop offset="1" stop-color="#4aa8de" />
          </linearGradient>
          <filter id="golf-sh" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#3c5a3a" flood-opacity=".35" />
          </filter>
          <radialGradient id="golf-ballg" cx=".35" cy=".35" r=".7">
            <stop offset="0" stop-color="#fff" />
            <stop offset="1" stop-color="#dfe3ea" />
          </radialGradient>
          <radialGradient id="golf-bump" cx=".4" cy=".35" r=".7">
            <stop offset="0" stop-color="#ffd0e0" />
            <stop offset="1" stop-color="#f08bb0" />
          </radialGradient>
          <pattern id="golf-sand" width="18" height="16" patternUnits="userSpaceOnUse">
            <rect width="18" height="16" fill="#f3dca6" />
            <circle cx="4" cy="5" r="1" fill="#d8b778" />
            <circle cx="12" cy="12" r="1.2" fill="#e1c58e" />
          </pattern>
        </defs>
        {#snippet fence(points: string, surface: string)}
          <polygon {points} fill="#8c6a4a" filter="url(#golf-sh)" />
          <polygon {points} fill="none" stroke="#c49a6c" stroke-width="22" stroke-linejoin="round" />
          <polygon {points} fill="none" stroke="#e0bf93" stroke-width="8" stroke-linejoin="round" transform="translate(-2 -3)" />
          <polygon {points} fill={surface} />
        {/snippet}

        <rect width={W} height={H} fill="url(#golf-grassbg)" />
        {#each DECOR[s.hole] as { src, x, y, s: size } (src)}
          <image href="art/places/{src}.png" {x} {y} width={size} height={size} opacity=".9" />
        {/each}
        {@render fence(poly(c.outline), 'url(#golf-mow)')}
        {#each c.sand ?? [] as [x, y, w, h], k (k)}
          <rect {x} {y} width={w} height={h} rx="30" fill="url(#golf-sand)" />
        {/each}
        {#each c.blocks ?? [] as b, k (k)}
          {@render fence(poly(b), '#c49a6c')}
        {/each}
        {#each c.water ?? [] as [x, y, w, h, r], k (k)}
          {@const wl = w / 8}
          <rect {x} {y} width={w} height={h} rx={r} fill="url(#golf-water)" stroke="#d7f1ff" stroke-width="5" />
          <path
            class="wave"
            d="M{x + w * 0.21} {y + h * 0.44}q{wl} -8 {wl * 2} 0t{wl * 2} 0M{x + w * 0.3} {y + h * 0.68}q{wl} -8 {wl * 2} 0t{wl * 2} 0"
            stroke="#e6f7ff"
            stroke-width="3"
            fill="none"
            stroke-linecap="round"
          />
          {#if s.hole === 2}
            <g transform="translate({x + w / 2} {y + h / 2}) rotate({upright})">
              <path d="M0 2 Q-10 -29 -24 -6 M0 2 Q10 -29 24 -6 M0 0 Q-4 -18 2 -30" fill="none" stroke="#e6f7ff" stroke-width="3" stroke-linecap="round" />
              <ellipse cy="5" rx="21" ry="5" fill="none" stroke="#e6f7ff" stroke-width="2" />
            </g>
          {/if}
        {/each}
        {#each c.bumps ?? [] as [x, y, r], k (k)}
          <circle cx={x} cy={y} {r} fill="url(#golf-bump)" filter="url(#golf-sh)" />
        {/each}
        <g transform="translate({c.cup[0]} {c.cup[1]}) rotate({upright})">
          <ellipse cx="22" cy="4" rx="22" ry="4" fill="#000" opacity=".12" />
          <ellipse cy="2" rx="17" ry="14" fill="#2c2a28" />
          <ellipse cy="-1" rx="17" ry="12" fill="#4a463f" />
          <line x1="0" y1="0" x2="0" y2="-90" stroke="#fff" stroke-width="4" />
          <g class="flag">
            <path d="M0 -90 q22 6 40 0 q-6 12 0 24 q-18 6 -40 0 Z" fill="#ff6f91" />
            <text x="18" y="-72" font-size="15" font-weight="800" fill="#fff" text-anchor="middle">{s.hole + 1}</text>
          </g>
        </g>

        {#if mine}
          {@const from = s.pos[s.turn]}
          <line
            x1={from[0]}
            y1={from[1]}
            x2={from[0] + Math.cos(angle) * aimLen}
            y2={from[1] + Math.sin(angle) * aimLen}
            class="aim"
            stroke={s.turn === 0 ? 'var(--p1)' : 'var(--p2)'}
          />
        {/if}

        {#if trail}
          <polyline points={trail} class="trail" />
        {/if}

        {#each sides as i (i)}
          {@const b = ballAt(i)}
          {#if b}
            {@const h = anim?.who === i ? airHeight(anim.k, anim.roll.air) : 0}
            {@const [x, y] = lift(b, h)}
            {@const r = BALL * (1 + h / 140)}
            <ellipse cx={portrait ? b[0] - 7 : b[0] + 2} cy={portrait ? b[1] + 2 : b[1] + 7} rx={portrait ? 5 : 11} ry={portrait ? 11 : 5} fill="#000" opacity=".2" />
            <circle cx={x} cy={y} {r} fill={i === 0 ? 'var(--p1)' : 'var(--p2)'} stroke="#fff" stroke-width="2" />
            <circle cx={x} cy={y} {r} fill="url(#golf-ballg)" opacity=".28" />
            {#if !anim && s.turn === i && !s.over}
              <circle cx={b[0]} cy={b[1]} r={BALL + 9} fill="none" stroke={i === 0 ? 'var(--p1)' : 'var(--p2)'} stroke-width="2" stroke-dasharray="4 4" />
            {/if}
          {/if}
        {/each}

        {#if penaltyText && anim}
          {@const [x, y] = anim.roll.end}
          <g transform="translate({x} {y}) rotate({upright})">
            <text y="-24" text-anchor="middle" class="penalty">{penaltyText}</text>
          </g>
        {/if}
        {#if banner || intro}
          {@const width = portrait ? 530 : 660}
          <g transform="translate({W / 2} {H / 2}) rotate({upright})">
            <rect x={-width / 2} y="-34" {width} height="68" rx="34" fill="#fffdf8" stroke="#ecd9c6" stroke-width="3" />
            <text text-anchor="middle" dy="0.35em" class="banner">{banner ?? intro}</text>
          </g>
        {/if}
      </g>
    </svg>
  </div>
  <div class="bar">
    <span class="seg clubs" role="group" aria-label="골프채">
      {#each CLUBS as club (club.id)}
        <button type="button" class:on={mine && clubs[s.turn] === club.id} aria-pressed={mine && clubs[s.turn] === club.id} disabled={!canAim} onclick={() => chooseClub(club.id)}>
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
            <line x1="26" y1="2" x2="16" y2="22" stroke="#6b7280" stroke-width="2.4" stroke-linecap="round" />
            <rect x="23" y="1" width="6" height="7" rx="2" fill="#374151" transform="rotate(25 26 4)" />
            {#if club.id === 'putter'}
              <rect x="4" y="22" width="16" height="6" rx="2" fill="#9aa3b0" />
            {:else if club.id === 'wedge'}
              <path d="M6 20 L20 18 L18 28 L6 28 Z" fill="#c9cfd8" />
              <path d="M8 22h10M8 25h9" stroke="#8b94a3" stroke-width="1" />
            {:else}
              <ellipse cx="12" cy="24" rx="9" ry="6" fill="#4b5563" />
              <ellipse cx="10" cy="22" rx="3" ry="1.6" fill="#9ca3af" />
            {/if}
          </svg>
          {club.name}
        </button>
      {/each}
    </span>
    <span class="ang">
      방향
      <button type="button" disabled={!canAim} onclick={() => turnAim(-1)} aria-label="방향 1도 줄이기">−</button>
      <b>{degrees}°</b>
      <button type="button" disabled={!canAim} onclick={() => turnAim(1)} aria-label="방향 1도 늘리기">+</button>
    </span>
    <span class="hit">
      <progress class="gauge" aria-label="샷 세기" value={power} max="1"></progress>
      <button type="button" class="go" disabled={!mine || paused} onclick={hit}>치기</button>
    </span>
    {#if players[0].cpu || players[1].cpu}
      <span class="lv">
        CPU
        {#each LEVELS as l (l.id)}
          <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
        {/each}
      </span>
    {/if}
    {#if !mine && !busy && !s.over}
      <span class="tip">{name(s.turn)} 차례예요</span>
    {/if}
  </div>
  <details class="card">
    <summary>점수표</summary>
    <table aria-label="홀별 점수">
      <thead>
        <tr><th scope="col">홀</th>{#each COURSES as course, h (course.name)}<th scope="col">{h + 1}</th>{/each}<th scope="col">합</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">기준</th>{#each COURSES as course (course.name)}<td>{course.par}</td>{/each}<td>{parTotal}</td></tr>
        {#each sides as i (i)}
          <tr>
            <th scope="row">{name(i)}</th>
            {#each COURSES as course, h (course.name)}
              {@const now = h === s.hole && !s.over}
              <td class:now>{s.card[i][h] ?? (now ? s.strokes[i] : '')}</td>
            {/each}
            <td>{score(i)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto auto;
    gap: 6px;
    padding: clamp(4px, 1cqmin, 10px);
  }
  .box {
    min-height: 0;
    min-width: 0;
  }
  .box svg {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .wave {
    animation: wave 3s ease-in-out infinite alternate;
  }
  @keyframes wave {
    from { transform: translateX(-6px); }
    to { transform: translateX(6px); }
  }
  .flag {
    transform-box: fill-box;
    transform-origin: left center;
    animation: flag 1.2s ease-in-out infinite alternate;
  }
  @keyframes flag {
    from { transform: scaleX(.9); }
    to { transform: scaleX(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .wave, .flag {
      animation: none;
    }
  }
  .trail {
    fill: none;
    stroke: #fff;
    stroke-width: 3;
    stroke-dasharray: 2 9;
    stroke-linecap: round;
    opacity: .65;
  }
  .penalty {
    font-size: 24px;
    font-weight: 800;
    fill: #723b2b;
    stroke: #fffdf8;
    stroke-width: 5;
    stroke-linejoin: round;
    paint-order: stroke;
  }
  .aim {
    stroke-width: 7;
    stroke-linecap: round;
    stroke-dasharray: 2 12;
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
  .seg, .ang, .hit {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .bar button {
    min-block-size: 28px;
    min-inline-size: 28px;
    padding: 4px 7px;
    border-radius: 10px;
    background: var(--card);
  }
  .clubs button {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  .clubs .on {
    background: #fae1bf;
  }
  .ang b {
    min-inline-size: 3ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .gauge {
    inline-size: 84px;
    block-size: 12px;
    accent-color: #a85834;
  }
  .bar .go {
    background: #a85834;
    color: #fff;
  }
  .bar button:disabled {
    opacity: 0.55;
  }
  .card {
    justify-self: center;
    max-inline-size: 100%;
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--card);
    font-size: 13px;
  }
  .card summary {
    cursor: pointer;
    min-block-size: 24px;
    align-content: center;
  }
  .card table {
    border-collapse: collapse;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .card th, .card td {
    padding: 2px clamp(3px, 1cqi, 10px);
  }
  .card td:last-child {
    white-space: nowrap;
  }
  .now {
    opacity: 0.55;
  }
  @media (pointer: coarse) {
    .bar button, .card summary {
      min-block-size: 44px;
      min-inline-size: 44px;
    }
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
