<script lang="ts">
  let { id }: { id: string } = $props();
</script>

<svelte:options namespace="svg" />

<g>
  {#if id === 'yarn'}
    <circle cx="32" cy="32" r="20" fill="#ff9eb5" />
    <path d="M15 26c10 4 24 4 34-2M13 35c12 5 26 5 37-1M20 46c8-14 10-26 6-33M33 52c6-12 8-26 3-39" stroke="#e0567a" stroke-width="2.4" fill="none" stroke-linecap="round" />
    <path d="M50 40c6 2 8 8 4 12" stroke="#e0567a" stroke-width="2.4" fill="none" stroke-linecap="round" />
    <circle cx="25" cy="24" r="4" fill="#fff" opacity=".55" />
  {:else if id === 'churu'}
    <g transform="rotate(-24 32 50)">
      <rect x="27" y="14" width="10" height="32" rx="4" fill="#ffd36e" stroke="#c9763b" stroke-width="1.6" />
      <rect x="27" y="14" width="10" height="7" rx="3" fill="#fff" opacity=".7" />
    </g>
    <g transform="rotate(0 32 50)">
      <rect x="27" y="10" width="10" height="32" rx="4" fill="#ff9e7a" stroke="#c9763b" stroke-width="1.6" />
      <rect x="27" y="10" width="10" height="7" rx="3" fill="#fff" opacity=".7" />
    </g>
    <g transform="rotate(24 32 50)">
      <rect x="27" y="14" width="10" height="32" rx="4" fill="#9fd8ff" stroke="#c9763b" stroke-width="1.6" />
      <rect x="27" y="14" width="10" height="7" rx="3" fill="#fff" opacity=".7" />
    </g>
  {:else if id === 'carrot'}
    <g transform="rotate(-35 32 32)">
      <path d="M32 58 L22 20 Q32 12 42 20 Z" fill="#ff8a3d" stroke="#d9601b" stroke-width="2" />
      <path d="M26 30h8M28 40h7M30 49h4" stroke="#d9601b" stroke-width="2" stroke-linecap="round" />
      <path d="M32 18 Q26 6 20 8 Q28 10 30 18 M32 18 Q32 4 38 2 Q36 10 34 18 M33 18 Q42 8 46 12 Q38 14 34 19" fill="#58c26e" stroke="#3a9a50" stroke-width="1.4" />
    </g>
  {:else if id === 'hop'}
    <path d="M6 54 Q18 20 30 46 Q40 28 50 40" stroke="#ff8a3d" stroke-width="2" stroke-dasharray="3 4" fill="none" />
    <g transform="translate(26 -6) scale(.6) rotate(-35 32 32)">
      <path d="M32 58 L22 20 Q32 12 42 20 Z" fill="#ff8a3d" stroke="#d9601b" stroke-width="3" />
      <path d="M32 18 Q26 6 20 8 Q28 10 30 18 M32 18 Q32 4 38 2 Q36 10 34 18" fill="#58c26e" stroke="#3a9a50" stroke-width="2" />
    </g>
    <path d="M24 52l-4 6M30 50l0 7M36 52l4 6" stroke="#f3b24a" stroke-width="2.4" stroke-linecap="round" />
  {:else if id === 'seed'}
    <g transform="rotate(30 32 32)">
      <path d="M32 8 C46 18 46 46 32 58 C18 46 18 18 32 8 Z" fill="#3b3330" />
      <path d="M32 10 V56 M25 16 Q22 34 26 52 M39 16 Q42 34 38 52" stroke="#f1ece4" stroke-width="2.6" fill="none" />
    </g>
    <path d="M50 14l6-4M52 22l7 0" stroke="#bfa89a" stroke-width="2" stroke-linecap="round" />
  {:else if id === 'cheek'}
    <path d="M14 40 C14 24 22 20 32 20 C42 20 50 24 50 40 C50 52 42 58 32 58 C22 58 14 52 14 40 Z" fill="#f6d7a8" stroke="#c99a5b" stroke-width="2.4" />
    <path d="M24 20 Q32 26 40 20 L37 13 Q32 16 27 13 Z" fill="#e8b97a" stroke="#c99a5b" stroke-width="2" />
    <path d="M36 12 Q42 4 48 8" stroke="#6b4f3a" stroke-width="2" fill="none" />
    <path d="M48 8l3-4M48 8l5 1M48 8l1 5" stroke="#ff5a3d" stroke-width="2.2" stroke-linecap="round" />
    <circle cx="24" cy="36" r="5" fill="#fff" opacity=".5" />
    <circle cx="26" cy="46" r="2" fill="#c99a5b" />
    <circle cx="37" cy="48" r="2" fill="#c99a5b" />
    <circle cx="40" cy="38" r="2" fill="#c99a5b" />
  {:else if id === 'snow'}
    <circle cx="32" cy="34" r="20" fill="#f7fbff" stroke="#a9c8ea" stroke-width="2.4" />
    <path d="M18 40 Q30 50 46 40" stroke="#cfe2f7" stroke-width="5" fill="none" stroke-linecap="round" />
    <circle cx="25" cy="26" r="5" fill="#fff" />
    <path d="M50 10v8M46 14h8M12 12v6M9 15h6" stroke="#8fb8e6" stroke-width="2" stroke-linecap="round" />
  {:else if id === 'ice'}
    <path d="M14 26 L32 16 L52 24 L50 46 L32 54 L14 46 Z" fill="#bfe8ff" stroke="#5aa9d6" stroke-width="2.4" stroke-linejoin="round" />
    <path d="M14 26 L32 34 L52 24 M32 34 V54" stroke="#5aa9d6" stroke-width="1.6" fill="none" />
    <path d="M20 30 L28 34 L26 42" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" />
    <path d="M2 40h8M0 48h10M4 56h8" stroke="#8fd0f0" stroke-width="2.4" stroke-linecap="round" />
  {:else if id === 'acorn'}
    <path d="M18 30 C18 46 24 56 32 58 C40 56 46 46 46 30 Z" fill="#c8874a" stroke="#8d5a2b" stroke-width="2.2" />
    <path d="M14 30 C14 20 22 15 32 15 C42 15 50 20 50 30 Z" fill="#7b5a3a" stroke="#5c3f24" stroke-width="2.2" />
    <path d="M20 22l4 5M28 18l3 6M36 18l-2 6M44 22l-4 5" stroke="#a07a52" stroke-width="1.8" stroke-linecap="round" />
    <path d="M32 15 Q32 8 37 6" stroke="#5c3f24" stroke-width="2.6" fill="none" stroke-linecap="round" />
    <circle cx="25" cy="40" r="3.4" fill="#fff" opacity=".45" />
  {:else if id === 'foxfire'}
    <path d="M2 34h16M4 42h12" stroke="#ffd27a" stroke-width="2.4" stroke-linecap="round" />
    <path d="M24 50 C14 42 18 30 26 24 C26 30 30 32 32 30 C30 22 36 14 44 10 C42 18 50 24 50 36 C50 46 42 54 34 54 C30 54 26 52 24 50 Z" fill="#ff8c42" stroke="#e05a1a" stroke-width="2" />
    <path d="M30 48 C26 42 30 36 34 34 C34 38 38 38 40 36 C42 42 40 48 36 50 C34 51 32 50 30 48 Z" fill="#7fd3ff" />
  {:else if id === 'honey'}
    <path d="M16 28 C12 40 14 54 32 56 C50 54 52 40 48 28 Z" fill="#f4b23c" stroke="#b97a17" stroke-width="2.4" />
    <rect x="18" y="20" width="28" height="9" rx="4" fill="#d99a2b" stroke="#b97a17" stroke-width="2" />
    <path d="M18 30 C22 36 26 32 28 38 C30 32 36 36 38 32 C40 36 44 34 46 30" fill="#ffd56a" />
    <text x="32" y="48" text-anchor="middle" font-size="11" font-weight="800" fill="#8a5410">꿀</text>
    <circle cx="22" cy="38" r="3" fill="#fff" opacity=".5" />
  {:else if id === 'bees'}
    <g transform="translate(16 20)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
    <g transform="translate(44 16)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
    <g transform="translate(30 34)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
    <g transform="translate(12 48)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
    <g transform="translate(48 46)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
  {:else if id === 'churu-1'}
    <g transform="rotate(0 32 50)">
      <rect x="27" y="10" width="10" height="32" rx="4" fill="#ff9e7a" stroke="#c9763b" stroke-width="1.6" />
      <rect x="27" y="10" width="10" height="7" rx="3" fill="#fff" opacity=".7" />
    </g>
  {:else if id === 'bee'}
    <g transform="translate(32 32)">
      <ellipse cx="-3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse cx="3" cy="-6" rx="4.5" ry="3.4" fill="#fff" opacity=".85" stroke="#9cc3e0" />
      <ellipse rx="7" ry="5.4" fill="#ffd23f" stroke="#5a4310" stroke-width="1.4" />
      <path d="M-2 -5v10M2.6 -5v10" stroke="#5a4310" stroke-width="2" />
      <circle cx="5" cy="-1" r="1" fill="#5a4310" />
    </g>
  {/if}
</g>
