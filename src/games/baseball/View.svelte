<script lang="ts">
  import { onMount } from 'svelte';
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { makeRng, newSeed } from '../../core/random';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { cpuGuess, guess, init, LEN, randomCode, ready, setSecret, valid, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  type Msg = { k: 'secret' | 'guess'; c: string };

  const rng = makeRng(net?.seed ?? newSeed());
  let s = $state<State>(saved && !(saved as State).over ? (saved as State) : init());
  let input = $state('');
  /** 한 기기에서 둘이 할 때: 숨길 숫자를 넣기 전 「상대는 보지 마세요」 */
  let gate = $state(true);
  let ended = false;

  const locals = $derived(([0, 1] as Side[]).filter((i) => isLocal(players[i])));
  /** 숨긴 숫자를 넣을 차례인 이 기기 사람 */
  const entering = $derived(locals.find((i) => s.secrets[i] === null) ?? null);
  const myTurn = $derived(ready(s) && !s.over && isLocal(players[s.turn]));
  /** 내 숫자를 보여 줘도 되는 사람(이 기기에 한 명만 있을 때) */
  const mine = $derived(locals.length === 1 ? locals[0] : null);
  const name = (i: Side) => charById(players[i].char).name;

  onMount(() => {
    // CPU는 바로 숫자를 숨긴다
    ([0, 1] as Side[]).forEach((i) => {
      if (players[i].cpu && !s.secrets[i]) s = setSecret(s, i, randomCode(rng));
    });
  });

  $effect(() => {
    let text = '';
    if (s.over) text = '';
    else if (!ready(s)) text = entering !== null ? `${name(entering)}: 숨길 숫자 ${LEN}개를 정해요` : '상대가 숫자를 숨기는 중…';
    else text = `${name(s.turn)} 차례${s.lastChance ? ' · 마지막 기회!' : ''}`;
    onHud({
      turn: ready(s) && !s.over ? s.turn : null,
      scores: [`⚾ ${s.tries[0].length}번`, `⚾ ${s.tries[1].length}번`],
      text,
    });
  });

  turnClock({
    seconds: TURN_SECONDS.baseball,
    key: () => (!ready(s) || s.over || players[s.turn].cpu ? null : s.tries[0].length + s.tries[1].length),
    paused: () => paused,
    onHud,
    onTimeout: () => {
      if (!isLocal(players[s.turn])) return;
      input = '';
      doGuess(randomCode(rng));
    },
  });

  // 상대 폰
  $effect(() =>
    net?.on((a) => {
      const m = a as Msg;
      const op = players.findIndex((p) => p.remote) as Side;
      if (m.k === 'secret' && op >= 0) s = setSecret(s, op, m.c);
      if (m.k === 'guess') doGuess(m.c, true);
    }),
  );

  // CPU 차례
  $effect(() => {
    if (!ready(s) || s.over || paused || !players[s.turn].cpu) return;
    const t = setTimeout(() => doGuess(cpuGuess(s.tries[s.turn], rng)), 1100);
    return () => clearTimeout(t);
  });

  function press(d: string) {
    if (paused || input.length >= LEN || input.includes(d)) return play('bad');
    input += d;
    play('click');
  }

  function submit() {
    if (!valid(input)) return play('bad');
    if (entering !== null) {
      s = setSecret(s, entering, input);
      net?.send({ k: 'secret', c: input } satisfies Msg);
      play('place');
      gate = true;
    } else if (myTurn) doGuess(input);
    input = '';
    onSave($state.snapshot(s));
  }

  function doGuess(c: string, fromPeer = false) {
    if (!ready(s) || s.over) return;
    if (!fromPeer) net?.send({ k: 'guess', c } satisfies Msg);
    const who = s.turn;
    s = guess(s, c);
    const t = s.tries[who].at(-1)!;
    play(t.s === LEN ? 'coin' : t.s || t.b ? 'hit' : 'flip');
    onSave($state.snapshot(s));
    if (s.over && !ended) {
      ended = true;
      const n = s.tries[s.winner ?? 0].length;
      setTimeout(() => onEnd(s.winner, s.winner === null ? `둘 다 ${n}번 만에 맞혔어요` : `${n}번 만에 맞혔어요`), 1600);
    }
  }

  function onkey(e: KeyboardEvent) {
    if (e.isComposing || e.keyCode === 229) return;
    if (!(entering !== null && !needGate) && !myTurn) return;
    if (/^[1-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') input = input.slice(0, -1);
    else if (e.key === 'Enter') submit();
  }

  /** 둘 다 이 기기에 있을 때만 가림막이 필요하다 */
  const needGate = $derived(entering !== null && locals.length === 2 && gate);
  const showPad = $derived((entering !== null && !needGate) || myTurn);

  function shown(i: Side): string {
    const c = s.secrets[i];
    if (!c) return '···';
    return s.over || i === mine ? c : '🔒🔒🔒';
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="wrap">
  {#each [0, 1] as const as i (i)}
    <section class="col" class:right={i === 1} class:now={ready(s) && !s.over && s.turn === i}>
      <h3>{name(i)}가 부른 숫자 <small>숨긴 숫자 <b>{shown(i)}</b></small></h3>
      <ol>
        {#each s.tries[i] as t, k (k)}
          <li class:hit={t.s === LEN}>
            <span class="g">{t.g}</span>
            {#if t.s === LEN}
              <span class="tag ok">홈런!</span>
            {:else if t.s + t.b === 0}
              <span class="tag out">아웃</span>
            {:else}
              {#if t.s}<span class="tag st">{t.s}S</span>{/if}
              {#if t.b}<span class="tag ball">{t.b}B</span>{/if}
            {/if}
          </li>
        {:else}
          <li class="empty">{ready(s) ? '아직 안 불렀어요' : ''}</li>
        {/each}
      </ol>
    </section>
  {/each}

  <section class="mid">
    {#if needGate}
      <div class="gate panel">
        <p><b>{name(entering!)}</b> 차례예요.<br />상대는 화면을 보지 마세요 🙈</p>
        <button class="btn primary" onclick={() => (gate = false)}>숫자 숨기기</button>
      </div>
    {:else if showPad}
      <p class="ask">
        {entering !== null ? '숨길 숫자 (1~9, 서로 다르게)' : `${name((1 - s.turn) as Side)}의 숫자는?`}
      </p>
      <div class="slots">
        {#each Array(LEN) as _, k (k)}
          <span class:on={k < input.length}>{entering !== null && k < input.length ? '●' : (input[k] ?? '')}</span>
        {/each}
      </div>
      <div class="pad">
        {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
          <button class="key" disabled={input.includes(d)} onclick={() => press(d)}>{d}</button>
        {/each}
        <button class="key small" onclick={() => (input = input.slice(0, -1))} aria-label="지우기">⌫</button>
        <button class="key ok" disabled={input.length < LEN} onclick={submit}>확인</button>
      </div>
    {:else if !s.over}
      <p class="wait">{ready(s) ? `${name(s.turn)}${players[s.turn].cpu ? '(CPU)' : ''}가 생각 중…` : '상대가 숫자를 숨기는 중…'}</p>
    {/if}
    <p class="rule">자리·숫자 다 맞으면 <b>S</b>, 숫자만 맞으면 <b>B</b></p>
  </section>
</div>

<style>
  .wrap {
    --k: clamp(38px, min(12.5cqh, 8cqw), 66px);
    height: 100%;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    grid-template-areas: 'a mid b';
    gap: clamp(6px, 2cqmin, 18px);
    padding: clamp(6px, 2cqmin, 16px);
  }
  .col {
    grid-area: a;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: rgb(255 255 255 / 0.65);
    border: 3px solid var(--p1);
    border-radius: 18px;
    padding: 8px 10px;
    opacity: 0.75;
  }
  .col.right {
    grid-area: b;
    border-color: var(--p2);
  }
  .col.now {
    opacity: 1;
    box-shadow: var(--shadow);
  }
  h3 {
    margin: 0 0 6px;
    font-size: clamp(13px, 3.4cqmin, 18px);
    text-align: center;
  }
  h3 small {
    display: block;
    font-size: 0.75em;
    color: var(--ink-soft);
  }
  h3 b {
    letter-spacing: 2px;
    color: #d9822b;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
    background: #fff;
    border-radius: 10px;
    padding: 3px 10px;
    font-size: clamp(14px, 3.6cqmin, 20px);
  }
  li.hit {
    background: #fff4d6;
  }
  li.empty {
    background: none;
    color: var(--ink-soft);
    font-size: 13px;
  }
  .g {
    flex: 1;
    letter-spacing: 3px;
  }
  .tag {
    border-radius: 999px;
    padding: 0 8px;
    color: #fff;
    font-size: 0.8em;
  }
  .st {
    background: #f59ac0;
  }
  .ball {
    background: #7cc3f0;
  }
  .out {
    background: #b9a99a;
  }
  .ok {
    background: var(--accent);
  }
  .mid {
    grid-area: mid;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(4px, 1.5cqh, 10px);
    min-height: 0;
  }
  .ask,
  .wait,
  .rule {
    margin: 0;
    text-align: center;
    color: var(--ink-soft);
    font-size: clamp(12px, 3.2cqmin, 16px);
  }
  .wait {
    color: var(--ink);
  }
  .slots {
    display: flex;
    gap: 6px;
  }
  .slots span {
    display: grid;
    place-items: center;
    width: calc(var(--k) * 0.9);
    height: calc(var(--k) * 0.9);
    border-radius: 12px;
    background: #fff;
    border: 3px dashed var(--line);
    font-size: calc(var(--k) * 0.5);
  }
  .slots span.on {
    border-style: solid;
    border-color: var(--accent);
  }
  .pad {
    display: grid;
    grid-template-columns: repeat(3, var(--k));
    gap: 6px;
  }
  .key {
    height: var(--k);
    border-radius: 14px;
    background: var(--card);
    box-shadow: 0 3px 0 var(--line);
    font-size: calc(var(--k) * 0.45);
    touch-action: manipulation;
  }
  .key:disabled {
    opacity: 0.35;
  }
  .key.ok {
    grid-column: span 2;
    background: var(--accent);
    color: #fff;
    box-shadow: 0 3px 0 #d98f1f;
    font-size: calc(var(--k) * 0.36);
  }
  .gate {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 18px 22px;
    text-align: center;
  }
  .gate p {
    margin: 0;
    line-height: 1.6;
  }
  /* 세로 화면: 기록 두 칸 위, 숫자판 아래 */
  @container stage (aspect-ratio < 1) {
    .wrap {
      --k: clamp(38px, min(7.5cqh, 17cqw), 66px);
      grid-template-columns: 1fr 1fr;
      grid-template-rows: minmax(0, 1fr) auto;
      grid-template-areas: 'a b' 'mid mid';
    }
  }
</style>
