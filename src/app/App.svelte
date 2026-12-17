<script lang="ts">
  import { newSeed } from '../core/random';
  import { load, save, today } from '../core/save';
  import { play } from '../core/sfx';
  import type { CharId } from '../data/characters';
  import { gameById, type GameId } from '../games';
  import type { Link, Msg } from '../net/link';
  import GameFrame from './GameFrame.svelte';
  import Island from './Island.svelte';
  import Lobby from './Lobby.svelte';
  import Start from './Start.svelte';
  import type { Player, Side } from './types';

  type Screen =
    | { name: 'start' }
    | { name: 'lobby'; me: CharId }
    | { name: 'island' }
    | { name: 'game'; id: GameId; seed: number };

  let players = $state<[Player, Player] | null>(load('players', null));
  let screen = $state<Screen>(players ? { name: 'island' } : { name: 'start' });

  /** 폰 두 대 대전 연결(없으면 한 기기) */
  let link = $state.raw<Link | null>(null);
  let lost = $state(false);
  let offs: (() => void)[] = [];

  /** 오늘 게임별 이긴 횟수 [1P, 2P] */
  let day = today();
  let wins = $state<Record<string, [number, number]>>(load('wins:' + day, {}));

  function chosen(p: [Player, Player]) {
    players = p;
    save('players', p);
    screen = { name: 'island' };
  }

  function linked(l: Link, p: [Player, Player]) {
    link = l;
    players = p;
    lost = false;
    offs = [
      l.on((m: Msg) => {
        if (m.t === 'open' && gameById(m.id as GameId)?.duo) {
          screen = { name: 'game', id: m.id as GameId, seed: m.seed as number };
        } else if (m.t === 'exit') {
          screen = { name: 'island' };
        }
      }),
      l.onState((s) => {
        if (s === 'lost') {
          lost = true;
          play('bad');
        }
      }),
    ];
    screen = { name: 'island' };
  }

  function unlink() {
    offs.forEach((f) => f());
    offs = [];
    link?.close();
    link = null;
    lost = false;
    players = load('players', null);
    screen = { name: 'start' };
  }

  function open(id: GameId) {
    const seed = newSeed();
    link?.send({ t: 'open', id, seed });
    screen = { name: 'game', id, seed };
  }

  function exit() {
    link?.send({ t: 'exit' });
    screen = { name: 'island' };
  }

  function recordWin(id: GameId, side: Side) {
    if (day !== today()) {
      day = today();
      wins = load('wins:' + day, {});
    }
    const w = wins[id] ?? [0, 0];
    w[side]++;
    wins[id] = w;
    save('wins:' + day, wins);
  }
</script>

{#if screen.name === 'lobby'}
  <Lobby me={screen.me} onReady={linked} onCancel={() => (screen = { name: 'start' })} />
{:else if screen.name === 'start' || !players}
  <Start initial={players} onDone={chosen} onDuo={(me) => (screen = { name: 'lobby', me })} />
{:else if screen.name === 'island'}
  <Island
    {players}
    {wins}
    duo={!!link}
    onPlay={open}
    onChangePlayers={() => (link ? unlink() : (screen = { name: 'start' }))}
  />
{:else}
  {#key screen.id + ':' + screen.seed}
    {@const gameId = screen.id}
    <GameFrame
      id={gameId}
      {players}
      {link}
      seed={screen.seed}
      onWin={(side) => recordWin(gameId, side)}
      onExit={exit}
    />
  {/key}
{/if}

{#if lost}
  <div class="lost">
    <div class="panel">
      <h2>상대 폰과 연결이 끊겼어요 📵</h2>
      <p>두 폰을 가까이 두고 다시 연결해 주세요.</p>
      <button class="btn primary" onclick={unlink}>처음 화면으로</button>
    </div>
  </div>
{/if}

<style>
  .lost {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(91 70 54 / 0.35);
    z-index: 50;
  }
  .lost .panel {
    padding: 28px 40px;
    text-align: center;
    display: grid;
    gap: 12px;
  }
  .lost h2,
  .lost p {
    margin: 0;
  }
</style>
