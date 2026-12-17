<script lang="ts">
  import type { GameProps } from '../../app/types';
  import Versus from './Versus.svelte';
  let props: GameProps = $props();
</script>

<Versus {...props} kind="triple" />
