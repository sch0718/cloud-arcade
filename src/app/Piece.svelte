<script lang="ts">
  import { PIECES } from '../data/pieces';

  let { kind, size = 40, ghost = false }: { kind: string; size?: number | string; ghost?: boolean } = $props();
  const len = $derived(typeof size === 'number' ? `${size}px` : size);
  const p = $derived(PIECES[kind]);
</script>

<span class="pc" class:ghost style:--s={len} style:--c={p.color}>
  {#if p.art}
    <img src="art/pieces/{p.id}.png" alt={p.name} draggable="false" />
  {:else}
    <span>{p.emoji}</span>
  {/if}
</span>

<style>
  .pc {
    display: inline-grid;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fff8 0 20%, transparent 40%), var(--c);
    box-shadow:
      inset 0 -4px 0 rgb(0 0 0 / 0.15),
      0 3px 4px rgb(91 70 54 / 0.25);
    font-size: calc(var(--s) * 0.55);
    line-height: 1;
  }
  .pc:has(img) {
    background: none;
    box-shadow: none;
  }
  img {
    width: 112%;
    height: 112%;
    object-fit: contain;
    filter: drop-shadow(0 3px 2px rgb(91 70 54 / 0.3));
  }
  .ghost {
    opacity: 0.35;
  }
</style>
