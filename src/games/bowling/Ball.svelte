<svelte:options namespace="svg" />

<script lang="ts">
  import { charById, type CharId } from '../../data/characters';

  let { x, y, k, spin, char }: { x: number; y: number; k: number; spin: number; char: CharId } = $props();
  const uid = $props.id();
  const gradient = $derived(`${uid}-ball-${char}`);
  const clip = $derived(`${uid}-clip-${char}`);
  const color = $derived(charById(char).color);
  const dark = $derived(`color-mix(in srgb, ${color} 65%, black)`);
</script>

<g transform="translate({x} {y}) scale({k})">
  <defs>
    <radialGradient id={gradient} cx=".35" cy=".3" r=".75">
      <stop offset="0" stop-color="#fff" stop-opacity=".9" />
      <stop offset=".25" stop-color={color} />
      <stop offset="1" stop-color={dark} />
    </radialGradient>
    <clipPath id={clip}><circle r="26" /></clipPath>
  </defs>
  <ellipse cy="23.92" rx="23.4" ry="5.72" fill="#000" opacity=".18" />
  <circle r="26" fill="url(#{gradient})" stroke={dark} stroke-width="1.3" />
  <g transform="rotate({spin * 180 / Math.PI})" clip-path="url(#{clip})">
    <image href="art/chars/{char}-idle.png" x="-14.3" y="-5.2" width="28.6" height="28.6" opacity=".95" />
    <circle cx="-7.28" cy="-13" r="2.86" fill="#3a2f2a" />
    <circle cx="2.08" cy="-15.6" r="2.86" fill="#3a2f2a" />
    <circle cx="-.52" cy="-6.5" r="3.38" fill="#3a2f2a" />
  </g>
  <ellipse cx="-10.4" cy="-11.7" rx="6.5" ry="3.64" fill="#fff" opacity=".45" transform="rotate(-30 -10.4 -11.7)" />
</g>
