<svelte:options namespace="svg" />

<script lang="ts">
  let { x, y, k, tilt }: { x: number; y: number; k: number; tilt: -1 | 0 | 1 } = $props();
</script>

<g transform="translate({x} {y}) rotate({tilt * 80}) scale({k})">
  {#if tilt === 0}
    <ellipse rx="14" ry="3.4" fill="#000" opacity=".18" />
  {/if}
  <path
    d="M0 -60 C7 -60 10 -55 10 -49 C10 -43 7 -40 5 -37 C2 -31 7 -28 10 -24 C14 -19 16 -13 14 -7 C12 -1 7 0 0 0 C-7 0 -12 -1 -14 -7 C-16 -13 -14 -19 -10 -24 C-7 -28 -2 -31 -5 -37 C-7 -40 -10 -43 -10 -49 C-10 -55 -7 -60 0 -60 Z"
    fill="url(#pinw)" stroke="#c9c2b8" stroke-width="1.2"
  />
  <ellipse cx="-6.8" cy="-44" rx="2.5" ry="1.6" fill="#ffb3c7" opacity=".8" />
  <ellipse cx="6.8" cy="-44" rx="2.5" ry="1.6" fill="#ffb3c7" opacity=".8" />
  {#if tilt === 0}
    <circle cx="-4" cy="-49" r="2.2" fill="#2f252b" />
    <circle cx="4" cy="-49" r="2.2" fill="#2f252b" />
  {:else}
    <path d="M-6 -51 l4 4 m0 -4 l-4 4 M2 -51 l4 4 m0 -4 l-4 4" fill="none" stroke="#2f252b" stroke-width="1.4" stroke-linecap="round" />
  {/if}
  <path d="M0 -34 L-7 -38 L-7 -30 Z M0 -34 L7 -38 L7 -30 Z" fill="#e8434f" />
  <circle cy="-34" r="2.5" fill="#e8434f" stroke="#be303c" stroke-width=".7" />
</g>
