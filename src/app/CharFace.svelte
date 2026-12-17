<script lang="ts">
  import { charById, type CharId, type Mood } from '../data/characters';

  let { id, mood = 'idle', size = 64 }: { id: CharId; mood?: Mood; size?: number | string } = $props();
  const c = $derived(charById(id));
</script>

<span class="face" style:--s={typeof size === 'number' ? `${size}px` : size} style:--c={c.color} title={c.name}>
  {#if c.art}
    <img src="art/chars/{c.id}-{mood}.png" alt={c.name} draggable="false" />
  {:else}
    <span class="emoji">{c.emoji}</span>
    {#if mood === 'happy'}<span class="badge">✨</span>{/if}
    {#if mood === 'sad'}<span class="badge">💧</span>{/if}
    {#if mood === 'think'}<span class="badge">💭</span>{/if}
  {/if}
</span>

<style>
  .face {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border-radius: 50%;
    background: color-mix(in srgb, var(--c) 35%, white);
    border: calc(var(--s) * 0.05) solid var(--c);
    flex: none;
  }
  .emoji {
    font-size: calc(var(--s) * 0.62);
    line-height: 1;
  }
  img {
    width: 118%;
    height: 118%;
    object-fit: contain;
    margin-top: -12%;
  }
  .badge {
    position: absolute;
    right: -8%;
    top: -8%;
    font-size: calc(var(--s) * 0.32);
  }
</style>
