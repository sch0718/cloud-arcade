<script lang="ts">
  import { onMount } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { newSeed } from '../../core/random';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { plan, type Level, type Plan } from './ai';
  import { load, save } from '../../core/save';
  import { dropped, hardDrop, move, newBoard, receive, rotate, step, STONE, view, type Board, type StepResult } from './engine';
  import { MODES, type ModeId } from './modes';

  let { players, onHud, onEnd, paused, kind, net }: GameProps & { kind: ModeId } = $props();

  // 폰 두 대: 각 폰은 자기 판만 돌리고, 판 모습·보낸 돌·쉬기만 주고받는다
  type Snap = Pick<Board, 'grid' | 'piece' | 'next' | 'pending' | 'dead' | 'cleared' | 'lastChain' | 'flash'>;
  type Msg = { k: 'b'; b: Snap } | { k: 'atk'; n: number } | { k: 'pause'; on: boolean };
  const remote = (i: Side) => !!players[i].remote;
  let peerPaused = $state(false);
  const halted = $derived(paused || peerPaused);

  type Act = 'left' | 'right' | 'rot' | 'down' | 'drop';
  const mode = MODES[kind];
  const FRUITS = ['orange', 'macaron', 'croissant', 'churros', 'crepe'];
  const TITLE: Record<ModeId, string> = { blocks: '줄을 채우면 지워져요', triple: '같은 간식 셋을 한 줄로', pop: '같은 색 넷이 붙으면 퐁!' };

  const seed = net?.seed ?? newSeed();
  // 두 사람에게 같은 순서의 조각이 나온다
  let boards = $state<[Board, Board]>([newBoard(mode, seed), newBoard(mode, seed)]);
  let msg = $state<[string, string]>(['', '']);
  let elapsed = 0;
  const acc: [number, number] = [0, 0];
  const cpu: { plan: Plan | null; rot: number; wait: number }[] = [
    { plan: null, rot: 0, wait: 0 },
    { plan: null, rot: 0, wait: 0 },
  ];
  let ended = false;
  const msgTimer: [number, number] = [0, 0];

  const name = (i: Side) => charById(players[i].char).name;

  /** CPU 수준: 생각하는 시간, 손놀림, 바로 떨어뜨리기 */
  const LEVELS: { id: Level; label: string; think: number; step: number; drop: boolean }[] = [
    { id: 'easy', label: '쉬움', think: 1.2, step: 0.32, drop: false },
    { id: 'normal', label: '보통', think: 0.8, step: 0.22, drop: true },
    { id: 'hard', label: '어려움', think: 0.5, step: 0.15, drop: true },
  ];
  let level = $state<Level>(load('drop:level', 'easy'));
  const lv = $derived(LEVELS.find((l) => l.id === level)!);
  function setLevel(l: Level) {
    level = l;
    save('drop:level', l);
  }

  $effect(() => {
    onHud({
      turn: null,
      scores: [`🧹 ${boards[0].cleared}`, `🧹 ${boards[1].cleared}`],
      text: `${TITLE[kind]} · 지우면 상대에게 돌이 가요`,
    });
  });

  onMount(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (!halted && !ended) tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const off = net?.on((raw) => {
      const m = raw as Msg;
      const r = players.findIndex((p) => p.remote) as Side;
      const me = (1 - r) as Side;
      if (r < 0) return;
      if (m.k === 'b') {
        const before = boards[r];
        boards[r] = { ...before, ...m.b };
        if (m.b.flash.length && m.b.flash.join() !== before.flash.join()) play(m.b.lastChain >= 2 ? 'win' : 'coin');
        if (m.b.dead) finish();
      } else if (m.k === 'atk') {
        boards[me] = receive(boards[me], m.n);
        sync(me);
      } else if (m.k === 'pause') peerPaused = m.on;
    });
    return () => {
      cancelAnimationFrame(raf);
      off?.();
    };
  });

  // 내 쉬기 상태를 상대 폰에 알린다(쉬는 동안 둘 다 멈춤)
  $effect(() => {
    net?.send({ k: 'pause', on: paused } satisfies Msg);
  });

  /** 내 판 모습을 상대 폰에 보낸다(잦으면 0.08초마다 한 번) */
  let syncTimer = 0;
  let syncDue = false;
  function sync(i: Side) {
    if (!net || !isLocal(players[i])) return;
    if (syncTimer) {
      syncDue = true;
      return;
    }
    const b = boards[i];
    net.send({ k: 'b', b: $state.snapshot({ grid: b.grid, piece: b.piece, next: b.next, pending: b.pending, dead: b.dead, cleared: b.cleared, lastChain: b.lastChain, flash: b.flash }) } satisfies Msg);
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      if (syncDue) {
        syncDue = false;
        sync(i);
      }
    }, 80) as unknown as number;
  }

  function speed() {
    const base = kind === 'blocks' ? 0.75 : 0.85;
    return Math.max(0.14, base - elapsed * 0.004);
  }

  function tick(dt: number) {
    elapsed += dt;
    const iv = speed();
    ([0, 1] as Side[]).forEach((i) => {
      if (remote(i)) return;
      if (players[i].cpu) cpuTick(i, dt);
      acc[i] += dt;
      if (acc[i] >= iv) {
        acc[i] = 0;
        apply(i, step(mode, boards[i]));
      }
    });
  }

  function cpuTick(i: Side, dt: number) {
    const c = cpu[i];
    const b = boards[i];
    if (!b.piece || b.dead) return;
    if (!c.plan) {
      c.plan = plan(mode, b, level);
      c.rot = 0;
      c.wait = lv.think;
    }
    c.wait -= dt;
    if (c.wait > 0) return;
    c.wait = lv.step;
    if (c.rot < c.plan.rot) {
      c.rot++;
      act(i, 'rot', true);
    } else if (b.piece.x !== c.plan.x) {
      const before = b.piece.x;
      act(i, b.piece.x < c.plan.x ? 'right' : 'left', true);
      // 막혀서 못 가면 그냥 떨어뜨린다
      if (boards[i].piece?.x === before) act(i, 'drop', true);
    } else if (lv.drop) act(i, 'drop', true);
    else c.wait = 1; // 쉬움: 스스로 떨어지게 둔다
  }

  function act(i: Side, a: Act, fromCpu = false) {
    if (halted || ended || remote(i) || (players[i].cpu && !fromCpu)) return;
    const b = boards[i];
    if (!b.piece || b.dead) return;
    if (a === 'left' || a === 'right') {
      boards[i] = move(b, a === 'left' ? -1 : 1);
      sync(i);
    } else if (a === 'rot') {
      boards[i] = rotate(mode, b);
      sync(i);
      if (!fromCpu) play('click');
    } else if (a === 'down') {
      acc[i] = 0;
      apply(i, step(mode, b));
    } else apply(i, hardDrop(mode, b));
  }

  function apply(i: Side, r: StepResult) {
    boards[i] = r.board;
    sync(i);
    if (!r.locked) return;
    cpu[i].plan = null;
    const o = (1 - i) as Side;
    if (r.sent > 0) {
      if (remote(o)) net?.send({ k: 'atk', n: r.sent } satisfies Msg);
      else boards[o] = receive(boards[o], r.sent);
    }
    const b = r.board;
    if (b.flash.length) {
      play(b.lastChain >= 2 ? 'win' : 'coin');
      const t =
        kind === 'blocks'
          ? b.flash.length / b.W >= 4
            ? '네 줄!'
            : `${b.flash.length / b.W}줄!`
          : b.lastChain >= 2
            ? `${b.lastChain}연쇄!`
            : '퐁!';
      say(i, r.sent > 0 ? `${t} 돌 ${r.sent}줄 보냄` : t);
    } else play('place');
    if (b.dead || boards[o].dead) finish();
  }

  function say(i: Side, t: string) {
    msg[i] = t;
    clearTimeout(msgTimer[i]);
    msgTimer[i] = setTimeout(() => (msg[i] = ''), 1300) as unknown as number;
  }

  function finish() {
    if (ended) return;
    ended = true;
    const d0 = boards[0].dead;
    const d1 = boards[1].dead;
    const w: Side | null = d0 && d1 ? null : d0 ? 1 : 0;
    play('bad');
    setTimeout(() => onEnd(w, `지운 수 ${boards[0].cleared} : ${boards[1].cleared}`), 1200);
  }

  const KEYS: Record<string, [Side, Act]> = {
    KeyA: [0, 'left'],
    KeyD: [0, 'right'],
    KeyW: [0, 'rot'],
    KeyS: [0, 'down'],
    Space: [0, 'drop'],
    ArrowLeft: [1, 'left'],
    ArrowRight: [1, 'right'],
    ArrowUp: [1, 'rot'],
    ArrowDown: [1, 'down'],
    Enter: [1, 'drop'],
    NumpadEnter: [1, 'drop'],
  };

  function onkey(e: KeyboardEvent) {
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.repeat && (k[1] === 'rot' || k[1] === 'drop')) return;
    act(k[0], k[1]);
  }

  // 단추를 누르고 있으면 되풀이(좌우·아래)
  let holdTimer = 0;
  function press(e: PointerEvent, i: Side, a: Act) {
    e.preventDefault();
    act(i, a);
    clearInterval(holdTimer);
    if (a === 'left' || a === 'right' || a === 'down') {
      const start = performance.now();
      holdTimer = setInterval(() => {
        if (performance.now() - start > 180) act(i, a);
      }, 60) as unknown as number;
    }
  }
  const release = () => clearInterval(holdTimer);

  function cells(b: Board) {
    const g = view(b);
    const ghost = new Set<number>();
    const d = dropped(b);
    if (d && b.piece && d.y !== b.piece.y)
      for (const { dx, dy } of d.cells) if (d.y + dy >= 0) ghost.add((d.y + dy) * b.W + d.x + dx);
    const flash = new Set(b.flash);
    return g.map((v, idx) => ({ v, ghost: !v && ghost.has(idx), flash: flash.has(idx) }));
  }
</script>

<svelte:window onkeydown={onkey} onpointerup={release} onpointercancel={release} />

<div class="wrap" style:--w={mode.W} style:--h={mode.H}>
  {#each [0, 1] as const as i (i)}
    {@const b = boards[i]}
    <section class="side" class:right={i === 1}>
      <div class="top">
        <b>{name(i)}{players[i].cpu ? ' (CPU)' : players[i].remote ? ' 📱' : ''}</b>
        {#if players[i].cpu}
          <span class="lv">
            {#each LEVELS as l (l.id)}
              <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
            {/each}
          </span>
        {/if}
        {#if b.pending}<span class="warn">돌 {b.pending}줄 온다!</span>{/if}
        <span class="next" style:--nw={kind === 'blocks' ? 4 : kind === 'pop' ? 3 : 1}>
          다음
          {#each b.next.cells as c, k (k)}
            <i class="mini c{c.c} {kind}" style:grid-column={c.dx + (kind === 'pop' ? 3 : 2)} style:grid-row={c.dy + (kind === 'pop' ? 2 : 1)}
            ></i>
          {/each}
        </span>
      </div>
      <div class="well">
        <div class="board {kind}" class:dead={b.dead}>
          {#each cells(b) as c, k (k)}
            <span class="cell c{c.v}" class:ghost={c.ghost} class:flash={c.flash}>
              {#if kind === 'triple' && c.v && c.v !== STONE}<img src="art/food/{FRUITS[c.v - 1]}.png" alt="" draggable="false" />{/if}
            </span>
          {/each}
          {#if msg[i]}<p class="say">{msg[i]}</p>{/if}
          {#if b.dead}<p class="say lose">꽉 찼어요!</p>{/if}
        </div>
      </div>
      <div class="pad" class:hide={!isLocal(players[i])} aria-hidden={!isLocal(players[i])}>
          <button class="l" onpointerdown={(e) => press(e, i, 'left')} aria-label="왼쪽">◀</button>
          <button class="r" onpointerdown={(e) => press(e, i, 'rot')} aria-label="돌리기">⟳</button>
          <button class="rt" onpointerdown={(e) => press(e, i, 'right')} aria-label="오른쪽">▶</button>
          <button class="d" onpointerdown={(e) => press(e, i, 'down')} aria-label="내리기">▼</button>
          <button class="dr" onpointerdown={(e) => press(e, i, 'drop')} aria-label="바로 떨어뜨리기">⤓</button>
      </div>
      {#if isLocal(players[i]) && !net}
        <p class="keys"><kbd>{i === 0 ? 'A D' : '← →'}</kbd> 이동 <kbd>{i === 0 ? 'W' : '↑'}</kbd> 돌리기 <kbd>{i === 0 ? 'S' : '↓'}</kbd> 내리기 <kbd>{i === 0 ? 'Space' : 'Enter'}</kbd> 쾅</p>
      {/if}
    </section>
  {/each}
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: clamp(6px, 2cqw, 28px);
    padding: clamp(4px, 1.2cqmin, 12px);
  }
  /* 가로 화면: 단추를 판 바깥쪽 옆에 세워 판을 크게 */
  .side {
    min-height: 0;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: 'top top' 'pad well' 'keys keys';
    gap: 4px 8px;
    align-items: center;
    justify-items: center;
  }
  .side.right {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'top top' 'well pad' 'keys keys';
  }
  .top {
    grid-area: top;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: clamp(12px, 2.6cqmin, 16px);
    min-height: 22px;
  }
  .lv {
    display: inline-flex;
    gap: 2px;
    background: var(--card);
    border-radius: 999px;
    padding: 2px;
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
  .warn {
    color: #e0566a;
    animation: blink 0.5s steps(2) infinite;
  }
  .next {
    display: inline-grid;
    grid-template-columns: auto repeat(var(--nw), 9px);
    grid-auto-rows: 9px;
    align-items: center;
    gap: 1px;
    color: var(--ink-soft);
    font-size: 12px;
  }
  .next .mini {
    width: 9px;
    height: 9px;
    border-radius: 2px;
  }
  .well {
    grid-area: well;
    height: 100%;
    min-height: 0;
    width: 100%;
    container-type: size;
    display: grid;
    place-items: center;
  }
  .board {
    position: relative;
    width: min(100cqw, 100cqh * var(--w) / var(--h));
    aspect-ratio: var(--w) / var(--h);
    display: grid;
    grid-template-columns: repeat(var(--w), 1fr);
    grid-template-rows: repeat(var(--h), 1fr);
    background: rgb(255 255 255 / 0.75);
    border: 3px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
    box-shadow: var(--shadow);
  }
  .side .board {
    border-color: var(--p1);
  }
  .side.right .board {
    border-color: var(--p2);
  }
  .board.dead {
    filter: grayscale(0.8);
  }
  .cell {
    position: relative;
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
  }
  .cell img {
    width: 92%;
    height: 92%;
    object-fit: contain;
  }
  .cell.ghost {
    outline: 2px dashed rgb(91 70 54 / 0.25);
    outline-offset: -3px;
    border-radius: 4px;
  }
  .cell.flash {
    animation: flash 0.35s;
  }
  /* 블록: 쿠키 색 */
  .c1,
  .c2,
  .c3,
  .c4,
  .c5,
  .c6,
  .c7,
  .c9 {
    border-radius: 3px;
    box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.12), inset 0 2px 0 rgb(255 255 255 / 0.5);
  }
  .c1 {
    background: #ff9fb8;
  }
  .c2 {
    background: #ffd27a;
  }
  .c3 {
    background: #8fd8ff;
  }
  .c4 {
    background: #9be3b0;
  }
  .c5 {
    background: #c7a6ff;
  }
  .c6 {
    background: #ffb27a;
  }
  .c7 {
    background: #f6e27f;
  }
  .c9 {
    background: #b9ada2;
  }
  /* 과일 셋: 그림만 */
  .board.triple .cell:not(.c0):not(.c9) {
    background: rgb(255 255 255 / 0.6);
    box-shadow: none;
  }
  /* 마카롱 퐁퐁: 동그란 마카롱 */
  .board.pop .cell:not(.c0):not(.c9),
  .mini.pop {
    border-radius: 50%;
    box-shadow: inset 0 -4px 0 rgb(0 0 0 / 0.12), inset 0 3px 0 rgb(255 255 255 / 0.6);
  }
  .board.pop .cell:not(.c0):not(.c9)::after {
    content: '';
    position: absolute;
    left: 12%;
    right: 12%;
    top: 46%;
    height: 10%;
    background: rgb(255 255 255 / 0.75);
    border-radius: 4px;
  }
  .mini.triple {
    border-radius: 50%;
  }
  .say {
    position: absolute;
    left: 0;
    right: 0;
    top: 35%;
    margin: 0;
    text-align: center;
    font-size: clamp(14px, 5cqmin, 24px);
    color: #fff;
    text-shadow:
      0 2px 0 #f59ac0,
      0 0 6px #f59ac0;
    animation: pop 0.25s;
    pointer-events: none;
  }
  .say.lose {
    text-shadow:
      0 2px 0 #8d7c6e,
      0 0 6px #8d7c6e;
  }
  .pad {
    grid-area: pad;
    display: grid;
    grid-template-areas: 'r dr' 'l rt' 'd d';
    gap: 6px;
  }
  .pad.hide {
    visibility: hidden;
  }
  .pad .l {
    grid-area: l;
  }
  .pad .r {
    grid-area: r;
  }
  .pad .rt {
    grid-area: rt;
  }
  .pad .d {
    grid-area: d;
    width: auto;
  }
  .pad .dr {
    grid-area: dr;
  }
  .pad button {
    width: clamp(40px, 11cqmin, 64px);
    height: clamp(40px, 11cqmin, 60px);
    border-radius: 12px;
    background: var(--card);
    box-shadow: 0 3px 0 var(--line);
    font-size: clamp(15px, 3.6cqmin, 22px);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .pad button:active {
    transform: translateY(2px);
    box-shadow: none;
  }
  .keys {
    grid-area: keys;
    margin: 0;
    font-size: 11px;
    color: var(--ink-soft);
  }
  @media (pointer: coarse) {
    .keys {
      display: none;
    }
  }
  /* 세로 화면: 판 둘을 나란히, 단추는 아래 한 줄 */
  @container stage (aspect-ratio < 1) {
    .side,
    .side.right {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr) auto auto;
      grid-template-areas: 'top' 'well' 'pad' 'keys';
    }
    .pad {
      grid-template-areas: 'r dr' 'l rt' 'd d';
    }
  }
  @keyframes flash {
    from {
      background: #fff;
      scale: 1.2;
    }
  }
  @keyframes blink {
    50% {
      opacity: 0.4;
    }
  }
  @keyframes pop {
    from {
      scale: 0.6;
    }
  }
</style>
