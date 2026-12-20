<script lang="ts">
  import { onDestroy, onMount, type Component } from 'svelte';
  import { charById } from '../data/characters';
  import { newSeed } from '../core/random';
  import { load, remove, save } from '../core/save';
  import type { Link, Msg } from '../net/link';
  import { isMuted, play, setMuted } from '../core/sfx';
  import { gameById, type GameId } from '../games';
  import { HELP } from '../games/help';
  import CharFace from './CharFace.svelte';
  import { isLocal, type GameNet, type GameProps, type Hud, type Player, type Side } from './types';

  let {
    id,
    players,
    onWin,
    onExit,
    link = null,
    seed: firstSeed = 0,
  }: {
    id: GameId;
    players: [Player, Player];
    onWin: (s: Side) => void;
    onExit: () => void;
    /** 폰 두 대 대전 연결 */
    link?: Link | null;
    seed?: number;
  } = $props();

  /** 두 폰이 함께 쓰는 판 씨앗(다시 하면 새로 정해 상대에게 알린다) */
  let seed = $state(firstSeed);

  const info = $derived(gameById(id));
  const saveKey = $derived('game:' + id);

  let View = $state<Component<GameProps> | null>(null);
  let runId = $state(0);
  let saved = $state<unknown>(null);
  let paused = $state(false);
  let muted = $state(isMuted());
  let result = $state<{ r: Side | null | 'clear'; summary?: string } | null>(null);
  let hud = $state<Hud>({ turn: null, scores: ['', ''], text: '' });

  // 연달아 할 때 지난 판에 이긴 쪽(진 사람이 먼저 두게). 한 기기에서는 친구 조합별로 저장하고,
  // 폰 두 대는 이 자리 동안만 기억하되 「한 판 더」 때 상대 폰에 함께 보내 맞춘다.
  let winner: Side | undefined = undefined;
  let lastWinner = $state<Side | undefined>(undefined);

  // 「하는 법」 창: 게임마다 처음 들어올 때 한 번 저절로 열린다. 열려 있는 동안 판은 멈춘다.
  const help = $derived(HELP[id]);
  let helpOpen = $state(false);
  let dlg = $state<HTMLDialogElement>();
  onMount(() => (helpOpen = !load<boolean>('help:' + id, false)));
  $effect(() => {
    if (!dlg) return;
    if (helpOpen && !dlg.open) dlg.showModal();
    else if (!helpOpen && dlg.open) dlg.close();
  });
  function closeHelp() {
    helpOpen = false;
    save('help:' + id, true);
  }

  // 같은 친구 조합일 때만 이어 한다
  const sig = $derived(players.map((p) => p.char + (p.cpu ? '*' : '')).join('/'));

  $effect(() => {
    const s = link ? null : load<{ sig: string; state: unknown } | null>(saveKey, null);
    saved = s && s.sig === sig ? s.state : null;
    const w = link ? null : load<{ sig: string; side: Side } | null>('last:' + id, null);
    winner = lastWinner = w && w.sig === sig ? w.side : undefined;
    info.load().then((m) => (View = m.default));
  });

  function restart(fromPeer = false, peerSeed?: number, peerWinner?: Side) {
    if (link) {
      seed = peerSeed ?? newSeed();
      if (fromPeer) winner = peerWinner ?? winner;
      else link.send({ t: 'restart', seed, winner });
    }
    lastWinner = winner;
    remove(saveKey);
    saved = null;
    result = null;
    paused = false;
    hud = { turn: null, scores: ['', ''], text: '' };
    runId++;
  }

  let alive = true;
  onDestroy(() => (alive = false));

  // 상대 폰이 다시 하기를 누르면 같이 새 판
  $effect(() =>
    link?.on((m: Msg) => m.t === 'restart' && restart(true, m.seed as number, m.winner as Side | undefined)),
  );
  /** 지금 판에서 온 콜백인지(다시 시작하거나 화면을 떠난 뒤 늦게 온 것은 버림) */
  function live(run: number) {
    return alive && run === runId;
  }

  const gameProps = $derived.by<GameProps>(() => {
    const run = runId;
    const l = link;
    const sd = seed;
    const lw = lastWinner;
    const net: GameNet | undefined = l
      ? {
          seed: sd,
          send: (a) => l.send({ t: 'act', seed: sd, a }),
          on: (fn) => l.on((m: Msg) => m.t === 'act' && m.seed === sd && fn(m.a)),
        }
      : undefined;
    return {
    net,
    players,
    saved,
    lastWinner: lw,
    paused: paused || !!result || helpOpen,
    onSave: (state) => live(run) && !l && save(saveKey, { sig, state }),
    onHud: (h) => live(run) && Object.assign(hud, h),
    onEnd: (r, summary) => {
      if (!live(run) || result) return;
      remove(saveKey);
      result = { r, summary };
      if (r === 0 || r === 1) {
        onWin(r);
        winner = r;
        if (!l) save('last:' + id, { sig, side: r });
      }
      play(r === 'clear' || (r !== null && isLocal(players[r])) ? 'win' : 'bad');
    },
    };
  });

  function onKey(e: KeyboardEvent) {
    // 게임 안의 다른 창(오목 규칙 등)이 열려 있으면 Esc는 그 창만 닫는다
    if (e.key === 'Escape' && !result && !helpOpen && !document.querySelector('dialog[open]')) {
      paused = !paused;
      play('click');
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<main>
  <header>
    {#each players as p, i}
      <div class="pl" class:turn={hud.turn === i} class:right={i === 1}>
        <CharFace id={p.char} size="var(--face)" mood={hud.turn === i ? 'think' : 'idle'} />
        <div>
          <b>{charById(p.char).name}{p.cpu ? ' (CPU)' : p.remote ? ' 📱' : ''}</b>
          <span class="sc">{hud.scores[i]}</span>
        </div>
        {#if hud.clock && hud.turn === i}
          <span class="tm" class:low={hud.clock.left <= 5} style:--p={hud.clock.left / hud.clock.total}>⏱ {Math.ceil(hud.clock.left)}</span>
        {/if}
      </div>
      {#if i === 0}
        <div class="mid">
          <b>{info.name}</b>
          <span>{hud.text}</span>
        </div>
      {/if}
    {/each}
    <div class="tools">
      <button
        class="btn"
        aria-label={muted ? '소리 켜기' : '소리 끄기'}
        onclick={() => {
          muted = !muted;
          setMuted(muted);
        }}>{muted ? '🔇' : '🔊'}</button
      >
      <button class="btn" aria-label="하는 법" onclick={() => (helpOpen = true)}>❓<span class="lb"> 하는 법</span></button>
      <button class="btn" aria-label="쉬기" onclick={() => (paused = true)}>⏸<span class="lb"> 쉬기</span></button>
    </div>
  </header>

  <section class="stage">
    {#if View}
      {#key runId}
        <View {...gameProps} />
      {/key}
    {/if}
  </section>

  {#if paused && !result}
    <div class="overlay">
      <div class="box panel">
        <h2>잠깐 쉬어요 ☁️</h2>
        <p>{link ? '상대 폰은 그대로 기다려요.' : '지금 판은 저장돼 있어요.'}</p>
        <button class="btn primary" onclick={() => (paused = false)}>계속하기</button>
        <button class="btn" onclick={() => (helpOpen = true)}>❓ 하는 법</button>
        <button class="btn" onclick={() => restart()}>처음부터</button>
        <button class="btn" onclick={onExit}>섬으로 돌아가기</button>
      </div>
    </div>
  {/if}

  {#if result}
    {@const r = result.r}
    <div class="overlay">
      <div class="box panel">
        {#if r === 'clear'}
          <div class="faces">
            <CharFace id={players[0].char} size="var(--mid)" mood="happy" />
            <CharFace id={players[1].char} size="var(--mid)" mood="happy" />
          </div>
          <h2>둘이 함께 성공! 🎉</h2>
        {:else if r === null}
          <div class="faces">
            <CharFace id={players[0].char} size="var(--mid)" mood="think" />
            <CharFace id={players[1].char} size="var(--mid)" mood="think" />
          </div>
          <h2>비겼어요!</h2>
        {:else}
          <div class="faces">
            <CharFace id={players[r].char} size="var(--big)" mood="happy" />
            <CharFace id={players[1 - r].char} size="var(--small)" mood="sad" />
          </div>
          <h2>{charById(players[r].char).name} 승리! 🎉</h2>
        {/if}
        {#if result.summary}<p>{result.summary}</p>{/if}
        <button class="btn primary" onclick={() => restart()}>한 판 더</button>
        <button class="btn" onclick={onExit}>섬으로 돌아가기</button>
      </div>
    </div>
  {/if}
  <!-- 바깥(어두운 부분)을 누르면 닫힌다. Esc는 dialog가 스스로 닫는다 -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <dialog
    bind:this={dlg}
    class="help panel"
    aria-labelledby="help-title"
    onclose={() => helpOpen && closeHelp()}
    onclick={(e) => e.target === dlg && closeHelp()}
  >
    <div class="in">
      <h2 id="help-title">{info.icon} {info.name}</h2>
      <p class="goal">🏆 {help.goal}</p>
      <ul>
        {#each help.how as h}<li>{h}</li>{/each}
      </ul>
      {#if help.keys}<p class="keys">⌨️ 맥 키보드: {help.keys}</p>{/if}
      <p class="more">언제든 위의 ❓ 단추로 다시 볼 수 있어요.</p>
      <button class="btn primary" onclick={closeHelp}>알겠어요</button>
    </div>
  </dialog>
</main>

<style>
  main {
    --face: 52px;
    --big: 130px;
    --mid: 100px;
    --small: 80px;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 18px;
    background: rgb(255 255 255 / 0.55);
  }
  .pl {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 14px 4px 4px;
    border-radius: 999px;
    border: 3px solid transparent;
    min-width: 210px;
  }
  .pl.right {
    flex-direction: row-reverse;
    padding: 4px 4px 4px 14px;
    text-align: right;
  }
  /* 차례 시간: 남은 만큼 차오른 알약 */
  .tm {
    margin-left: auto;
    padding: 1px 9px;
    border-radius: 999px;
    font-size: 14px;
    white-space: nowrap;
    background: linear-gradient(90deg, #8fe3cf calc(var(--p) * 100%), #eee calc(var(--p) * 100%));
  }
  .pl.right .tm {
    margin-left: 0;
    margin-right: auto;
  }
  .tm.low {
    background: linear-gradient(90deg, #ff9f9f calc(var(--p) * 100%), #eee calc(var(--p) * 100%));
    animation: pulse 0.5s ease-in-out infinite alternate;
  }
  @keyframes pulse {
    to {
      transform: scale(1.12);
    }
  }
  .pl.turn {
    border-color: var(--accent);
    background: #fff;
  }
  .pl:first-child.turn {
    border-color: var(--p1);
  }
  .pl.right.turn {
    border-color: var(--p2);
  }
  .sc {
    display: block;
    font-size: 15px;
    color: var(--ink-soft);
  }
  .mid {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .mid b {
    font-size: 20px;
  }
  .mid span {
    font-size: 16px;
    color: var(--ink-soft);
    min-height: 1.3em;
  }
  .tools {
    display: flex;
    gap: 8px;
  }
  /* 게임 판은 이 영역 크기(cqw·cqh)에 맞춘다 */
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    container: stage / size;
  }
  .overlay {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(91 70 54 / 0.3);
    z-index: 50;
  }
  .box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 28px 48px;
    min-width: min(340px, 92vw);
    max-height: 94vh;
    overflow: auto;
    animation: pop 0.25s ease-out;
  }
  .box h2 {
    margin: 4px 0;
    font-size: 30px;
  }
  .box p {
    margin: 0;
    color: var(--ink-soft);
    max-width: 420px;
    text-align: center;
  }
  .box .btn {
    width: 100%;
  }
  .faces {
    display: flex;
    align-items: end;
    gap: 16px;
  }
  /* 폰: 머리줄을 작게 */
  @media (max-height: 560px), (max-width: 700px) {
    main {
      --face: 34px;
      --big: 84px;
      --mid: 64px;
      --small: 52px;
    }
    header {
      gap: 6px;
      padding: 4px 8px;
    }
    .pl {
      min-width: 0;
      gap: 6px;
      padding: 2px 10px 2px 2px;
      border-width: 2px;
    }
    .pl.right {
      padding: 2px 2px 2px 10px;
    }
    .pl b {
      font-size: 14px;
    }
    .sc {
      font-size: 12px;
    }
    .mid b {
      font-size: 15px;
    }
    .mid span {
      font-size: 13px;
    }
    .tools .btn {
      padding: 0.35em 0.75em;
      font-size: 15px;
    }
    .lb {
      display: none;
    }
    .box {
      padding: 16px 22px;
      gap: 8px;
    }
    .box h2 {
      font-size: 22px;
    }
  }
  /* 세로 폰: 이름·점수 한 줄, 안내 글은 아래 줄 */
  @media (max-width: 700px) and (orientation: portrait) {
    header {
      flex-wrap: wrap;
    }
    .pl.right {
      order: 1;
      margin-left: auto;
    }
    .tools {
      order: 2;
    }
    .mid {
      order: 3;
      flex-basis: 100%;
    }
  }
  .help {
    padding: 0;
    border: 0;
    color: inherit;
    width: min(560px, 94vw);
    max-height: 92dvh;
  }
  .help::backdrop {
    background: rgb(91 70 54 / 0.3);
  }
  .help .in {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 22px 26px;
  }
  .help h2 {
    margin: 0;
    font-size: 24px;
  }
  .help p,
  .help ul {
    margin: 0;
    line-height: 1.5;
  }
  .help ul {
    padding-left: 1.2em;
  }
  .help .goal {
    font-weight: 700;
  }
  .help .keys,
  .help .more {
    color: var(--ink-soft);
    font-size: 14px;
  }
  /* 터치 기기에서는 키보드 안내를 숨긴다 */
  @media (pointer: coarse) {
    .help .keys {
      display: none;
    }
  }
  @media (max-height: 560px), (max-width: 700px) {
    .help .in {
      padding: 14px 16px;
      gap: 6px;
      font-size: 14px;
    }
    .help h2 {
      font-size: 19px;
    }
  }
  @keyframes pop {
    from {
      transform: scale(0.85);
      opacity: 0;
    }
  }
</style>
