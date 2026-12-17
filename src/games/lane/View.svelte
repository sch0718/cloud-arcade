<script lang="ts">
  import CharFace from '../../app/CharFace.svelte';
  import type { GameProps, Side } from '../../app/types';
  import { newSeed } from '../../core/random';
  import { play } from '../../core/sfx';
  import { charById } from '../../data/characters';
  import { think } from './ai';
  import {
    BASE_HP,
    BASE_X,
    create,
    special,
    SPECIAL_FULL,
    step,
    summon,
    UNITS,
    WORLD,
    type Sim,
  } from './sim';

  let { players, onHud, onEnd, paused }: GameProps = $props();

  const STAGES = [
    { id: 'paris', name: '파리', sky: ['#cfe8ff', '#ffe9f3'], ground: '#b7d98b', marks: ['eiffel', 'louvre', 'montmartre'] },
    { id: 'sevilla', name: '세비야', sky: ['#ffe3b3', '#ffd0c2'], ground: '#e8c98f', marks: ['cathedral', 'plaza-espana', 'setas'] },
    { id: 'barcelona', name: '바르셀로나', sky: ['#bfefff', '#d8f5e6'], ground: '#a9dcb5', marks: ['sagrada', 'batllo', 'guell'] },
  ];
  // 한글 입력 상태에서도 되도록 e.code로 본다
  const KEYS: [string[], string[]] = [
    ['q', 'w', 'e', 'a', 's', 'd'],
    ['u', 'i', 'o', 'j', 'k', 'l'],
  ];
  const CODES = KEYS.map((ks) => ks.map((k) => 'Key' + k.toUpperCase()));
  const SPECIAL_CODE = [['KeyF'], ['Enter', 'NumpadEnter']];
  const SPECIAL_LABEL = ['F', '⏎'];

  let stage = $state<(typeof STAGES)[number] | null>(null);
  let sim = $state.raw<Sim | null>(null);
  let tick = $state(0); // 화면 갱신용
  /** 조작판에 보이는 값(프레임마다가 아니라 0.1초마다 갱신) */
  let ui = $state({ money: [0, 0], special: [0, 0], cool: [UNITS.map(() => 0), UNITS.map(() => 0)] });
  function syncUi(s: Sim) {
    ui = { money: [...s.money], special: [...s.special], cool: [s.cool[0].slice(), s.cool[1].slice()] };
    tick++;
  }
  let canvas = $state<HTMLCanvasElement | null>(null);
  let countdown = $state(0);

  const imgs = new Map<string, HTMLImageElement>();
  function img(src: string) {
    let i = imgs.get(src);
    if (!i) {
      i = new Image();
      i.src = src;
      imgs.set(src, i);
    }
    return i;
  }

  function start(st: (typeof STAGES)[number]) {
    stage = st;
    sim = create(newSeed());
    syncUi(sim);
    countdown = 3;
    play('pop');
  }

  // 시작 카운트다운(쉬는 중엔 멈춤)
  $effect(() => {
    if (countdown <= 0 || paused) return;
    const t = setTimeout(() => {
      countdown--;
      play(countdown ? 'click' : 'win');
    }, 700);
    return () => clearTimeout(t);
  });

  $effect(() => {
    if (!sim) {
      onHud({ turn: null, scores: ['', ''], text: '무대를 골라요' });
      return;
    }
    void tick;
    onHud({
      turn: null,
      scores: [`🏰 ${Math.max(0, Math.ceil(sim.base[0]))}`, `🏰 ${Math.max(0, Math.ceil(sim.base[1]))}`],
      text: `${stage?.name} 무대 · ${Math.floor(sim.t / 60)}:${String(Math.floor(sim.t % 60)).padStart(2, '0')}`,
    });
  });

  function act(side: Side, type: number) {
    if (!sim || paused || countdown > 0) return;
    if (summon(sim, side, type)) {
      play('pop');
      syncUi(sim);
    }
  }
  function sp(side: Side) {
    if (!sim || paused || countdown > 0) return;
    if (special(sim, side)) {
      play('win');
      syncUi(sim);
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.repeat || !sim) return;
    for (const side of [0, 1] as Side[]) {
      if (players[side].cpu) continue;
      const i = CODES[side].indexOf(e.code);
      if (i >= 0) act(side, i);
      if (SPECIAL_CODE[side].includes(e.code)) sp(side);
    }
  }

  // 진행
  $effect(() => {
    if (!sim || paused || countdown > 0 || sim.winner !== null) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let thinkT = 0;
    let frames = 0;
    const s = sim;
    const loop = (now: number) => {
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      const before = s.fx.length;
      while (acc >= 1 / 60) {
        step(s, 1 / 60);
        acc -= 1 / 60;
        thinkT += 1 / 60;
        if (thinkT >= 0.5) {
          thinkT = 0;
          for (const side of [0, 1] as Side[]) if (players[side].cpu) think(s, side);
        }
      }
      if (s.fx.length > before && s.fx.at(-1)!.kind === 'hit') play('hit');
      draw(s);
      if (++frames % 6 === 0) syncUi(s);
      if (s.winner !== null) {
        syncUi(s);
        const w = s.winner;
        setTimeout(() => onEnd(w, `${Math.floor(s.t / 60)}분 ${Math.floor(s.t % 60)}초 만에 성이 무너졌어요`), 1200);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  // 크기 맞추기와 첫 그림
  $effect(() => {
    if (!canvas || !sim) return;
    const c = canvas;
    const ro = new ResizeObserver(() => {
      const r = c.getBoundingClientRect();
      c.width = Math.round(r.width * devicePixelRatio);
      c.height = Math.round(r.height * devicePixelRatio);
      if (sim) draw(sim);
    });
    ro.observe(c);
    return () => ro.disconnect();
  });

  const SIDE_COLOR = ['#ff8fb1', '#6cb8ff'];

  function draw(s: Sim) {
    const c = canvas;
    if (!c || !stage) return;
    const g = c.getContext('2d')!;
    const W = c.width;
    const H = c.height;
    const k = W / WORLD;
    const groundY = H * 0.78;

    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, stage.sky[0]);
    sky.addColorStop(1, stage.sky[1]);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // 뒤 배경 명소
    g.globalAlpha = 0.55;
    stage.marks.forEach((m, i) => {
      const im = img(`art/places/${m}.png`);
      const sz = H * 0.5;
      if (im.complete) g.drawImage(im, W * (0.2 + i * 0.3) - sz / 2, groundY - sz * 0.95, sz, sz);
    });
    g.globalAlpha = 1;

    g.fillStyle = stage.ground;
    g.fillRect(0, groundY, W, H - groundY);
    g.fillStyle = 'rgb(255 255 255 / 0.25)';
    for (let x = 0; x < W; x += 60 * k) g.fillRect(x, groundY + 6 * k, 30 * k, 4 * k);

    // 성
    for (const side of [0, 1] as Side[]) {
      const x = BASE_X[side] * k;
      const bw = 90 * k;
      const bh = 150 * k;
      const shake = s.fx.some((f) => f.kind === 'hit' && f.x === BASE_X[side] && s.t - f.at < 0.1) ? 3 * k : 0;
      g.save();
      g.translate(x + (Math.random() - 0.5) * shake, groundY);
      g.fillStyle = '#fffaf2';
      g.strokeStyle = '#8a6a52';
      g.lineWidth = 3 * k;
      roundRect(g, -bw / 2, -bh, bw, bh, 10 * k);
      for (let i = 0; i < 3; i++) roundRect(g, -bw / 2 + i * (bw / 3) + 4 * k, -bh - 18 * k, bw / 3 - 8 * k, 22 * k, 5 * k);
      g.fillStyle = SIDE_COLOR[side];
      roundRect(g, -16 * k, -50 * k, 32 * k, 50 * k, 14 * k);
      g.beginPath();
      g.moveTo(0, -bh - 18 * k);
      g.lineTo(0, -bh - 70 * k);
      g.stroke();
      g.beginPath();
      g.moveTo(0, -bh - 70 * k);
      g.lineTo(side === 0 ? 34 * k : -34 * k, -bh - 58 * k);
      g.lineTo(0, -bh - 46 * k);
      g.fill();
      // 대장 얼굴
      const mood = s.winner === null ? (s.base[side] < BASE_HP * 0.3 ? 'sad' : 'idle') : s.winner === side ? 'happy' : 'sad';
      const face = img(`art/chars/${players[side].char}-${mood}.png`);
      const fs = 80 * k;
      if (face.complete) g.drawImage(face, -fs / 2, -bh - 18 * k - fs * 0.92, fs, fs);
      // 체력
      const hp = Math.max(0, s.base[side] / BASE_HP);
      g.fillStyle = '#0002';
      roundRect(g, -bw / 2, 14 * k, bw, 12 * k, 6 * k);
      g.fillStyle = hp > 0.3 ? '#6fcf97' : '#ff7a7a';
      roundRect(g, -bw / 2, 14 * k, bw * hp, 12 * k, 6 * k);
      g.restore();
    }

    // 유닛(뒤 줄부터)
    const sorted = [...s.units].sort((a, b) => a.lane - b.lane);
    for (const u of sorted) {
      const T = UNITS[u.type];
      const big = u.type === 5 ? 1.7 : u.type === 1 ? 1.2 : 1;
      const sz = 64 * k * big;
      const y = groundY - 4 * k + u.lane * 9 * k;
      const attacking = s.t - u.hitAt < 0.18;
      const bob = Math.abs(Math.sin(s.t * 9 + u.id)) * 5 * k;
      const lunge = attacking ? (u.side === 0 ? 8 : -8) * k : 0;
      const x = u.x * k + lunge;
      g.fillStyle = 'rgb(0 0 0 / 0.12)';
      g.beginPath();
      g.ellipse(x, y, sz * 0.32, sz * 0.08, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = SIDE_COLOR[u.side];
      g.beginPath();
      g.ellipse(x, y, sz * 0.26, sz * 0.06, 0, 0, Math.PI * 2);
      g.fill();
      const im = img(`art/chars/${T.char}-${attacking ? 'happy' : 'idle'}.png`);
      if (im.complete) {
        g.save();
        g.translate(x, y - bob);
        if (u.side === 1) g.scale(-1, 1);
        g.drawImage(im, -sz / 2, -sz, sz, sz);
        g.restore();
      }
      // 편 표시(머리 위 하트 깃발)
      g.font = `${14 * k}px sans-serif`;
      g.textAlign = 'center';
      g.fillText(u.side === 0 ? '💗' : '💙', x, y - sz - bob - 2 * k);
      if (u.hp < T.hp) {
        g.fillStyle = '#0002';
        g.fillRect(x - 20 * k, y - sz - 8 * k, 40 * k, 5 * k);
        g.fillStyle = SIDE_COLOR[u.side];
        g.fillRect(x - 20 * k, y - sz - 8 * k, 40 * k * Math.max(0, u.hp / T.hp), 5 * k);
      }
    }

    // 효과
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const f of s.fx) {
      const a = s.t - f.at;
      if (f.kind === 'hit' && a < 0.3) {
        g.font = `${22 * k}px sans-serif`;
        g.globalAlpha = 1 - a / 0.3;
        g.fillText('💥', f.x * k, groundY - 40 * k - a * 60 * k);
      } else if (f.kind === 'heal' && a < 0.6) {
        g.font = `${20 * k}px sans-serif`;
        g.globalAlpha = 1 - a / 0.6;
        g.fillText('💗', f.x * k, groundY - 70 * k - a * 50 * k);
      } else if (f.kind === 'boom' && a < 0.4) {
        g.globalAlpha = 1 - a / 0.4;
        g.fillStyle = '#ffb84d';
        g.beginPath();
        g.arc(f.x * k, groundY - 30 * k, (20 + a * 120) * k, 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 'shot' && a < 0.35 && f.to !== undefined) {
        const p = a / 0.35;
        const sx = f.x + (f.to - f.x) * p;
        g.globalAlpha = 1;
        g.fillStyle = '#fff';
        g.strokeStyle = '#9cc7e8';
        g.lineWidth = 2 * k;
        g.beginPath();
        g.arc(sx * k, groundY - 50 * k - Math.sin(p * Math.PI) * 50 * k, 7 * k, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      } else if (f.kind === 'special' && a < 0.9) {
        g.globalAlpha = 1 - a / 0.9;
        g.font = `${60 * k}px sans-serif`;
        const dx = (f.side === 0 ? 1 : -1) * a * 420;
        g.fillText('🌈', (f.x + dx) * k, groundY - 60 * k);
      }
      g.globalAlpha = 1;
    }
  }

  function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    if (w <= 0) return;
    g.beginPath();
    g.roundRect(x, y, w, h, Math.min(r, w / 2));
    g.fill();
    g.stroke();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="wrap">
  {#if !stage || !sim}
    <div class="pick panel">
      <h2>동물 군단 줄 싸움 🏰</h2>
      <p>
        돈이 모이면 친구들을 불러 상대 성을 무너뜨려요.<br />
        1P <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 필살기 <kbd>F</kbd> ·
        2P <kbd>U</kbd><kbd>I</kbd><kbd>O</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd> 필살기 <kbd>Enter</kbd>
      </p>
      <div class="st">
        {#each STAGES as st}
          <button class="stage" onclick={() => start(st)} style:--a={st.sky[0]} style:--b={st.sky[1]}>
            <img src="art/places/{st.marks[0]}.png" alt="" />
            <b>{st.name}</b>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="field">
      <canvas bind:this={canvas}></canvas>
      {#if countdown > 0}<div class="count">{countdown}</div>{/if}
    </div>
    <div class="ctrl">
      {#each [0, 1] as const as side}
        <div class="side" class:right={side === 1}>
          <div class="info">
            <CharFace id={players[side].char} size={40} />
            <span class="money">💰 {Math.floor(ui.money[side])}</span>
            <button
              class="sp"
              class:ready={ui.special[side] >= SPECIAL_FULL}
              disabled={players[side].cpu}
              onclick={() => sp(side)}
              style:--p={ui.special[side] / SPECIAL_FULL}
            >
              🌈 필살기 {#if !players[side].cpu}<kbd>{SPECIAL_LABEL[side]}</kbd>{/if}
            </button>
          </div>
          <div class="units">
            {#each UNITS as u, i}
              <button
                class="u"
                class:ok={ui.money[side] >= u.cost && ui.cool[side][i] <= 0}
                disabled={players[side].cpu}
                onclick={() => act(side, i)}
                title="{u.name} · {u.role}"
              >
                <img src="art/chars/{u.char}-idle.png" alt={u.name} />
                <span class="cost">{u.cost}</span>
                {#if !players[side].cpu}<kbd>{KEYS[side][i].toUpperCase()}</kbd>{/if}
                {#if ui.cool[side][i] > 0}
                  <span class="cd" style:--p={ui.cool[side][i] / u.cool}></span>
                {/if}
              </button>
            {/each}
          </div>
          {#if players[side].cpu}<span class="cpu">{charById(players[side].char).name} CPU가 부르는 중…</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .wrap {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 10px 14px 12px;
    gap: 10px;
  }
  .pick {
    margin: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 28px 40px;
    text-align: center;
  }
  .pick h2 {
    margin: 0;
    font-size: 32px;
  }
  .pick p {
    margin: 0;
    color: var(--ink-soft);
    line-height: 1.9;
  }
  .st {
    display: flex;
    gap: 14px;
  }
  .stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 18px;
    border-radius: 18px;
    background: linear-gradient(var(--a), var(--b));
    box-shadow: 0 4px 0 var(--line);
  }
  .stage img {
    width: 110px;
    height: 110px;
  }
  .stage b {
    font-size: 22px;
  }
  kbd {
    display: inline-block;
    min-width: 1.5em;
    background: #fff;
    border-radius: 6px;
    padding: 0 5px;
    margin: 0 1px;
    font-family: inherit;
    font-size: 0.85em;
    box-shadow: 0 2px 0 var(--line);
  }
  .field {
    position: relative;
    flex: 1;
    min-height: 0;
    border-radius: 20px;
    overflow: hidden;
    box-shadow: var(--shadow);
  }
  canvas {
    width: 100%;
    height: 100%;
    display: block;
  }
  .count {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: 120px;
    color: #fff;
    text-shadow: 0 6px 0 #f59ac0;
  }
  .ctrl {
    display: flex;
    gap: 14px;
  }
  .side {
    flex: 1;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: rgb(255 255 255 / 0.65);
    border-radius: 18px;
    padding: 8px 10px;
    border: 3px solid var(--p1);
  }
  .side.right {
    border-color: var(--p2);
  }
  .info {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .money {
    font-size: 20px;
    flex: 1;
  }
  .sp {
    position: relative;
    padding: 4px 12px;
    border-radius: 999px;
    background: linear-gradient(90deg, #ffd6e7 calc(var(--p) * 100%), #eee calc(var(--p) * 100%));
  }
  .sp.ready {
    background: linear-gradient(90deg, #ff9fc2, #ffd27a, #8fe3cf);
    animation: glow 0.8s ease-in-out infinite alternate;
  }
  .units {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
  }
  .u {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    max-height: 76px;
    background: var(--card);
    border-radius: 14px;
    box-shadow: 0 3px 0 var(--line);
    opacity: 0.5;
    overflow: hidden;
  }
  .u.ok {
    opacity: 1;
  }
  .u img {
    width: 80%;
    height: 80%;
    object-fit: contain;
  }
  .u .cost {
    position: absolute;
    left: 4px;
    bottom: 2px;
    font-size: 12px;
    color: #d9822b;
  }
  .u kbd {
    position: absolute;
    right: 3px;
    top: 3px;
    font-size: 11px;
  }
  .cd {
    position: absolute;
    inset: 0;
    background: rgb(91 70 54 / 0.35);
    transform-origin: bottom;
    transform: scaleY(var(--p));
  }
  .cpu {
    position: absolute;
    inset: auto 0 6px 0;
    text-align: center;
    font-size: 13px;
    color: var(--ink-soft);
  }
  /* 폰 */
  @media (max-height: 560px), (max-width: 700px) {
    .wrap {
      padding: 4px 6px 6px;
      gap: 6px;
    }
    .ctrl {
      gap: 6px;
    }
    .side {
      padding: 4px 6px;
      gap: 4px;
      border-width: 2px;
    }
    .money {
      font-size: 15px;
    }
    .u {
      max-height: 54px;
      border-radius: 10px;
    }
    .count {
      font-size: 72px;
    }
    .pick {
      padding: 14px 18px;
    }
    .pick h2 {
      font-size: 22px;
    }
    .stage img {
      width: 64px;
      height: 64px;
    }
  }
  @container stage (aspect-ratio < 1) {
    .ctrl {
      flex-direction: column;
    }
  }
  @keyframes glow {
    to {
      transform: scale(1.06);
    }
  }
</style>
