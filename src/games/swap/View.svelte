<script lang="ts">
  import { onMount } from 'svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { ART, SNACKS } from '../../data/gameArt';
  import { LEVELS, type Level } from '../field';
  import { choose, THINK } from './ai';
  import { adjacent, H, init, legal, receive, SECONDS, swap, W, type Board } from './rules';

  let { players, onHud, onEnd, paused, net }: GameProps = $props();

  // 폰 두 대: 각 폰은 자기 판만 돌리고, 판 모습·보낸 캐러멜·쉬기·끝난 점수만 주고받는다.
  // 두 폰이 모두 게임 화면에 들어온 뒤(hi) 시간이 간다.
  type Msg =
    | { k: 'hi'; on: boolean; ack: boolean }
    | { k: 'pause'; on: boolean }
    | { k: 'b'; b: Board; burst: number[] }
    | { k: 'atk'; n: number }
    | { k: 'end'; score: number };

  const SIDES = [0, 1] as const;
  // svelte-ignore state_referenced_locally
  const seats = players;
  /** 이 기기에서 만지는 판이 하나뿐이면 그쪽(크게 보인다). 한 기기로 둘이면 -1 */
  const solo: Side | -1 = seats.filter(isLocal).length === 1 ? (seats.findIndex(isLocal) as Side) : -1;

  // svelte-ignore state_referenced_locally
  const seed = net?.seed ?? newSeed();
  // 규칙 결과를 통째로 바꿔 끼우므로 프록시로 감싸지 않는다
  let boards = $state.raw<[Board, Board]>([init(seed), init(seed)]);
  let burst = $state.raw<[Set<number>, Set<number>]>([new Set(), new Set()]);
  let picked = $state<[number, number]>([-1, -1]);
  let hint = $state.raw<[number[], number[]]>([[], []]);
  let msg = $state<[string, string]>(['', '']);
  let pending = $state<[number, number]>([0, 0]);
  let left = $state(SECONDS);

  let peerReady = $state(!net);
  let peerPaused = $state(false);
  let hidden = $state(false);
  const resting = $derived(paused || hidden);
  const halted = $derived(resting || peerPaused || !peerReady);

  const busy = [false, false];
  const done = [false, false];
  const idle = [0, 0];
  const wait = [1.5, 1.5];
  const msgTimer = [0, 0];
  let ended = false;
  let alive = true;

  let level = $state<Level>(load('swap:level', 'normal'));
  function setLevel(l: Level) {
    level = l;
    save('swap:level', l);
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const name = (i: Side) => charById(seats[i].char).name;
  const send = (m: Msg) => net?.send(m);

  $effect(() => {
    onHud({
      turn: null,
      scores: [`⭐ ${boards[0].score.toLocaleString()}`, `⭐ ${boards[1].score.toLocaleString()}`],
      text: !peerReady ? '상대 폰을 기다리는 중…' : peerPaused ? '상대가 쉬는 중이에요' : left > 0 ? `⏱ ${Math.ceil(left)}초` : '시간 끝!',
    });
  });

  $effect(() => send({ k: 'pause', on: resting }));

  function setBoard(i: Side, b: Board, hot: number[] = []) {
    boards = i === 0 ? [b, boards[1]] : [boards[0], b];
    setBurst(i, hot);
    if (isLocal(seats[i])) send({ k: 'b', b, burst: hot });
  }
  function setBurst(i: Side, hot: number[]) {
    burst = i === 0 ? [new Set(hot), burst[1]] : [burst[0], new Set(hot)];
  }
  function setHint(i: Side, h: number[]) {
    hint = i === 0 ? [h, hint[1]] : [hint[0], h];
  }

  onMount(() => {
    const off = net?.on((raw) => {
      const m = raw as Msg;
      const foe = seats.findIndex((p) => p.remote) as Side;
      const me = (1 - foe) as Side;
      if (m.k === 'hi') {
        peerReady = true;
        peerPaused = m.on;
        if (!m.ack) send({ k: 'hi', on: resting, ack: true });
      } else if (m.k === 'pause') peerPaused = m.on;
      else if (m.k === 'b') {
        if (m.b.score > boards[foe].score) play('click');
        setBoard(foe, m.b, m.burst);
      } else if (m.k === 'atk') attacked(me, m.n);
      else if (m.k === 'end') {
        boards = foe === 0 ? [{ ...boards[0], score: m.score }, boards[1]] : [boards[0], { ...boards[1], score: m.score }];
        done[foe] = true;
        finish();
      }
    });
    send({ k: 'hi', on: resting, ack: false });

    // 다른 앱으로 넘어가면 둘 다 멈춘다
    const vis = () => (hidden = document.hidden);
    vis();
    document.addEventListener('visibilitychange', vis);

    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (!halted && !ended) tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      off?.();
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
      msgTimer.forEach(clearTimeout);
    };
  });

  function tick(dt: number) {
    left = Math.max(0, left - dt);
    for (const i of SIDES) {
      if (seats[i].remote || busy[i]) continue;
      if (left <= 0) {
        close(i);
        continue;
      }
      if (seats[i].cpu) {
        wait[i] -= dt;
        if (wait[i] > 0) continue;
        wait[i] = THINK[level];
        const m = choose(boards[i], level);
        if (m) void turn(i, ...m);
      } else {
        idle[i] += dt;
        if (idle[i] > 6 && !hint[i].length) setHint(i, legal(boards[i])[0] ?? []);
      }
    }
  }

  /** 시간이 끝나고 터지던 것도 멈춘 판을 닫는다 */
  function close(i: Side) {
    if (done[i]) return;
    done[i] = true;
    picked[i] = -1;
    setHint(i, []);
    if (isLocal(seats[i])) send({ k: 'end', score: boards[i].score });
    finish();
  }

  function finish() {
    if (ended || !done[0] || !done[1]) return;
    ended = true;
    const [a, b] = boards.map((x) => x.score);
    let sum = `${a.toLocaleString()} : ${b.toLocaleString()}`;
    if (solo !== -1) {
      const mine = boards[solo].score;
      const best = load('swap:best', 0);
      if (mine > best) save('swap:best', mine);
      sum += mine > best ? ' · 내 최고 기록!' : ` · 내 최고 ${best.toLocaleString()}`;
    }
    setTimeout(() => onEnd(a === b ? null : a > b ? 0 : 1, sum), 700);
  }

  function say(i: Side, t: string) {
    msg[i] = t;
    clearTimeout(msgTimer[i]);
    msgTimer[i] = setTimeout(() => (msg[i] = ''), 1100) as unknown as number;
  }

  function attacked(i: Side, n: number) {
    pending[i] += n;
    if (!busy[i]) melt(i);
  }
  /** 기다리던 캐러멜을 판에 붙인다 */
  function melt(i: Side) {
    if (!pending[i] || done[i]) return;
    setBoard(i, receive(boards[i], pending[i]));
    say(i, `캐러멜 ${pending[i]}개!`);
    pending[i] = 0;
    picked[i] = -1;
    setHint(i, []);
    if (isLocal(seats[i])) play('bad');
  }

  async function turn(i: Side, a: number, b: number) {
    if (busy[i] || halted || ended || left <= 0) return;
    const start = boards[i];
    const r = swap(start, a, b);
    busy[i] = true;
    picked[i] = -1;
    idle[i] = 0;
    setHint(i, []);
    const mine = isLocal(seats[i]);
    if (!r) {
      // 맞는 것이 없으면 바꿨다가 되돌린다. 캐러멜이 붙은 것은 꿈쩍 않는다
      if (mine) play('bad');
      if (!start.cells[a].lock && !start.cells[b].lock) {
        const cells = start.cells.slice();
        [cells[a], cells[b]] = [cells[b], cells[a]];
        setBoard(i, { ...start, cells });
        await sleep(170);
        if (!alive) return;
        setBoard(i, start);
        await sleep(170);
      }
    } else {
      setBoard(i, r.swapped);
      if (mine) play('flip');
      await sleep(170);
      let cur = r.swapped;
      for (const s of r.steps) {
        if (!alive) return;
        setBoard(i, cur, s.burst);
        if (mine) play(s.chain >= 3 || s.burst.length >= 8 ? 'coin' : 'pop');
        if (s.chain >= 2) say(i, `${s.chain}연쇄! +${s.gained}`);
        else if (s.made.length || s.burst.length >= 6) say(i, `+${s.gained}`);
        await sleep(190);
        if (!alive) return;
        cur = s.board;
        setBoard(i, cur);
        await sleep(260);
      }
      if (r.shuffled) {
        if (!alive) return;
        say(i, '바꿀 곳이 없어 섞었어요');
        setBoard(i, r.shuffled);
        await sleep(350);
      }
      if (r.sent && alive) {
        const foe = (1 - i) as Side;
        if (seats[foe].remote) send({ k: 'atk', n: r.sent });
        else attacked(foe, r.sent);
      }
    }
    if (!alive) return;
    busy[i] = false;
    melt(i);
  }

  // ── 손가락: 밀거나, 차례로 두 번 누른다. 판마다 따로 기억해 한 기기에서 둘이 같이 할 수 있다
  const grab: ({ id: number; cell: number; x: number; y: number } | null)[] = [null, null];

  function down(e: PointerEvent, i: Side) {
    if (!isLocal(seats[i]) || halted || busy[i] || left <= 0 || grab[i]) return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const cell = y * W + x;
    const was = picked[i];
    if (was >= 0 && adjacent(was, cell)) {
      void turn(i, was, cell);
      return;
    }
    el.setPointerCapture(e.pointerId);
    grab[i] = { id: e.pointerId, cell, x: e.clientX, y: e.clientY };
    picked[i] = was === cell ? -1 : cell;
    play('click');
  }
  function drag(e: PointerEvent, i: Side) {
    const g = grab[i];
    if (!g || g.id !== e.pointerId) return;
    const size = (e.currentTarget as HTMLElement).clientWidth / W;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < size * 0.4) return;
    grab[i] = null;
    const flat = Math.abs(dx) > Math.abs(dy);
    const to = g.cell + (flat ? Math.sign(dx) : Math.sign(dy) * W);
    picked[i] = -1;
    if (to >= 0 && to < W * H && adjacent(g.cell, to)) void turn(i, g.cell, to);
  }
  function up(e: PointerEvent, i: Side) {
    if (grab[i]?.id === e.pointerId) grab[i] = null;
  }

  /** DOM 순서가 바뀌면 움직임이 끊기므로 id 순서로 그린다 */
  const order = (b: Board) => b.cells.map((t, i) => ({ t, i })).sort((p, q) => p.t.id - q.t.id);
</script>

<div class="wrap" class:solo={solo >= 0}>
  {#each SIDES as i (i)}
    {@const b = boards[i]}
    <section class="side" class:right={i === 1} class:small={solo >= 0 && solo !== i}>
      <div class="top">
        <b>{name(i)}</b>
        {#if seats[i].cpu}
          <span class="lv">
            {#each LEVELS as l (l.id)}
              <button class:on={level === l.id} onclick={() => setLevel(l.id)}>{l.label}</button>
            {/each}
          </span>
        {/if}
        {#if pending[i]}<span class="warn">캐러멜 {pending[i]}개 온다!</span>{/if}
      </div>
      <div class="well">
        <div
          class="board"
          role="application"
          aria-label="{name(i)} 간식 판"
          onpointerdown={(e) => down(e, i)}
          onpointermove={(e) => drag(e, i)}
          onpointerup={(e) => up(e, i)}
          onpointercancel={(e) => up(e, i)}
        >
          {#each order(b) as { t, i: at } (t.id)}
            <span
              class="tile"
              class:hot={burst[i].has(at)}
              class:pick={picked[i] === at}
              class:hint={hint[i].includes(at)}
              style:transform="translate({(at % W) * 100}%, {Math.floor(at / W) * 100}%)"
            >
              <span class="in">
                <img src={t.s === 'rainbow' ? ART.rainbow : SNACKS[t.c - 1]} alt="" draggable="false" />
                {#if t.s === 'h' || t.s === 'v'}<img class="over" class:turned={t.s === 'v'} src={ART.line} alt="" draggable="false" />{/if}
                {#if t.s === 'bomb'}<img class="over" src={ART.bomb} alt="" draggable="false" />{/if}
                {#if t.lock}<img class="over lock" src={ART.caramel} alt="" draggable="false" />{/if}
              </span>
            </span>
          {/each}
          {#if msg[i]}<p class="say">{msg[i]}</p>{/if}
        </div>
      </div>
    </section>
  {/each}
  <div class="time" class:low={left <= 10} aria-hidden="true"><i style:width="{(left / SECONDS) * 100}%"></i></div>
</div>

<style>
  .wrap {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: minmax(0, 1fr) 10px;
    gap: 6px clamp(8px, 2cqw, 28px);
    padding: clamp(6px, 1.4cqmin, 14px);
  }
  /* 내 판 하나만 만질 때: 내 판은 크게, 상대 판은 작게 */
  .wrap.solo {
    grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr);
  }
  .solo .side:not(.small) {
    order: -1;
  }
  .time {
    grid-column: 1 / -1;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.7);
    overflow: hidden;
  }
  .time i {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--good);
  }
  .time.low i {
    background: #ff7f7f;
  }
  .side {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 4px;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 2px 8px;
    min-height: 24px;
    font-size: clamp(12px, 2.6cqmin, 16px);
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
    padding: 5px 9px;
    border-radius: 999px;
    color: var(--ink-soft);
    white-space: nowrap;
  }
  .lv button.on {
    background: var(--p2);
    color: #fff;
  }
  .warn {
    color: #e0566a;
  }
  .well {
    min-height: 0;
    container-type: size;
    display: grid;
    place-items: center;
  }
  .small .well {
    align-items: start;
  }
  .board {
    position: relative;
    width: min(100cqw, 100cqh);
    aspect-ratio: 1;
    border-radius: 14px;
    overflow: hidden;
    outline: 3px solid var(--p1);
    background: repeating-conic-gradient(#fff6e6 0 25%, #fdeacb 0 50%) 0 0 / 25% 25%;
    box-shadow: var(--shadow);
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
  }
  .right .board {
    outline-color: var(--p2);
  }
  .tile {
    position: absolute;
    left: 0;
    top: 0;
    width: 12.5%;
    height: 12.5%;
    transition: transform 0.17s ease-in;
    pointer-events: none;
  }
  .in {
    position: absolute;
    inset: 5%;
    animation: fall 0.22s ease-in;
  }
  .in img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .in .turned {
    rotate: 90deg;
  }
  .in .over {
    inset: -5%;
    width: 110%;
    height: 110%;
  }
  .pick {
    z-index: 1;
    background: rgb(255 184 77 / 0.55);
    border-radius: 10px;
  }
  .hint .in {
    animation: nudge 0.7s ease-in-out infinite alternate;
  }
  .hot .in {
    animation: burst 0.19s ease-out forwards;
  }
  .say {
    position: absolute;
    inset: 38% 0 auto;
    margin: 0;
    text-align: center;
    font-size: clamp(14px, 9cqmin, 40px);
    color: #fff;
    text-shadow:
      0 2px 0 #d9588a,
      0 0 8px #d9588a;
    animation: pop 0.2s;
    pointer-events: none;
    z-index: 2;
  }
  @container stage (aspect-ratio < 1) {
    /* 한 폰을 둘이: 위아래로 */
    .wrap {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) minmax(0, 1fr) 10px;
    }
    /* 내 판만: 상대 판은 위에 작게, 내 판은 손이 닿는 아래에 */
    .wrap.solo {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) minmax(0, 2.6fr) 10px;
    }
    .solo .side:not(.small) {
      order: 0;
      grid-row: 2;
    }
    .solo .small {
      grid-row: 1;
    }
    .small .well {
      align-items: center;
    }
  }
  @keyframes fall {
    from {
      transform: translateY(-180%);
    }
  }
  @keyframes nudge {
    to {
      transform: scale(1.14) rotate(5deg);
    }
  }
  @keyframes burst {
    40% {
      transform: scale(1.2);
    }
    to {
      transform: scale(0.2);
      opacity: 0;
    }
  }
  @keyframes pop {
    from {
      scale: 0.6;
    }
  }
</style>
