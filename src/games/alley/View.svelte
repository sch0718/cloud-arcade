<script lang="ts">
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { ART } from '../../data/gameArt';
  import { LEVELS, toLocal, type Level } from '../field';
  import { choose } from './ai';
  import { apply, canDo, col, dist, goalRow, init, isState, N, row, S, steps, wallBan, type Act, type Dir, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net, lastWinner }: GameProps = $props();

  // 규칙 결과를 통째로 바꿔 끼우므로 프록시로 감싸지 않는다. 진 사람이 먼저 둔다
  // svelte-ignore state_referenced_locally
  let s = $state.raw<State>(isState(saved) && !saved.over ? saved : init(lastWinner === 0 ? 1 : 0));
  let wallMode = $state(false);
  let dir = $state<Dir>('h');
  /** 놓기 전에 미리 보는 자리 */
  let spot = $state<number | null>(null);
  let level = $state<Level>(load('alley:level', 'normal'));

  const human = $derived(isLocal(players[s.turn]) && !s.over && !paused);
  const can = $derived(human && !wallMode ? steps(s) : []);
  const ban = $derived(spot === null ? null : wallBan(s, dir, spot));
  const BAN = { 'none-left': '담장을 다 썼어요', overlap: '다른 담장과 겹쳐요', blocked: '길을 완전히 막을 수는 없어요' };
  /** 폰 두 대면 두 사람 모두 자기 동물이 아래에서 출발하게 판을 돌린다 */
  // svelte-ignore state_referenced_locally
  const flip = !!net && isLocal(players[1]);
  const cpu = $derived(players.some((p) => p.cpu));
  const name = (i: Side) => charById(players[i].char).name;

  function setLevel(l: Level) {
    level = l;
    save('alley:level', l);
  }

  $effect(() => {
    onHud({
      turn: s.over ? null : s.turn,
      scores: [0, 1].map((i) => `🪴 ${s.left[i]}개 · ${dist(s, i as Side)}걸음`) as [string, string],
      text: s.over ? '' : `${name(s.turn)} ${players[s.turn].cpu ? '생각 중…' : '차례'}`,
    });
  });

  $effect(() => {
    if (s.over || paused || !players[s.turn].cpu) return;
    const now = s;
    const lv = level;
    const t = setTimeout(() => act(choose(now, lv)), 750);
    return () => clearTimeout(t);
  });

  turnClock({
    seconds: TURN_SECONDS.alley,
    key: () => (s.over || players[s.turn].cpu ? null : s.moves),
    paused: () => paused,
    onHud,
    onTimeout: () => isLocal(players[s.turn]) && act(choose(s)),
  });

  $effect(() => net?.on((a) => players[s.turn].remote && act(a as Act, true)));

  function act(a: Act, fromPeer = false) {
    if (!canDo(s, a)) return;
    if (!fromPeer && isLocal(players[s.turn])) net?.send(a);
    s = apply(s, a);
    spot = null;
    wallMode = false;
    play(a.k === 'go' ? 'place' : 'hit');
    onSave(s);
    if (s.over) {
      const done = s;
      setTimeout(() => onEnd(done.win, `${done.moves}수 · 남은 걸음 ${dist(done, 0)} : ${dist(done, 1)}`), 900);
    }
  }

  function mode(on: boolean) {
    if (!human) return;
    if (on && !s.left[s.turn]) {
      play('bad');
      return;
    }
    wallMode = on;
    spot = null;
    play('click');
  }
  function turnWall() {
    dir = dir === 'h' ? 'v' : 'h';
    play('flip');
  }
  function build() {
    if (!human || spot === null) return;
    if (ban) play('bad');
    else act({ k: 'wall', d: dir, at: spot });
  }

  // ── 판 좌표: 칸 100, 칸 사이 골 24
  const CELL = 100;
  const GAP = 24;
  const P = CELL + GAP;
  const PAD = 20;
  const SIZE = N * P - GAP + PAD * 2;
  const at = (k: number) => k * P;
  const mid = (k: number) => k * P + CELL / 2;
  const cross = (k: number) => k * P + CELL + GAP / 2;
  const LONG = CELL * 2 + GAP;
  let g = $state<SVGGElement>();

  function tap(e: PointerEvent) {
    if (!human || !g) return;
    const p = toLocal(g, e);
    if (wallMode) {
      const near = (v: number) => Math.max(0, Math.min(S - 1, Math.round((v - CELL - GAP / 2) / P)));
      const i = near(p.y) * S + near(p.x);
      if (i === spot) {
        turnWall();
        return;
      }
      spot = i;
      // 이 방향으로 못 놓고 다른 방향은 되면 돌려 놓는다
      const other: Dir = dir === 'h' ? 'v' : 'h';
      if (wallBan(s, dir, i) && !wallBan(s, other, i)) dir = other;
      play('click');
      return;
    }
    const near = (v: number) => Math.max(0, Math.min(N - 1, Math.round((v - CELL / 2) / P)));
    const to = near(p.y) * N + near(p.x);
    if (can.includes(to)) act({ k: 'go', to });
  }

  const ARROWS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  function onkey(e: KeyboardEvent) {
    if (!human || e.repeat) return;
    if (e.code === 'KeyW') mode(!wallMode);
    else if (wallMode) {
      if (e.code === 'KeyR') turnWall();
      else if (e.code === 'Enter' && spot !== null) {
        e.preventDefault();
        build();
      } else if (e.code in ARROWS) {
        e.preventDefault();
        const [dr, dc] = ARROWS[e.code].map((v) => (flip ? -v : v));
        const from = spot ?? Math.floor(S / 2) * S + Math.floor(S / 2);
        const r = Math.max(0, Math.min(S - 1, Math.floor(from / S) + dr));
        spot = r * S + Math.max(0, Math.min(S - 1, (from % S) + dc));
      }
    } else if (e.code in ARROWS) {
      e.preventDefault();
      const [dr, dc] = ARROWS[e.code].map((v) => (flip ? -v : v));
      const me = s.pos[s.turn];
      // 곧은 방향으로 갈 수 있는 칸(뛰어넘기 포함)
      const to = can.find((i) => Math.sign(row(i) - row(me)) === dr && Math.sign(col(i) - col(me)) === dc);
      if (to !== undefined) act({ k: 'go', to });
    }
  }
</script>

<svelte:window onkeydown={onkey} />

{#snippet fence(i: number, d: Dir, kind: string)}
  <g class="fence {kind}" transform="translate({cross(i % S)} {cross(Math.floor(i / S))}) rotate({d === 'v' ? 90 : 0})">
    <rect x={-LONG / 2} y={-GAP / 2} width={LONG} height={GAP} rx="9" />
    <image href={ART.flowerpot} x="-29" y="-29" width="58" height="58" transform="rotate({(d === 'v' ? -90 : 0) + (flip ? 180 : 0)})" />
  </g>
{/snippet}

<div class="wrap">
  <div class="well">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <svg viewBox="{-PAD} {-PAD} {SIZE} {SIZE}" onpointerdown={tap} role="img" aria-label="골목 판">
      <rect x={-PAD} y={-PAD} width={SIZE} height={SIZE} rx="34" fill="#c99b6d" />
      <g bind:this={g} transform={flip ? `rotate(180 ${SIZE / 2 - PAD} ${SIZE / 2 - PAD})` : ''}>
        {#each { length: N * N }, i (i)}
          {@const r = row(i)}
          <rect
            x={at(col(i))}
            y={at(r)}
            width={CELL}
            height={CELL}
            rx="16"
            fill={r === goalRow(0) ? '#ffd3e0' : r === goalRow(1) ? '#cfe6ff' : (r + col(i)) % 2 ? '#f9e8cb' : '#f3dcb6'}
          />
          {#if can.includes(i)}<circle class="can" cx={mid(col(i))} cy={mid(r)} r="24" />{/if}
        {/each}
        {#each s.walls as w, i (i)}
          {#if w}{@render fence(i, w, `p${s.by[i]}${s.last?.k === 'wall' && s.last.at === i ? ' fresh' : ''}`)}{/if}
        {/each}
        {#each [0, 1] as const as i (i)}
          <g class="pawn" style:transform="translate({mid(col(s.pos[i]))}px, {mid(row(s.pos[i]))}px)">
            <circle r="47" fill={i ? 'var(--p2)' : 'var(--p1)'} opacity={s.turn === i || s.over ? 1 : 0.55} />
            <image
              href="art/chars/{players[i].char}-{s.over ? (s.win === i ? 'happy' : 'sad') : 'idle'}.png"
              x="-48"
              y="-54"
              width="96"
              height="96"
              transform={flip ? 'rotate(180)' : ''}
            />
          </g>
        {/each}
        {#if wallMode}
          {#each { length: S * S }, i (i)}
            {#if !s.walls[i]}<circle class="slot" cx={cross(i % S)} cy={cross(Math.floor(i / S))} r="9" />{/if}
          {/each}
          {#if spot !== null}{@render fence(spot, dir, ban ? 'ghost bad' : `ghost p${s.turn}`)}{/if}
        {/if}
      </g>
    </svg>
  </div>

  <div class="bar">
    <p class="tip" class:bad={wallMode && ban}>
      {#if s.over}
        끝!
      {:else if !human}
        {name(s.turn)} 차례를 기다려요
      {:else if !wallMode}
        동그라미가 있는 칸을 눌러 걸어요
      {:else if spot === null}
        담장을 놓을 점을 눌러요
      {:else}
        {ban ? BAN[ban] : '한 번 더 누르면 돌아가요'}
      {/if}
    </p>
    <div class="row">
      {#if wallMode}
        <button class="btn" onclick={() => mode(false)}>취소</button>
        <button class="btn" onclick={turnWall}>⟳ 돌리기</button>
        <button class="btn primary" disabled={spot === null || !!ban || !human} onclick={build}>둘게요</button>
      {:else}
        <button class="btn" disabled={!human || !s.left[s.turn]} onclick={() => mode(true)}>🪴 담장 놓기</button>
      {/if}
    </div>
    {#if cpu}
      <div class="lv">
        {#each LEVELS as l (l.id)}
          <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(170px, 26cqw, 290px);
    align-items: center;
    gap: 12px;
    padding: clamp(6px, 1.4cqmin, 14px);
  }
  .well {
    height: 100%;
    min-height: 0;
    min-width: 0;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .pawn {
    transition: transform 0.25s ease-out;
  }
  .can {
    fill: rgb(255 184 77 / 0.85);
    animation: beat 0.8s ease-in-out infinite alternate;
  }
  .slot {
    fill: #fff;
    opacity: 0.85;
  }
  .fence rect {
    stroke: #6b3f24;
    stroke-width: 4;
    fill: #ff8fb1;
  }
  .fence.p1 rect {
    fill: #6cb8ff;
  }
  .fence.fresh rect {
    stroke: #fff;
    stroke-width: 6;
  }
  .fence.ghost {
    opacity: 0.8;
  }
  .fence.bad rect {
    fill: #9b8d82;
    stroke: #e0566a;
    stroke-dasharray: 14 9;
  }
  .bar {
    display: grid;
    justify-items: center;
    gap: 10px;
  }
  .tip {
    margin: 0;
    min-height: 1.4em;
    text-align: center;
    font-size: 16px;
  }
  .tip.bad {
    color: #d23f56;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .row .btn {
    font-size: 16px;
    white-space: nowrap;
  }
  .lv {
    display: inline-flex;
    gap: 2px;
    background: var(--card);
    border-radius: 999px;
    padding: 2px;
  }
  .lv button {
    font-size: 13px;
    padding: 5px 10px;
    border-radius: 999px;
    color: var(--ink-soft);
  }
  .lv button.on {
    background: var(--p2);
    color: #fff;
  }
  /* 세로 화면: 단추는 판 아래 */
  @container stage (aspect-ratio < 1) {
    .wrap {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) auto;
    }
  }
  @keyframes beat {
    from {
      opacity: 0.45;
    }
  }
</style>
