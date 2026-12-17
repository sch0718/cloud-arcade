<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById, type Mood } from '../../data/characters';
  import { LEVELS, type Level } from '../field';
  import Ball from './Ball.svelte';
  import Pin from './Pin.svelte';
  import {
    BALL, END, HEAD, PINS, W, cpuThrow, frameOf, frameScores, init, marks, normThrow, roll, total,
    type Frames, type Shot, type Snap, type State, type Throw,
  } from './sim';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  type Aim = Omit<Throw, 'power'>;
  type ThrowMessage = { k: 'throw' } & Throw;
  type StartMessage = { k: 'start'; frames: Frames };
  type Animation = { shot: Shot; next: State; who: Side; k: number; hold: number };
  type Banner = { text: string; mood: Mood; who: Side };

  const SIDES = [0, 1] as const;
  const FRAME_OPTIONS = [5, 10] as const;
  const HOOKS = ['←3', '←2', '←1', '곧게', '1→', '2→', '3→'];
  const center = (): Aim => ({ x: W / 2, angle: 0, hook: 0 });
  const name = (who: Side) => charById(players[who].char).name;
  const rng = makeRng((untrack(() => net?.seed) ?? newSeed()) ^ 0xb0711);
  const me = $derived(players.findIndex(isLocal));
  const canPick = $derived(!net || me === 0);
  const hasCpu = $derived(players.some((p) => p.cpu));

  let phase = $state<'pick' | 'play'>('pick');
  let s = $state<State | null>(null);
  let anim = $state<Animation | null>(null);
  let banner = $state<Banner | null>(null);
  let bannerTime = 0;
  let aims = $state<[Aim, Aim]>([center(), center()]);
  let gauge = $state(0);
  let gaugeTime = 0;
  let level = $state(load<Level>('bowling:level', 'easy'));
  let framesPick = $state<Frames>(load<Frames>('bowling:frames', 5) === 10 ? 10 : 5);
  let pending = $state<ThrowMessage[]>([]);

  let width = $state(0);
  let height = $state(0);
  const wide = $derived(width > height * 1.05);
  const busy = $derived(!!anim || !!banner);
  const mine = $derived.by(() => {
    const current = throwState();
    return current !== null && isLocal(players[current.turn]);
  });
  const aim = $derived(aims[s?.turn ?? 0]);
  const turnFrame = $derived(s ? frameOf(s.rolls[s.turn], s.frames) : null);

  function throwState(): State | null {
    if (phase !== 'play' || !s || paused || busy || s.over) return null;
    return s;
  }

  function begin(frames: Frames, fromPeer = false) {
    s = init(frames);
    phase = 'play';
    if (!fromPeer) {
      save('bowling:frames', frames);
      net?.send({ k: 'start', frames } satisfies StartMessage);
    }
  }

  function doThrow(t: Throw, fromPeer = false) {
    const current = throwState();
    if (!current) return;
    const who = current.turn;
    if (!fromPeer && !isLocal(players[who]) && !players[who].cpu) return;
    const r = roll($state.snapshot(current), t);
    anim = { shot: r.result, next: r.s, who, k: 0, hold: 0 };
    play('place');
    if (!fromPeer && isLocal(players[who])) {
      net?.send({ k: 'throw', ...normThrow(t) } satisfies ThrowMessage);
    }
  }

  function showResult(a: Animation, current: State) {
    const { who, shot, next } = a;
    const { frame } = frameOf(current.rolls[who], current.frames);
    const symbol = marks(next.rolls[who], current.frames)[frame].filter(Boolean).at(-1);
    bannerTime = 0;
    if (symbol === 'X' || symbol === '/') {
      banner = { text: symbol === 'X' ? 'STRIKE!' : 'SPARE!', mood: 'happy', who };
      play('coin');
    } else if (shot.gutter) {
      banner = { text: '거터…', mood: 'sad', who };
      play('bad');
    } else {
      const pins = shot.down.length;
      banner = { text: pins ? `${pins}핀!` : '0핀…', mood: pins ? 'idle' : 'sad', who };
    }
  }

  function stepAnim(dt: number) {
    const a = anim;
    if (!a || !s) return;
    const last = a.shot.frames.length - 1;
    if (a.k < last) {
      const before = a.shot.frames[Math.floor(a.k)];
      a.k = Math.min(last, a.k + dt * 60);
      const after = a.shot.frames[Math.floor(a.k)];
      const fallen = (snap: Snap) => snap.pins.some((pin) => pin && pin[2] !== 0);
      if (!fallen(before) && fallen(after)) play('flip');
      if (a.k === last) showResult(a, s);
    } else {
      a.hold += dt;
      if (a.hold >= 0.8) {
        s = a.next;
        anim = null;
      }
    }
  }

  onMount(() => {
    let previous = performance.now();
    let raf = requestAnimationFrame(loop);
    function loop(now: number) {
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      if (!paused) {
        if (mine) {
          gaugeTime = (gaugeTime + dt) % 1.6;
          gauge = 1 - Math.abs(gaugeTime / 0.8 - 1);
        }
        if (banner) {
          bannerTime += dt;
          if (bannerTime >= 1.4) {
            banner = null;
            if (s?.over) {
              const a = total(s.rolls[0], s.frames), b = total(s.rolls[1], s.frames);
              play('win');
              onEnd(s.winner, `${a}점 : ${b}점`);
            }
          }
        }
        if (anim) stepAnim(dt);
      }
      raf = requestAnimationFrame(loop);
    }
    return () => cancelAnimationFrame(raf);
  });

  $effect(() => {
    const current = throwState();
    if (!current || !players[current.turn].cpu) return;
    const timer = setTimeout(() => {
      const current = throwState();
      if (!current || !players[current.turn].cpu) return;
      doThrow(cpuThrow($state.snapshot(current), rng, level));
    }, 900);
    return () => clearTimeout(timer);
  });

  const finiteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
  function receive(raw: unknown) {
    if (typeof raw !== 'object' || raw === null) return;
    const m = raw as Record<string, unknown>;
    if (m.k === 'start') {
      if ((m.frames === 5 || m.frames === 10) && phase === 'pick' && !canPick) begin(m.frames, true);
    } else if (m.k === 'throw') {
      const { x, angle, hook, power } = m;
      if (finiteNumber(x) && finiteNumber(angle) && finiteNumber(hook) && finiteNumber(power)) {
        pending.push({ k: 'throw', x, angle, hook, power });
      }
    }
  }

  $effect(() => net?.on((raw) => untrack(() => receive(raw))));
  $effect(() => {
    const current = throwState();
    if (!current || !pending.length) return;
    const m = pending.shift()!;
    if (players[current.turn].remote) doThrow(m, true);
  });

  $effect(() => {
    if (!s || !turnFrame) {
      onHud({ turn: null, scores: ['', ''], text: '길이를 골라요' });
      return;
    }
    onHud({
      turn: s.over ? null : s.turn,
      scores: [`🎳 ${total(s.rolls[0], s.frames)}점`, `🎳 ${total(s.rolls[1], s.frames)}점`],
      text: s.over ? '끝!' : `${turnFrame.frame + 1}/${s.frames}프레임 · ${name(s.turn)} 차례 · ${turnFrame.ball + 1}구`,
    });
  });

  function setLevel(next: Level) {
    level = next;
    save('bowling:level', next);
  }

  function adjust(changes: Partial<Aim>) {
    if (mine && s) {
      const { x, angle, hook } = normThrow({ ...aim, ...changes, power: gauge });
      aims[s.turn] = { x, angle, hook };
    }
  }

  function release() {
    if (mine && s) doThrow({ ...aims[s.turn], power: gauge });
  }

  function onKey(e: KeyboardEvent) {
    if (!mine || !s || e.isComposing || e.keyCode === 229) return;
    switch (e.code) {
      case 'ArrowLeft': adjust({ x: aim.x - 4 }); break;
      case 'ArrowRight': adjust({ x: aim.x + 4 }); break;
      case 'ArrowUp': adjust({ angle: aim.angle + 1 }); break;
      case 'ArrowDown': adjust({ angle: aim.angle - 1 }); break;
      case 'KeyQ': adjust({ hook: aim.hook - 1 }); break;
      case 'KeyE': adjust({ hook: aim.hook + 1 }); break;
      case 'Space':
      case 'Enter': if (!e.repeat) release(); break;
      default: return;
    }
    e.preventDefault();
  }

  function at(x: number, y: number) {
    const v = y <= HEAD ? 0.8 * y / HEAD : 0.8 + 0.2 * (y - HEAD) / (END - HEAD);
    const w = 300 - 100 * v;
    return { sx: 220 + (x / W - 0.5) * w, sy: 600 - 450 * v, k: w / 300 };
  }

  // 레인과 거터 밖(뒤쪽 구덩이·옆 하늘)으로 나간 공·핀은 그리지 않는다.
  const onLane = (x: number, y: number) => y <= END && x >= -16 && x <= W + 16;

  const frame = $derived(anim?.shot.frames[Math.floor(anim.k)]);
  const trail = $derived(anim?.shot.frames.slice(0, Math.floor(anim.k) + 1).filter(({ ball: [x, y] }) => onLane(x, y)).map(({ ball: [x, y] }) => {
    const { sx, sy } = at(x, y);
    return `${sx},${sy}`;
  }).join(' '));
  const aimStart = $derived(at(aim.x, 0));
  const aimEnd = $derived(at(aim.x + Math.tan(aim.angle * Math.PI / 180) * HEAD / 2, HEAD / 2));
  const ballChar = $derived(players[anim?.who ?? s?.turn ?? 0].char);
  const faceChar = $derived(players[banner?.who ?? anim?.who ?? s?.turn ?? 0].char);
  const mood: Mood = $derived(banner?.mood ?? (mine ? 'think' : 'idle'));

  const pieces = $derived.by(() => {
    const ball = frame?.ball ?? [aim.x, 0, 0];
    const pins = frame?.pins ?? PINS.map(([x, y], index) => s?.standing[index] ? [x, y, 0] as const : null);
    const visible = pins.flatMap((pin, id) => pin && onLane(pin[0], pin[1]) ? [{ id, y: pin[1], tilt: pin[2], spin: 0, ...at(pin[0], pin[1]) }] : []);
    if (onLane(ball[0], ball[1])) visible.push({ id: -1, y: ball[1], tilt: 0, spin: ball[2], ...at(ball[0], ball[1]) });
    return visible.sort((a, b) => b.y - a.y);
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="wrap" bind:clientWidth={width} bind:clientHeight={height}>
  {#if phase === 'pick'}
    <div class="pick panel">
      <h2>미니 볼링 🎳</h2>
      {#if canPick}
        <div class="ctl">
          <span>길이</span>
          <div class="seg" role="group" aria-label="경기 길이">
            {#each FRAME_OPTIONS as frames (frames)}
              <button class:on={framesPick === frames} aria-pressed={framesPick === frames}
                onclick={() => (framesPick = frames)}>{frames}프레임</button>
            {/each}
          </div>
        </div>
        {#if hasCpu}
          <div class="ctl">
            <span>CPU</span>
            <div class="seg" role="group" aria-label="CPU 수준">
              {#each LEVELS as option (option.id)}
                <button class:on={level === option.id} aria-pressed={level === option.id}
                  onclick={() => setLevel(option.id)}>{option.label}</button>
              {/each}
            </div>
          </div>
        {/if}
        <button class="btn primary" disabled={paused} onclick={() => begin(framesPick)}>시작</button>
      {:else}
        <p>방을 만든 쪽이 길이를 고르고 있어요…</p>
      {/if}
    </div>
  {:else if s}
    <div class="bowl" class:wide>
      <table class="sheet" class:compact={s.frames === 10} aria-label="볼링 점수표">
        <thead>
          <tr>
            <th scope="col" aria-label="선수"></th>
            {#each { length: s.frames } as _, i (i)}
              <th scope="col">{i + 1}</th>
            {/each}
            <th scope="col">합</th>
          </tr>
        </thead>
        <tbody>
          {#each SIDES as side (side)}
            {@const row = marks(s.rolls[side], s.frames)}
            {@const scores = frameScores(s.rolls[side], s.frames)}
            <tr>
              <th class:p1={side === 0} class:p2={side === 1} scope="row">{name(side)}</th>
              {#each row as cells, i (i)}
                <td class:active={!s.over && s.turn === side && turnFrame?.frame === i}>
                  <div class="marks">
                    {#each cells as mark, j (j)}<span>{mark}</span>{/each}
                  </div>
                  <b class="score">{scores[i] ?? ''}</b>
                </td>
              {/each}
              <td class="total">{total(s.rolls[side], s.frames)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <div class="lane">
        <svg viewBox="0 0 440 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="구름 레인">
          <defs>
          <linearGradient id="pinw" x1="0" x2="1">
          <stop offset="0" stop-color="#fff" />
          <stop offset=".7" stop-color="#f4f1ec" />
          <stop offset="1" stop-color="#ddd6cc" />
          </linearGradient>
          <linearGradient id="deck" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a3350" />
          <stop offset="1" stop-color="#5a5078" />
          </linearGradient>
          </defs>
          <rect width="440" height="640" fill="#2f2a45" />
          <rect x="0" y="0" width="440" height="156" fill="url(#deck)" />
          <text x="220" y="46" text-anchor="middle" font-size="22" font-weight="900" fill="#ffd56a" letter-spacing="2">✦ 구름 레인 ✦</text>
          <polygon points="28,600 70,600 120,150 92,150" fill="#8b8aa3" />
          <polygon points="370,600 412,600 348,150 320,150" fill="#8b8aa3" />
          <polygon points="70.0,600.0 93.1,600.0 135.4,150.0 120.0,150.0" fill="#ecc892" />
          <polygon points="93.1,600.0 116.2,600.0 150.8,150.0 135.4,150.0" fill="#f2d3a2" />
          <polygon points="116.2,600.0 139.2,600.0 166.2,150.0 150.8,150.0" fill="#ecc892" />
          <polygon points="139.2,600.0 162.3,600.0 181.5,150.0 166.2,150.0" fill="#f2d3a2" />
          <polygon points="162.3,600.0 185.4,600.0 196.9,150.0 181.5,150.0" fill="#ecc892" />
          <polygon points="185.4,600.0 208.5,600.0 212.3,150.0 196.9,150.0" fill="#f2d3a2" />
          <polygon points="208.5,600.0 231.5,600.0 227.7,150.0 212.3,150.0" fill="#ecc892" />
          <polygon points="231.5,600.0 254.6,600.0 243.1,150.0 227.7,150.0" fill="#f2d3a2" />
          <polygon points="254.6,600.0 277.7,600.0 258.5,150.0 243.1,150.0" fill="#ecc892" />
          <polygon points="277.7,600.0 300.8,600.0 273.8,150.0 258.5,150.0" fill="#f2d3a2" />
          <polygon points="300.8,600.0 323.8,600.0 289.2,150.0 273.8,150.0" fill="#ecc892" />
          <polygon points="323.8,600.0 346.9,600.0 304.6,150.0 289.2,150.0" fill="#f2d3a2" />
          <polygon points="346.9,600.0 370.0,600.0 320.0,150.0 304.6,150.0" fill="#ecc892" />
          <polygon points="100.0,330.0 340.0,330.0 320.0,150.0 120.0,150.0" fill="#fff" opacity=".18" />
          <path d="M122.90384615384616 503.25 L127.90384615384616 517.25 L117.90384615384616 517.25 Z" fill="#a8743f" />
          <path d="M155.84615384615384 492 L160.84615384615384 506 L150.84615384615384 506 Z" fill="#a8743f" />
          <path d="M188.21153846153845 480.75 L193.21153846153845 494.75 L183.21153846153845 494.75 Z" fill="#a8743f" />
          <path d="M220 469.5 L225 483.5 L215 483.5 Z" fill="#a8743f" />
          <path d="M251.78846153846155 480.75 L256.78846153846155 494.75 L246.78846153846155 494.75 Z" fill="#a8743f" />
          <path d="M284.15384615384613 492 L289.15384615384613 506 L279.15384615384613 506 Z" fill="#a8743f" />
          <path d="M317.0961538461538 503.25 L322.0961538461538 517.25 L312.0961538461538 517.25 Z" fill="#a8743f" />
          <circle cx="118.23076923076923" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="152.15384615384613" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="186.0769230769231" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="220" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="253.92307692307693" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="287.8461538461538" cy="573" r="2.6" fill="#a8743f" />
          <circle cx="321.7692307692308" cy="573" r="2.6" fill="#a8743f" />
          <line x1="28" y1="600" x2="412" y2="600" stroke="#e8434f" stroke-width="3" />
          {#if trail}
            <polyline points={trail} fill="none" stroke="#fff" stroke-width="3"
              stroke-dasharray="2 8" stroke-linecap="round" opacity=".85" />
          {/if}
          {#if mine}
            <line x1={aimStart.sx} y1={aimStart.sy} x2={aimEnd.sx} y2={aimEnd.sy}
              stroke="#fff" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round" opacity=".55" />
          {/if}
          {#each pieces as piece (piece.id)}
            {#if piece.id === -1}
              <Ball x={piece.sx} y={piece.sy} k={piece.k} spin={piece.spin} char={ballChar} />
            {:else}
              <Pin x={piece.sx} y={piece.sy} k={piece.k} tilt={piece.tilt} />
            {/if}
          {/each}
          {#if banner}
            <text x="220" y="330" text-anchor="middle" font-size="40" font-weight="900"
              fill="#ff6f91" stroke="#fff" stroke-width="2.4" paint-order="stroke"
              transform="rotate(-6 220 330)">{banner.text}</text>
          {/if}
          <image href="art/chars/{faceChar}-{mood}.png" x="0" y="576" width="64" height="64" />
        </svg>
      </div>
      <fieldset class="panel controls" aria-label="투구 조작" disabled={!mine}>
        <div class="ctl">
          <label for="bowling-position">위치</label>
          <input id="bowling-position" type="range" min={BALL} max={W - BALL} step="1" value={aim.x}
            oninput={(e) => adjust({ x: e.currentTarget.valueAsNumber })} />
        </div>
        <div class="ctl">
          <span>각도</span>
          <div class="seg angle" role="group" aria-label="각도">
            <button aria-label="왼쪽으로 1도" onclick={() => adjust({ angle: aim.angle - 1 })}>◀</button>
            <b>{aim.angle}°</b>
            <button aria-label="오른쪽으로 1도" onclick={() => adjust({ angle: aim.angle + 1 })}>▶</button>
          </div>
        </div>
        <div class="ctl">
          <span>휘기</span>
          <div class="seg hook" role="group" aria-label="휘기">
            {#each HOOKS as label, i (label)}
              <button class:on={aim.hook === i - 3} aria-pressed={aim.hook === i - 3}
                onclick={() => adjust({ hook: i - 3 })}>{label}</button>
            {/each}
          </div>
        </div>
        <div class="ctl">
          <span>세기</span>
          <div class="hit">
            <div class="gauge" style:--power={`${gauge * 100}%`} aria-hidden="true"><i></i><em></em></div>
            <button class="go" onclick={release}>투구!</button>
          </div>
        </div>
      </fieldset>
    </div>
  {/if}
</div>

<style>
  .wrap {
    --ink: #4a3b30;
    --soft: #8a7a6a;
    --line: #eadfcf;
    --card: #fffaf3;
    height: 100%;
    min-height: 0;
    display: grid;
    padding: clamp(4px, 1cqmin, 10px);
    color: var(--ink);
  }
  .bowl {
    min-height: 0;
    min-width: 0;
    display: grid;
    grid-template-areas: 'score' 'lane' 'controls';
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: clamp(4px, 1.2cqmin, 12px);
  }
  .bowl.wide {
    grid-template-areas: 'lane score' 'lane controls' 'lane .';
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .lane { grid-area: lane; min-width: 0; min-height: 0; }
  .lane svg {
    width: 100%;
    height: 100%;
    display: block;
    border-radius: 16px;
    user-select: none;
  }

  .sheet {
    grid-area: score;
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    background: var(--card);
    text-align: center;
    font-size: .8rem;
  }
  .sheet.compact { font-size: clamp(.55rem, 2.65cqw, .75rem); }
  .sheet th, .sheet td { border: 1px solid var(--line); padding: 2px; }
  .sheet.compact th, .sheet.compact td { padding-inline: 0; }
  .sheet th:first-child { width: 4em; }
  .sheet.compact thead th:nth-last-child(2) { width: 2.6em; }
  .marks { display: flex; min-height: 1.25em; font-weight: 700; }
  .marks span { flex: 1 1 0; }
  .score { display: block; min-height: 1.2em; }
  .total { font-weight: 800; }
  .active { background: #ffe1eb; }
  .p1 { color: #a8315e; }
  .p2 { color: #355f9d; }

  .panel {
    min-width: 0;
    display: grid;
    gap: clamp(4px, 1.5cqmin, 12px);
    background: var(--card);
    border: 0;
    border-radius: 18px;
    padding: clamp(7px, 2cqmin, 14px);
  }
  .pick { align-self: center; justify-self: center; text-align: center; padding: 18px; }
  .pick h2, .pick p { margin: 0; }
  .controls { grid-area: controls; margin: 0; }
  .controls:disabled { opacity: .55; }
  .ctl { display: grid; grid-template-columns: 3em minmax(0, 1fr); align-items: center; gap: 6px; }
  .ctl > :first-child { color: var(--soft); font-weight: 700; }
  .seg {
    display: flex;
    width: fit-content;
    max-width: 100%;
    align-items: center;
    gap: 3px;
    border-radius: 999px;
    padding: 3px;
    background: #f3ebe0;
  }
  .seg button, .go {
    border: 0;
    border-radius: 999px;
    padding: 4px 9px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }
  .seg button.on { background: #fff; box-shadow: 0 2px 6px #b99c7a44; font-weight: 700; }
  .angle b { min-width: 3ch; text-align: center; }
  .hook { width: 100%; gap: 0; }
  .hook button { flex: 1 1 0; min-width: 0; padding-inline: 0; font-size: clamp(.66rem, 2.8cqw, .82rem); white-space: nowrap; }
  button:disabled { cursor: default; }
  input[type='range'] {
    appearance: none;
    margin: 0;
    width: 100%;
    height: 28px;
    background: transparent;
    accent-color: #f08bb0;
  }
  input[type='range']::-webkit-slider-runnable-track { height: 5px; border-radius: 3px; background: #e3d6c4; }
  input[type='range']::-moz-range-track { height: 5px; border-radius: 3px; background: #e3d6c4; }
  input[type='range']::-webkit-slider-thumb {
    appearance: none;
    width: 18px;
    height: 18px;
    margin-top: -6.5px;
    border-radius: 50%;
    background: #f08bb0;
  }
  input[type='range']::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 50%; background: #f08bb0; }
  .hit { display: flex; align-items: center; gap: 8px; }
  .gauge {
    flex: 0 1 180px;
    position: relative;
    height: 18px;
    border-radius: 999px;
    background: #efe6da;
    overflow: hidden;
  }
  .gauge i {
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--power);
    border-radius: 999px;
    background: linear-gradient(90deg, #9be3b0, #ffd56a, #ff7a7a);
  }
  .gauge em {
    position: absolute;
    inset: 0 auto 0 clamp(0px, calc(var(--power) - 2px), calc(100% - 4px));
    width: 4px;
    border-radius: 2px;
    background: var(--ink);
  }
  .go { flex: none; color: #fff; background: #ff6f91; font-weight: 800; padding: 6px 16px; }
</style>
