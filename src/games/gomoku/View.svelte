<script lang="ts">
  import { untrack } from 'svelte';
  import Piece from '../../app/Piece.svelte';
  import { turnClock, TURN_SECONDS } from '../../app/turnClock.svelte';
  import { isLocal, type GameProps, type Side } from '../../app/types';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { choose, plan, thinkMs } from './ai';
  import {
    apply,
    DEFAULT_RULES,
    describe,
    firstAfter,
    forbidden,
    init,
    isState,
    N,
    PRESETS,
    presetOf,
    sameRules,
    winner,
    type Ban,
    type Long,
    type Rules,
    type State,
  } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net, lastWinner }: GameProps = $props();

  // 폰 두 대: 방을 만든 폰(1P)의 규칙으로 둔다. 손님 폰은 들어오면 hello를 보내 규칙을 받는다.
  // 둔 수는 칸 번호(숫자)만 보낸다.
  type Msg = number | { k: 'rules'; rules: Rules } | { k: 'hello' };
  const me = players.findIndex((p) => isLocal(p)) as Side | -1;
  const host = !net || me === 0;

  const KINDS = ['pink', 'mint'];
  const NAMES = ['🩷 딸기 마카롱', '🩵 민트 마카롱'];
  const BAN_TEXT: Record<Ban, string> = {
    '33': '삼삼(열린 삼 두 줄)은 둘 수 없어요',
    '44': '사사(넷 두 줄)는 둘 수 없어요',
    long: '여섯 개 이상(장목)은 둘 수 없어요',
  };

  /** 다음 판에 쓸 규칙(이 기기에 저장) */
  let myRules = $state<Rules>({ ...DEFAULT_RULES, ...load<Partial<Rules>>('gomoku:rules', {}) });
  /** 둔 자리를 한 번 더 확인할지(이 기기 설정, 기본 꺼짐) */
  let confirm = $state(load('gomoku:confirm', false));

  function fresh(rules: Rules): State {
    return init(rules, firstAfter(lastWinner));
  }
  // svelte-ignore state_referenced_locally
  let s = $state<State | null>(
    isState(saved) && !saved.over ? saved : net && !host ? null : fresh($state.snapshot(myRules)),
  );
  let hover = $state<number | null>(null);
  /** 확인을 기다리는 자리 */
  let pending = $state<number | null>(null);
  let setOpen = $state(false);
  let dlg = $state<HTMLDialogElement>();
  const hold = $derived(paused || setOpen);
  const human = $derived(!!s && isLocal(players[s.turn]));

  $effect(() => {
    if (!dlg) return;
    if (setOpen && !dlg.open) dlg.showModal();
    else if (!setOpen && dlg.open) dlg.close();
  });

  $effect(() => {
    if (!s) {
      onHud({ turn: null, scores: [NAMES[0], NAMES[1]], text: '방을 만든 쪽 규칙을 받는 중…' });
      return;
    }
    const p = players[s.turn];
    onHud({
      turn: s.over ? null : s.turn,
      scores: [0, 1].map((k) => NAMES[k] + (s!.first === k ? ' · 먼저' : '')) as [string, string],
      text: s.over ? '' : `${charById(p.char).name} ${p.cpu ? '생각 중…' : '차례'} · ${s.moves + 1}수째`,
    });
  });

  // CPU: 사람처럼 잠깐 생각하고 둔다
  $effect(() => {
    if (!s || s.over || hold || !players[s.turn].cpu) return;
    const snap = $state.snapshot(s) as State;
    const { move, why } = plan(snap);
    const t = setTimeout(() => put(move), thinkMs(snap, why));
    return () => clearTimeout(t);
  });

  turnClock({
    seconds: TURN_SECONDS.gomoku,
    key: () => (!s || s.over || players[s.turn].cpu ? null : s.moves),
    paused: () => hold,
    onHud,
    onTimeout: () => {
      if (!s || !isLocal(players[s.turn])) return;
      put(pending ?? choose($state.snapshot(s) as State));
    },
  });

  let warn = $state('');
  let warnTimer = 0;
  function say(text: string) {
    warn = text;
    clearTimeout(warnTimer);
    warnTimer = setTimeout(() => (warn = ''), 1800) as unknown as number;
  }

  function send(m: Msg) {
    net?.send(m);
  }

  $effect(() => {
    if (!net) return;
    const off = net.on((raw) => {
      const m = raw as Msg;
      if (typeof m === 'number') put(m, true);
      else if (m.k === 'hello' && host && s) send({ k: 'rules', rules: $state.snapshot(s.rules) as Rules });
      else if (m.k === 'rules' && !host && (!s || s.moves === 0)) {
        s = fresh(m.rules);
        pending = null;
      }
    });
    untrack(() => {
      if (host && s && s.moves === 0) send({ k: 'rules', rules: $state.snapshot(s.rules) as Rules });
      if (!host) send({ k: 'hello' });
    });
    return off;
  });

  function tap(i: number) {
    if (!s || s.over || s.board[i] !== null) return;
    const ban = forbidden(s, i, s.turn);
    if (ban) {
      play('bad');
      say(BAN_TEXT[ban]);
      return;
    }
    if (confirm) {
      play('click');
      pending = pending === i ? null : i;
      return;
    }
    put(i);
  }

  function put(i: number, fromPeer = false) {
    if (!s || s.over || s.board[i] !== null) return;
    const ban = forbidden(s, i, s.turn);
    if (ban) {
      play('bad');
      say(BAN_TEXT[ban]);
      return;
    }
    pending = null;
    if (!fromPeer) send(i);
    s = apply(s, i);
    play('place');
    onSave($state.snapshot(s));
    const w = winner(s);
    if (w !== undefined) {
      const done = s;
      setTimeout(() => onEnd(w, w === null ? `${done.moves}수 · 더 이길 자리가 없어 비겼어요` : `${done.moves}수 만에 끝났어요`), 1100);
    }
  }

  // ── 규칙 설정 ──
  /** 지금 판에 바로 쓸 수 있나: 아직 아무도 안 뒀고, 폰 두 대면 방장 차례일 때 */
  const canApplyNow = $derived(!!s && s.moves === 0 && host && (!net || s.turn === me));
  const preset = $derived(presetOf(myRules));
  const differs = $derived(!!s && !sameRules(myRules, s.rules));

  function setRules(r: Rules) {
    myRules = { ...r };
    save('gomoku:rules', myRules);
    if (canApplyNow && s) {
      s = init(myRules, s.first);
      pending = null;
      onSave($state.snapshot(s));
      send({ k: 'rules', rules: $state.snapshot(myRules) as Rules });
    }
  }
  function change<K extends keyof Rules>(k: K, v: Rules[K]) {
    setRules({ ...myRules, [k]: v });
  }
  const LONGS: [Long, string][] = [
    ['win', '이겨요'],
    ['nowin', '승리 아님'],
    ['ban', '못 둬요'],
  ];

  /** 이 칸을 지금 차례가 못 두나(손으로 둘 때만 표시) */
  function banned(i: number): boolean {
    return !!s && forbidden(s, i, s.turn) !== null;
  }
  const px = (i: number) => i % N;
  const py = (i: number) => Math.floor(i / N);
</script>

<div class="wrap">
  <button class="btn rules" onclick={() => (setOpen = true)} aria-label="규칙 설정">
    ⚙️ <span>{s ? (PRESETS.find((p) => sameRules(p.rules, s!.rules))?.name ?? '직접 고른 규칙') : '규칙'}</span>
  </button>

  {#if s}
    {@const st = s}
    <div class="board" style:--n={N}>
      <!-- 선은 배경으로, 돌은 교차점 위 칸에 -->
      {#each st.board as c, i (i)}
        <button
          class="pt"
          class:win={st.line.includes(i)}
          disabled={!human || hold || st.over || c !== null}
          onclick={() => tap(i)}
          onpointerenter={() => (hover = i)}
          onpointerleave={() => (hover = null)}
          aria-label="{py(i) + 1}행 {px(i) + 1}열"
        >
          {#if c !== null}
            <span class="drop" class:last={st.last === i}><Piece kind={KINDS[c]} size="84cqmin" /></span>
          {:else if pending === i && human}
            <span class="pend"><Piece kind={KINDS[st.turn]} size="84cqmin" /></span>
          {:else if hover === i && human && !st.over}
            {#if banned(i)}
              <span class="ban">✕</span>
            {:else}
              <Piece kind={KINDS[st.turn]} size="84cqmin" ghost />
            {/if}
          {/if}
        </button>
      {/each}
      {#if pending !== null && human && !st.over}
        {@const x = px(pending)}
        {@const y = py(pending)}
        <div
          class="ask panel"
          class:below={y < 3}
          class:l={x < 3}
          class:r={x > N - 4}
          style:--x={x}
          style:--y={y}
        >
          <span>여기 둘까요?</span>
          <button class="btn primary" onclick={() => pending !== null && put(pending)}>✓ 둘게요</button>
          <button
            class="btn"
            onclick={() => {
              pending = null;
              play('click');
            }}>✕</button
          >
        </div>
      {/if}
    </div>
  {:else}
    <p class="wait panel">방을 만든 쪽 규칙을 받는 중이에요…</p>
  {/if}
  {#if warn}<p class="warn">{warn}</p>{/if}
</div>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dlg}
  class="set panel"
  aria-labelledby="gm-set"
  onclose={() => (setOpen = false)}
  onclick={(e) => e.target === dlg && (setOpen = false)}
>
  <div class="in">
    <h2 id="gm-set">⚙️ 오목 규칙</h2>
    {#if host}
      <div class="presets">
        {#each PRESETS as p (p.id)}
          <button class="chip" class:on={preset === p.id} onclick={() => setRules(p.rules)}>{p.name}</button>
        {/each}
        <span class="chip ghost" class:on={preset === null}>직접 고르기</span>
      </div>
      <p class="desc">{PRESETS.find((p) => p.id === preset)?.desc ?? describe(myRules)}</p>

      <fieldset>
        <legend>세부 규칙</legend>
        <label class="row"><input type="checkbox" checked={myRules.ban33} onchange={(e) => change('ban33', e.currentTarget.checked)} /> 삼삼(열린 삼 두 줄) 금지</label>
        <label class="row"><input type="checkbox" checked={myRules.ban44} onchange={(e) => change('ban44', e.currentTarget.checked)} /> 사사(넷 두 줄) 금지 <small>· 사삼은 언제나 돼요</small></label>
        <div class="row">
          <span>여섯 개 이상(장목)</span>
          <div class="seg">
            {#each LONGS as [v, name]}
              <button class:on={myRules.long === v} onclick={() => change('long', v)}>{name}</button>
            {/each}
          </div>
        </div>
        <div class="row">
          <span>금수·장목 규칙은</span>
          <div class="seg">
            <button class:on={myRules.who === 'both'} onclick={() => change('who', 'both')}>둘 다</button>
            <button class:on={myRules.who === 'first'} onclick={() => change('who', 'first')}>먼저 두는 사람만</button>
          </div>
        </div>
        <label class="row"><input type="checkbox" checked={myRules.caro} onchange={(e) => change('caro', e.currentTarget.checked)} /> 양 끝이 상대 돌로 막힌 다섯은 승리 아님</label>
      </fieldset>
      {#if differs}
        <p class="note">바꾼 규칙은 다음 판부터 적용돼요. 지금 판: {describe(s!.rules)}</p>
      {/if}
    {:else}
      <p class="desc">방을 만든 쪽이 정한 규칙으로 둬요.<br />{s ? describe(s.rules) : '규칙을 받는 중…'}</p>
    {/if}

    <fieldset>
      <legend>이 기기</legend>
      <label class="row">
        <input type="checkbox" bind:checked={confirm} onchange={() => save('gomoku:confirm', confirm)} />
        둔 자리를 한 번 더 확인하기
      </label>
      <small class="hint">켜면 칸을 누른 뒤 「둘게요」를 눌러야 놓여요. 잘못 누르면 다른 칸을 누르면 돼요.</small>
    </fieldset>
    <p class="hint">판에 두 수 이상 둘 자리가 남아 있어도, 누구도 다섯을 만들 수 없게 되면 비김으로 끝나요. 연달아 하면 지난 판에 진 사람이 먼저 둬요.</p>
    <button class="btn primary" onclick={() => (setOpen = false)}>닫기</button>
  </div>
</dialog>

<style>
  .wrap {
    position: relative;
    height: 100%;
    display: grid;
    place-items: center;
  }
  .rules {
    position: absolute;
    top: 6px;
    right: 8px;
    z-index: 2;
    font-size: 15px;
    padding: 0.35em 0.8em;
  }
  .board {
    --size: calc(min(100cqw, 100cqh) - 20px);
    --cell: calc(var(--size) / var(--n));
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    grid-template-rows: repeat(var(--n), 1fr);
    width: var(--size);
    aspect-ratio: 1;
    border-radius: 18px;
    background-color: #fde7c8;
    position: relative;
    box-shadow: 0 8px 0 #e0b98a, 0 16px 30px rgb(91 70 54 / 0.25);
    padding: 0;
  }
  .board::before {
    content: '';
    position: absolute;
    inset: calc(var(--cell) / 2 - 1px);
    border-right: 2px solid #c79a6b;
    border-bottom: 2px solid #c79a6b;
    background-image:
      linear-gradient(#c79a6b 2px, transparent 2px), linear-gradient(90deg, #c79a6b 2px, transparent 2px);
    background-size: var(--cell) var(--cell);
    pointer-events: none;
  }
  .pt {
    position: relative;
    container-type: size;
    min-height: 0;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
  }
  .pt:not(:disabled) {
    cursor: pointer;
  }
  /* 돌 크기에 꼭 맞게(줄 높이 때문에 테두리가 아래로 처지지 않게) */
  .drop,
  .pend {
    display: grid;
  }
  .drop {
    animation: drop 0.22s ease-out;
  }
  .last {
    outline: 3px solid var(--accent);
    border-radius: 50%;
  }
  .win .drop {
    animation: pulse 0.6s ease-in-out infinite alternate;
  }
  .pend {
    opacity: 0.75;
    border-radius: 50%;
    outline: 3px dashed var(--accent);
    animation: bob 0.7s ease-in-out infinite alternate;
  }
  @keyframes drop {
    from {
      transform: translateY(-14px) scale(1.3);
      opacity: 0;
    }
  }
  @keyframes pulse {
    to {
      transform: scale(1.25);
    }
  }
  @keyframes bob {
    to {
      transform: translateY(-3px);
    }
  }
  .ban {
    font-size: 70cqmin;
    color: #e06060;
    line-height: 1;
  }
  /* 확인 말풍선: 고른 칸 바로 위(위쪽 끝이면 아래)에 */
  .ask {
    position: absolute;
    z-index: 3;
    left: calc(var(--cell) * (var(--x) + 0.5));
    top: calc(var(--cell) * var(--y) - 6px);
    translate: -50% -100%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px 6px 12px;
    white-space: nowrap;
    font-size: 15px;
  }
  .ask.below {
    top: calc(var(--cell) * (var(--y) + 1) + 6px);
    translate: -50% 0;
  }
  .ask.l {
    translate: calc(var(--cell) * -0.5) -100%;
  }
  .ask.l.below {
    translate: calc(var(--cell) * -0.5) 0;
  }
  .ask.r {
    translate: calc(-100% + var(--cell) * 0.5) -100%;
  }
  .ask.r.below {
    translate: calc(-100% + var(--cell) * 0.5) 0;
  }
  .ask .btn {
    padding: 0.3em 0.8em;
    font-size: 15px;
  }
  .wait {
    padding: 18px 26px;
    color: var(--ink-soft);
  }
  .warn {
    position: absolute;
    left: 50%;
    bottom: 8px;
    translate: -50% 0;
    margin: 0;
    padding: 6px 16px;
    border-radius: 999px;
    background: #fff;
    color: #d04848;
    box-shadow: var(--shadow);
    z-index: 4;
    white-space: nowrap;
  }
  .set {
    padding: 0;
    border: 0;
    color: inherit;
    width: min(560px, 94vw);
    max-height: 92dvh;
  }
  .set::backdrop {
    background: rgb(91 70 54 / 0.3);
  }
  .set .in {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 20px 24px;
  }
  .set h2 {
    margin: 0;
    font-size: 22px;
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 0.35em 0.9em;
    border-radius: 999px;
    border: 2px solid var(--line);
    background: #fff;
    font-size: 15px;
  }
  .chip.on {
    border-color: var(--accent);
    background: #fff3dc;
    font-weight: 700;
  }
  .chip.ghost {
    color: var(--ink-soft);
    border-style: dashed;
  }
  .desc,
  .note,
  .hint {
    margin: 0;
    line-height: 1.45;
  }
  .desc {
    min-height: 2.9em;
  }
  .note {
    color: #c06a00;
    font-size: 14px;
  }
  .hint {
    color: var(--ink-soft);
    font-size: 13px;
  }
  fieldset {
    border: 2px solid var(--line);
    border-radius: 14px;
    padding: 8px 12px 10px;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  legend {
    padding: 0 6px;
    font-size: 14px;
    color: var(--ink-soft);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  .row small {
    color: var(--ink-soft);
  }
  .row input {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .seg {
    display: flex;
    margin-left: auto;
    border: 2px solid var(--line);
    border-radius: 999px;
    overflow: hidden;
  }
  .seg button {
    padding: 0.25em 0.75em;
    font-size: 14px;
    background: #fff;
  }
  .seg button + button {
    border-left: 2px solid var(--line);
  }
  .seg button.on {
    background: #fff3dc;
    font-weight: 700;
  }
  @media (max-height: 560px), (max-width: 700px) {
    .set .in {
      padding: 14px 16px;
      gap: 7px;
      font-size: 14px;
    }
    .set h2 {
      font-size: 18px;
    }
    .rules span {
      display: none;
    }
    .rules {
      top: 2px;
      right: 2px;
    }
  }
</style>
