<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import ShellArt from './ShellArt.svelte';
  import { CHAR_SHELLS, SHELLS, type ShellId } from './shells';
  import { aim as cpuAim, BODY, body, COL, dirOf, fire, H, HP, init, MOVE, trace, W, walk, WIND_MAX, type Level, type Shot, type State } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg =
    | { k: 'fire'; x: number; shell: ShellId; a: number; p: number }
    | { k: 'walk'; x: number; m: number };

  const seed = untrack(() => net?.seed ?? newSeed());
  const rng = makeRng(seed ^ 0x27d4eb2f);
  let s = $state<State>(init(seed));
  const aims = $state<{ a: number; p: number; shell: 0 | 1 }[]>([
    { a: 45, p: 0.6, shell: 0 },
    { a: 45, p: 0.6, shell: 0 },
  ]);
  /** 날아가는 중: 경로와 다음 판 */
  let anim = $state<{
    shot: Shot;
    shell: ShellId;
    k: number;
    last: number;
    next: State;
    dmg: [number, number];
    linger: number;
  } | null>(null);
  let ended = false;
  let svg: SVGSVGElement;
  let drag = $state<{ x: number; y: number; pointer: number } | null>(null);
  let walking = $state<-1 | 0 | 1>(0);
  let walkTime = 0;
  let charging = $state<{ turn: number } | null>(null);
  let cpuPlan = $state<{ shot: number; shell: ShellId; dir: -1 | 1; left: number } | null>(null);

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
  const shotNumber = $derived(s.shot);
  const mine = $derived(!anim && !s.over && isLocal(players[s.turn]));
  const cpuWalking = $derived(
    !paused && !anim && !s.over && players[s.turn].cpu && cpuPlan?.shot === s.shot && cpuPlan.left > 0,
  );

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`❤️ ${s.hp[0]}`, `❤️ ${s.hp[1]}`],
      text: anim ? '슈웅~' : `${name(s.turn)} 차례 · 뒤로 당겼다 놓아요`,
    });
  });

  function shellFor(i: Side) {
    return CHAR_SHELLS[players[i].char][aims[i].shell];
  }

  function sendWalk() {
    if (isLocal(players[s.turn])) net?.send({ k: 'walk', x: s.x[s.turn], m: s.move } satisfies Msg);
  }
  function stopWalk() {
    if (!walking) return;
    walking = 0;
    walkTime = 0;
    sendWalk();
  }
  function cancelInput() {
    stopWalk();
    charging = null;
    drag = null;
  }

  $effect(() => {
    // 차례·일시정지·발사 상태가 바뀌면 누르고 있던 입력을 버린다.
    void shotNumber;
    void paused;
    void anim;
    untrack(cancelInput);
  });

  function doFire(a: number, p: number, shell: ShellId, x: number, fromPeer = false) {
    if (anim || s.over || paused || !Number.isFinite(a) || !Number.isFinite(p)) return;
    const i = s.turn;
    if (fromPeer ? !players[i].remote : !isLocal(players[i]) && !players[i].cpu) return;
    if (fromPeer) {
      x = Number.isFinite(x) ? Math.max(BODY, Math.min(W - BODY, x)) : s.x[i];
      const allowed = CHAR_SHELLS[players[i].char];
      if (!allowed.includes(shell)) shell = allowed[0];
    }
    cancelInput();
    aims[i] = { ...aims[i], a, p };
    s.x[i] = x;
    const snap = $state.snapshot(s) as State;
    const r = fire(snap, a, p, shell);
    anim = {
      shot: r.shot,
      shell,
      k: 0,
      last: Math.max(...r.shot.parts.map((part) => part.delay + part.path.length)),
      next: r.s,
      dmg: r.dmg,
      linger: r.shot.parts.some((part) => part.boom) ? 0.7 : 0.2,
    };
    play('pop');
    if (!fromPeer && isLocal(players[i])) net?.send({ k: 'fire', x, shell, a, p } satisfies Msg);
  }

  function fireLocal() {
    const i = s.turn;
    const { a, p } = aims[i];
    doFire(a, p, shellFor(i), s.x[i]);
  }

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!paused) {
        if (anim) stepAnim(dt);
        else if (mine) {
          if (charging) {
            const i = s.turn;
            aims[i] = { ...aims[i], p: Math.min(1, aims[i].p + dt / 1.6) };
          } else if (walking && !drag) {
            s = walk($state.snapshot(s) as State, walking, dt);
            walkTime += dt;
            if (walkTime >= 0.1) {
              walkTime -= 0.1;
              sendWalk();
            }
          }
        } else if (cpuWalking && cpuPlan) {
          s = walk($state.snapshot(s) as State, cpuPlan.dir, Math.min(dt, cpuPlan.left));
          cpuPlan.left = Math.max(0, cpuPlan.left - dt);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  function stepAnim(dt: number) {
    const a = anim!;
    if (a.k < a.last) {
      const prev = a.k;
      a.k = Math.min(a.last, prev + dt * 60 * 1.3);
      for (const part of a.shot.parts) {
        const end = part.delay + part.path.length;
        if (part.boom && prev < end && a.k >= end) play('hit');
      }
      return;
    }
    a.linger -= dt;
    if (a.linger > 0) return;
    s = a.next;
    anim = null;
    if (s.over && !ended) {
      ended = true;
      setTimeout(() => onEnd(s.winner, `체력 ${s.hp[0]} : ${s.hp[1]}`), 900);
    }
  }

  // CPU가 걸을 때 상태가 바뀌어도 이번 차례의 선택은 유지한다.
  $effect(() => {
    if (paused || anim || s.over || !players[s.turn].cpu || cpuPlan?.shot === s.shot) return;
    const shell = CHAR_SHELLS[players[s.turn].char][rng() < 0.3 ? 1 : 0];
    const willWalk = rng() < 0.3;
    const dir = willWalk && rng() < 0.5 ? -1 : 1;
    cpuPlan = { shot: s.shot, shell, dir, left: willWalk ? 0.3 + rng() * 0.5 : 0 };
  });
  $effect(() => {
    const plan = cpuPlan;
    if (paused || anim || s.over || !players[s.turn].cpu || plan?.shot !== s.shot || plan.left > 0) return;
    const t = setTimeout(() => {
      if (paused || anim || s.over || s.shot !== plan.shot) return;
      const snap = $state.snapshot(s) as State;
      const r = cpuAim(snap, rng, level, plan.shell);
      doFire(r.angle, r.power, plan.shell, snap.x[snap.turn]);
    }, 1100);
    return () => clearTimeout(t);
  });

  // 상대 폰의 입력은 날아가거나 일시정지한 동안 모아 두었다가 받은 순서대로 적용한다.
  let pending = $state<Msg[]>([]);
  $effect(() =>
    net?.on((a) => {
      const m = a as Msg;
      if (m?.k === 'fire' || m?.k === 'walk') pending.push(m);
    }),
  );
  $effect(() => {
    if (anim || paused || !pending.length) return;
    untrack(() => {
      while (!anim && !paused && pending.length) {
        const m = pending.shift()!;
        if (m.k === 'fire') {
          doFire(m.a, m.p, m.shell, m.x, true);
        } else if (!s.over && players[s.turn].remote && Number.isFinite(m.x) && Number.isFinite(m.m)) {
          s.x[s.turn] = Math.max(BODY, Math.min(W - BODY, m.x));
          s.move = Math.max(0, Math.min(MOVE, m.m));
        }
      }
    });
  });

  // ── 겨누기: 아무 데나 눌러 뒤로 당겼다 놓는다
  function toSvg(e: PointerEvent) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: pt.x, y: pt.y };
  }
  function pdown(e: PointerEvent) {
    if (!mine || paused || charging || drag || e.button !== 0) return;
    stopWalk();
    svg.setPointerCapture(e.pointerId);
    drag = { ...toSvg(e), pointer: e.pointerId };
  }
  function pmove(e: PointerEvent) {
    if (!mine || paused || drag?.pointer !== e.pointerId) return;
    const c = toSvg(e);
    const lx = (drag.x - c.x) * dirOf(s.turn);
    const ly = drag.y - c.y;
    const len = Math.hypot(lx, ly);
    if (len < 8) return;
    aims[s.turn] = {
      ...aims[s.turn],
      a: Math.round(Math.max(0, Math.min(90, (Math.atan2(-ly, lx) * 180) / Math.PI))),
      p: Math.round(Math.min(1, len / 220) * 100) / 100,
    };
  }
  function pup(e: PointerEvent) {
    if (drag?.pointer !== e.pointerId) return;
    drag = null;
    if (mine && !paused && aims[s.turn].p >= 0.08) fireLocal();
  }
  function pcancel(e: PointerEvent) {
    if (drag?.pointer === e.pointerId) drag = null;
  }
  function startWalk(dir: -1 | 1) {
    if (mine && !paused && !drag && !charging) walking = dir;
  }
  function pressWalk(e: PointerEvent, dir: -1 | 1) {
    if (e.button !== 0) return;
    // 터치의 암묵적 캡처를 풀어 단추 밖으로 나갈 때도 멈춘다.
    if (e.currentTarget instanceof HTMLElement && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    startWalk(dir);
  }
  function selectShell(shell: 0 | 1) {
    if (mine && !paused) aims[s.turn] = { ...aims[s.turn], shell };
  }
  function onkeydown(e: KeyboardEvent) {
    if (!mine || paused || e.isComposing || e.keyCode === 229) return;
    const i = s.turn;
    switch (e.code) {
      case 'ArrowLeft':
      case 'ArrowRight':
        if (!e.repeat) startWalk(e.code === 'ArrowLeft' ? -1 : 1);
        break;
      case 'ArrowUp':
      case 'ArrowDown': {
        const da = e.code === 'ArrowUp' ? 1 : -1;
        aims[i] = { ...aims[i], a: Math.max(0, Math.min(90, aims[i].a + da)) };
        break;
      }
      case 'Space':
        if (!e.repeat && !drag) {
          stopWalk();
          charging = { turn: s.shot };
          aims[i] = { ...aims[i], p: 0 };
        }
        break;
      case 'Enter':
        if (!charging && !e.repeat && aims[i].p >= 0.08) fireLocal();
        break;
      case 'Digit1':
      case 'Digit2':
        selectShell(e.code === 'Digit1' ? 0 : 1);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  function onkeyup(e: KeyboardEvent) {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (walking === (e.code === 'ArrowLeft' ? -1 : 1)) stopWalk();
    }
    if (e.code === 'Space') {
      const charge = charging;
      charging = null;
      if (charge?.turn === s.shot && mine && !paused && aims[s.turn].p >= 0.08) fireLocal();
    }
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
    const shell = shellFor(s.turn);
    const t = trace({ ...$state.snapshot(s), wind: 0 }, a.a, a.p, shell);
    const part = t.parts[SHELLS[shell].kind === 'split3' ? 1 : 0];
    return part.path.slice(2, 30).filter((_, k) => k % 3 === 0);
  });
  const flightDone = $derived(!!anim && anim.k >= anim.last);
  const sparkAngles = [0, 60, 120, 180, 240, 300];
  const walkButtons = [{ dir: -1, icon: '◀', label: '왼쪽으로 이동' }, { dir: 1, icon: '▶', label: '오른쪽으로 이동' }] as const;
  const windArrows = $derived('➜'.repeat(Math.ceil((Math.abs(s.wind) / WIND_MAX) * 3)));
  const mood = (i: Side) => {
    if (anim && flightDone && anim.dmg[i] > 0) return 'sad';
    if (s.over) return s.winner === i ? 'happy' : 'sad';
    return s.turn === i ? 'think' : 'idle';
  };
</script>

<svelte:window {onkeydown} {onkeyup} onblur={cancelInput} />

<div class="wrap">
  <svg
    class="board"
    class:paused
    bind:this={svg}
    viewBox="0 0 {W} {H}"
    preserveAspectRatio="xMidYMid meet"
    role="application"
    aria-label="대포 놀이판"
    onpointerdown={pdown}
    onpointermove={pmove}
    onpointerup={pup}
    onpointercancel={pcancel}
    onlostpointercapture={pcancel}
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
        {#if i === s.turn && (walking || cpuWalking)}
          <text y="42" text-anchor="middle" class="walk-label">걷는 중</text>
        {/if}
        {#if anim && flightDone && anim.dmg[i] > 0}
          <text y="-66" text-anchor="middle" class="dmg">-{anim.dmg[i]}</text>
        {/if}
      </g>
    {/each}

    {#each preview as [px, py], k (k)}
      <circle cx={px} cy={py} r={4 - k * 0.3} fill="#5b4636" opacity={0.55 - k * 0.05} />
    {/each}

    {#if anim}
      {#each anim.shot.parts as part}
        {@const frame = Math.floor(anim.k - part.delay)}
        {#if frame >= 0 && frame < part.path.length}
          {@const [x, y] = part.path[frame]}
          <g transform="translate({x - 15} {y - 15}) scale({30 / 64})">
            <ShellArt id={part.art} />
          </g>
        {:else if frame >= part.path.length && part.boom}
          {@const { x, y, blast } = part.boom}
          <g transform="translate({x} {y})">
            <circle r={blast} class="boom" />
            {#each sparkAngles as angle (angle)}
              <g transform="rotate({angle})">
                <circle r="4" fill={SHELLS[anim.shell].fx} class="spark" style:--spread={`${blast * 0.75}px`} />
              </g>
            {/each}
          </g>
        {/if}
      {/each}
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
      <span class="move">
        {#snippet moveButton(button: (typeof walkButtons)[number])}
          <button
            aria-label={button.label}
            class:active={walking === button.dir}
            onpointerdown={(e) => pressWalk(e, button.dir)}
            onpointerup={stopWalk}
            onpointercancel={stopWalk}
            onpointerleave={stopWalk}
          >{button.icon}</button>
        {/snippet}
        {@render moveButton(walkButtons[0])}
        <span class="gauge mv" role="meter" aria-label="남은 이동량" aria-valuemin="0" aria-valuemax={MOVE} aria-valuenow={Math.round(s.move)}>
          <i style:width={`${(s.move / MOVE) * 100}%`}></i>
        </span>
        {@render moveButton(walkButtons[1])}
        <small>이동 {Math.round(s.move)}</small>
      </span>
      <span class="seg">
        {#each [0, 1] as const as slot (slot)}
          {@const shell = CHAR_SHELLS[players[s.turn].char][slot]}
          <button class:on={a.shell === slot} aria-pressed={a.shell === slot} title={SHELLS[shell].note} onclick={() => selectShell(slot)}>
            <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true"><ShellArt id={shell} /></svg>
            {slot === 0 ? '①' : '②'} {SHELLS[shell].name}
          </button>
        {/each}
      </span>
      <span class="ang">
        각도 <b>{a.a}°</b> · 힘
        <span class="gauge" role="meter" aria-label="발사 힘" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(a.p * 100)}>
          <i style:width={`${a.p * 100}%`}></i>
        </span>
      </span>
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
  .board {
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
  .walk-label {
    fill: #5b4636;
    font-size: 18px;
    paint-order: stroke;
    stroke: #fff;
    stroke-width: 3;
  }
  .boom {
    fill: rgb(255 210 122 / 0.7);
    stroke: #ffb27a;
    stroke-width: 4;
    animation: boom 0.6s ease-out forwards;
    transform-box: fill-box;
    transform-origin: center;
  }
  .spark {
    animation: scatter 0.45s ease-out forwards;
  }
  .paused .boom,
  .paused .spark {
    animation-play-state: paused;
  }
  .bar {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    min-height: 40px;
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
  .move,
  .seg,
  .ang {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .move button,
  .seg button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 6px 12px;
    border-radius: 999px;
  }
  .move button {
    min-height: 36px;
    background: var(--card);
    box-shadow: 0 1px 0 var(--line);
    touch-action: none;
    user-select: none;
  }
  .move button.active {
    background: #d8ebfa;
  }
  .move small {
    color: var(--ink-soft);
  }
  .seg {
    gap: 4px;
    padding: 3px;
    border-radius: 999px;
    background: #f3ebe0;
  }
  .seg button.on {
    background: #fff;
    box-shadow: 0 2px 6px #b99c7a44;
    font-weight: 700;
  }
  .gauge {
    display: inline-block;
    position: relative;
    width: 140px;
    height: 14px;
    border-radius: 999px;
    background: #efe6da;
    overflow: hidden;
    vertical-align: middle;
  }
  .gauge i {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 999px;
    background: linear-gradient(90deg, #9be3b0, #ffd56a, #ff7a7a);
  }
  .gauge.mv i {
    background: linear-gradient(90deg, #8fd0f0, #7fa7e0);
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
  @keyframes scatter {
    from {
      opacity: 1;
    }
    to {
      transform: translateX(var(--spread));
      opacity: 0;
    }
  }
</style>
