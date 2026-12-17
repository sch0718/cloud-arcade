<script lang="ts">
  import CharFace from '../../app/CharFace.svelte';
  import { isLocal, type GameProps } from '../../app/types';
  import { newSeed } from '../../core/random';
  import { load, save } from '../../core/save';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { init, put, solved, type Level, type State } from './rules';

  let { players, saved, onSave, onHud, onEnd, paused, net }: GameProps = $props();

  // 폰 두 대: 방을 만든 폰(1P)이 난이도를 고르고, 넣은 칸만 주고받는다. 각자 자기 색으로 넣는다.
  type Msg = { k: 'start'; level: Level } | { k: 'put'; i: number; v: number };
  const me = players.findIndex((p) => isLocal(p)) as 0 | 1;
  const canPick = !net || me === 0;

  const FOODS = ['croissant', 'macaron', 'baguette', 'churros', 'orange', 'paella', 'crepe', 'montblanc', 'turron'];
  const LEVELS: [Level, string][] = [
    ['easy', '쉬움'],
    ['normal', '보통'],
    ['hard', '어려움'],
  ];

  let s = $state<State | null>(saved && !solved(saved as State) ? (saved as State) : null);
  let sel = $state<number | null>(null);
  let who = $state<0 | 1>(net ? me : 0);
  let food = $state(load('sudoku:pics', false));
  let shake = $state<number | null>(null);

  const active = $derived(!!s);
  const selVal = $derived(sel !== null && s ? s.cells[sel] : 0);

  function fmt(t: number) {
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }

  $effect(() => {
    if (!s) {
      onHud({ turn: null, scores: ['', ''], text: '난이도를 골라요' });
      return;
    }
    const mine = [0, 1].map((p) => s!.by.filter((b) => b === p).length);
    onHud({
      turn: who,
      scores: [`${mine[0]}칸 채움`, `${mine[1]}칸 채움`],
      text: `⏱ ${fmt(s.seconds)} · 실수 ${s.mistakes}번`,
    });
  });

  // 시간
  $effect(() => {
    if (!active || paused) return;
    const t = setInterval(() => {
      if (!s) return;
      s.seconds++;
      if (s.seconds % 10 === 0) onSave($state.snapshot(s));
    }, 1000);
    return () => clearInterval(t);
  });

  function start(level: Level, fromPeer = false) {
    play('pop');
    s = init(level, net?.seed ?? newSeed());
    if (!fromPeer) net?.send({ k: 'start', level } satisfies Msg);
    onSave($state.snapshot(s));
  }

  $effect(() =>
    net?.on((raw) => {
      const m = raw as Msg;
      if (m.k === 'start') start(m.level, true);
      else if (m.k === 'put' && s) apply(m.i, m.v, (1 - me) as 0 | 1, true);
    }),
  );

  function enter(v: number) {
    if (!s || sel === null || s.given[sel] || paused || solved(s)) return;
    apply(sel, v, who);
  }

  function apply(i: number, v: number, by: 0 | 1, fromPeer = false) {
    if (!s || s.given[i] || solved(s)) return;
    s = put(s, i, v, by);
    if (!fromPeer) net?.send({ k: 'put', i, v } satisfies Msg);
    onSave($state.snapshot(s));
    if (v && v !== s.solution[i]) {
      play('bad');
      shake = i;
      setTimeout(() => (shake = null), 400);
    } else play(v ? 'place' : 'click');
    if (solved(s)) {
      const done = s;
      const a = done.by.filter((b) => b === 0).length;
      const b = done.by.filter((b) => b === 1).length;
      setTimeout(
        () =>
          onEnd(
            'clear',
            `⏱ ${fmt(done.seconds)} · 실수 ${done.mistakes}번 · ${charById(players[0].char).name} ${a}칸, ${charById(players[1].char).name} ${b}칸`,
          ),
        600,
      );
    }
  }

  function onKey(e: KeyboardEvent) {
    if (!s || paused) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (net) return;
      who = who === 0 ? 1 : 0;
      return;
    }
    if (/^[1-9]$/.test(e.key)) return enter(Number(e.key));
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') return enter(0);
    const mv: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 };
    if (e.key in mv) {
      e.preventDefault();
      const n = (sel ?? 40) + mv[e.key];
      if (n >= 0 && n < 81) sel = n;
    }
  }

  function related(i: number, j: number) {
    const [r1, c1, r2, c2] = [Math.floor(i / 9), i % 9, Math.floor(j / 9), j % 9];
    return r1 === r2 || c1 === c2 || (Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3));
  }
</script>

<svelte:window onkeydown={onKey} />

{#snippet sym(v: number, size: string)}
  {#if food}
    <img src="art/food/{FOODS[v - 1]}.png" alt={String(v)} style:width={size} style:height={size} draggable="false" />
  {:else}
    <span class="num">{v}</span>
  {/if}
{/snippet}

<div class="wrap">
  {#if !s}
    <div class="pick panel">
      <h2>과일 스도쿠 🍊</h2>
      <p>가로줄·세로줄·굵은 3×3 칸에 같은 그림이 한 번씩만 들어가요.<br />둘이 함께 채워요!</p>
      <label class="tg"><input type="checkbox" bind:checked={food} onchange={() => save('sudoku:pics', food)} /> 숫자 대신 먹거리 그림</label>
      {#if canPick}
        <div class="lv">
          {#each LEVELS as [lv, name]}
            <button class="btn primary" onclick={() => start(lv)}>{name}</button>
          {/each}
        </div>
      {:else}
        <p class="wait">방을 만든 쪽이 난이도를 고르고 있어요…</p>
      {/if}
    </div>
  {:else}
    <div class="game">
      <div class="board">
        {#each s.cells as v, i (i)}
          <button
            class="c"
            class:given={s.given[i] > 0}
            class:sel={sel === i}
            class:rel={sel !== null && related(sel, i)}
            class:same={v > 0 && v === selVal}
            class:wrong={v > 0 && v !== s.solution[i]}
            class:p1={s.by[i] === 0}
            class:p2={s.by[i] === 1}
            class:shake={shake === i}
            class:br={i % 9 === 2 || i % 9 === 5}
            class:bb={Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5}
            onclick={() => {
              sel = i;
              play('click');
            }}
            aria-label="{Math.floor(i / 9) + 1}행 {(i % 9) + 1}열 {v || '빈칸'}"
          >
            {#if v}{@render sym(v, '78%')}{/if}
          </button>
        {/each}
      </div>
      <aside>
        <div class="who">
          <span>{net ? '내 색으로 넣어요' : '지금 넣는 사람'} {#if !net}<kbd>Tab</kbd>{/if}</span>
          <div>
            {#each players as p, k}
              <button class="me" class:on={who === k} disabled={!!net} onclick={() => (who = k as 0 | 1)}>
                <CharFace id={p.char} size="var(--k)" mood={who === k ? 'happy' : 'idle'} />
              </button>
            {/each}
          </div>
        </div>
        <div class="pad">
          {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as v}
            <button class="key" onclick={() => enter(v)}>
              {@render sym(v, '70%')}
              <small>{v}</small>
            </button>
          {/each}
          <button class="key erase" onclick={() => enter(0)}>지우기</button>
        </div>
        <label class="tg"><input type="checkbox" bind:checked={food} onchange={() => save('sudoku:pics', food)} /> 먹거리 그림</label>
      </aside>
    </div>
  {/if}
</div>

<style>
  .wrap {
    /* 숫자 단추 크기: 판 옆(가로)이나 아래(세로) 남는 자리에 맞춘다 */
    --k: clamp(32px, min(13cqh, 9cqw), 72px);
    height: 100%;
    display: grid;
    place-items: center;
  }
  .pick {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 30px 44px;
    text-align: center;
  }
  .pick h2 {
    margin: 0;
    font-size: 32px;
  }
  .pick p {
    margin: 0;
    color: var(--ink-soft);
    line-height: 1.6;
  }
  .lv {
    display: flex;
    gap: 12px;
  }
  .tg {
    display: flex;
    gap: 6px;
    align-items: center;
    cursor: pointer;
  }
  .tg input {
    accent-color: var(--accent);
    width: 18px;
    height: 18px;
  }
  .game {
    display: flex;
    gap: clamp(10px, 3cqmin, 24px);
    align-items: center;
  }
  .board {
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    grid-template-rows: repeat(9, 1fr);
    width: min(100cqh - 20px, 58cqw);
    aspect-ratio: 1;
    background: var(--card);
    border: 4px solid #b98a5e;
    border-radius: 16px;
    overflow: hidden;
    box-shadow: var(--shadow);
  }
  .c {
    display: grid;
    place-items: center;
    border-right: 1px solid #ecd9c6;
    border-bottom: 1px solid #ecd9c6;
    min-height: 0;
    container-type: size;
  }
  .c.br {
    border-right: 3px solid #b98a5e;
  }
  .c.bb {
    border-bottom: 3px solid #b98a5e;
  }
  .c.given {
    background: #fbf1e3;
  }
  .c.rel {
    background: #fff4d6;
  }
  .c.same {
    background: #ffe2a8;
  }
  .c.sel {
    background: #ffd27a;
  }
  .c.p1:not(.wrong) {
    box-shadow: inset 0 -5px 0 color-mix(in srgb, var(--p1) 70%, white);
  }
  .c.p2:not(.wrong) {
    box-shadow: inset 0 -5px 0 color-mix(in srgb, var(--p2) 70%, white);
  }
  .c.wrong {
    background: #ffd0d0;
  }
  .num {
    font-size: 60cqmin;
  }
  .given .num {
    color: var(--ink);
  }
  .c:not(.given) .num {
    color: #d9822b;
  }
  .shake {
    animation: shake 0.35s;
  }
  aside {
    display: flex;
    flex-direction: column;
    gap: clamp(6px, 2cqh, 16px);
    align-items: center;
  }
  .who {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    color: var(--ink-soft);
    font-size: 15px;
  }
  .who > div {
    display: flex;
    gap: 10px;
  }
  .me {
    border-radius: 50%;
    padding: 3px;
    border: 3px solid transparent;
    opacity: 0.5;
  }
  .me.on {
    border-color: var(--accent);
    opacity: 1;
  }
  kbd {
    background: #fff;
    border-radius: 6px;
    padding: 0 6px;
    font-family: inherit;
  }
  .pad {
    display: grid;
    grid-template-columns: repeat(3, var(--k));
    gap: 8px;
  }
  .key {
    position: relative;
    display: grid;
    place-items: center;
    height: var(--k);
    background: var(--card);
    border-radius: 16px;
    box-shadow: 0 4px 0 var(--line);
    container-type: size;
  }
  .key small {
    position: absolute;
    right: 6px;
    bottom: 2px;
    font-size: 13px;
    color: var(--ink-soft);
  }
  .key .num {
    font-size: 50cqmin;
  }
  .erase {
    grid-column: span 3;
    height: calc(var(--k) * 0.62);
  }
  /* 세로 화면: 판 아래에 단추 */
  @container stage (aspect-ratio < 1) {
    .wrap {
      --k: clamp(32px, min(8.5cqh, 15cqw), 64px);
    }
    .game {
      flex-direction: column;
    }
    .board {
      width: min(100cqw - 20px, 56cqh);
    }
    aside {
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: center;
    }
  }
  @keyframes shake {
    25% {
      translate: -4px 0;
    }
    75% {
      translate: 4px 0;
    }
  }
</style>
