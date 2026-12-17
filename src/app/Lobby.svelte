<script lang="ts">
  import { onDestroy } from 'svelte';
  import { play } from '../core/sfx';
  import { charById, type CharId } from '../data/characters';
  import { openLink, type Link, type Msg } from '../net/link';
  import CharFace from './CharFace.svelte';
  import Clouds from './Clouds.svelte';
  import type { Player } from './types';

  let {
    me,
    onReady,
    onCancel,
  }: { me: CharId; onReady: (link: Link, players: [Player, Player]) => void; onCancel: () => void } = $props();

  let link: Link | null = null;
  let status = $state<'choose' | 'searching' | 'error'>('choose');
  let error = $state('');
  let done = false;
  const offs: (() => void)[] = [];

  async function go(host: boolean) {
    play('pop');
    status = 'searching';
    try {
      const l = await openLink(host, charById(me).name);
      link = l;
      offs.push(
        l.on((m: Msg) => {
          if (m.t !== 'hello' || done) return;
          done = true;
          const mine: Player = { char: me, cpu: false };
          const theirs: Player = { char: m.char as CharId, cpu: false, remote: true };
          play('win');
          onReady(l, l.host ? [mine, theirs] : [theirs, mine]);
        }),
        l.onState((s) => {
          if (s === 'connected') l.send({ t: 'hello', char: me });
        }),
      );
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      error = /권한|permission/i.test(msg)
        ? '블루투스·근처 기기 권한을 허용한 뒤 다시 눌러 주세요.'
        : /켜 주세요/.test(msg)
          ? `${msg}. 화면 위에서 아래로 쓸어내려 켤 수 있어요(공유기 연결은 필요 없어요).`
          : `연결을 시작하지 못했어요. 블루투스·Wi-Fi·위치가 켜져 있는지 보고 앱을 다시 열어 주세요. (${msg})`;
      status = 'error';
    }
  }

  function cancel() {
    link?.close();
    onCancel();
  }

  onDestroy(() => offs.forEach((f) => f()));
</script>

<main>
  <Clouds />
  <div class="box panel">
    <CharFace id={me} size="clamp(56px, 18vmin, 110px)" mood={status === 'searching' ? 'think' : 'happy'} />
    <h2>폰 두 대로 하기</h2>
    {#if status === 'choose' || status === 'error'}
      <p>한 사람은 방을 만들고, 다른 사람은 참가해요. 두 폰 다 블루투스를 켜 주세요.</p>
      {#if error}<p class="err">{error}</p>{/if}
      <div class="row">
        <button class="btn primary" onclick={() => go(true)}>방 만들기</button>
        <button class="btn primary" onclick={() => go(false)}>참가하기</button>
      </div>
    {:else}
      <p class="wait">상대 폰을 찾는 중이에요<span class="dots">…</span></p>
    {/if}
    <button class="btn" onclick={cancel}>돌아가기</button>
  </div>
</main>

<style>
  main {
    height: 100%;
    display: grid;
    place-items: center;
    position: relative;
  }
  .box {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: clamp(14px, 4vmin, 32px) clamp(16px, 5vmin, 48px);
    margin: 8px;
    max-width: 560px;
    text-align: center;
  }
  h2 {
    margin: 0;
    font-size: 30px;
  }
  p {
    margin: 0;
    font-size: 17px;
  }
  .err {
    color: #d9534f;
  }
  .row {
    display: flex;
    gap: 12px;
  }
  .dots {
    display: inline-block;
    animation: blink 1.2s infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0.2;
    }
  }
</style>
