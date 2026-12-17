<script lang="ts"></script>

<!-- 배경에 천천히 흐르는 구름 -->
<div class="clouds" aria-hidden="true">
  {#each [12, 30, 55, 72, 88] as top, i}
    <span class="cloud" style:top="{top}%" style:--d="{38 + i * 9}s" style:--delay="{-i * 11}s" style:--s={0.6 + (i % 3) * 0.25}></span>
  {/each}
</div>

<style>
  .clouds {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: -1;
  }
  .cloud {
    position: absolute;
    left: -220px;
    width: 180px;
    height: 56px;
    background: #fff;
    border-radius: 999px;
    opacity: 0.8;
    transform: scale(var(--s));
    animation: drift var(--d) linear infinite;
    animation-delay: var(--delay);
  }
  .cloud::before,
  .cloud::after {
    content: '';
    position: absolute;
    background: #fff;
    border-radius: 50%;
  }
  .cloud::before {
    width: 80px;
    height: 80px;
    left: 30px;
    top: -40px;
  }
  .cloud::after {
    width: 60px;
    height: 60px;
    left: 90px;
    top: -26px;
  }
  @keyframes drift {
    to {
      left: 110%;
    }
  }
</style>
