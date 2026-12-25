<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from '../Icon.svelte';
  let { title, width = 720, onclose, children, head }: { title: string; width?: number; onclose: () => void; children: Snippet; head?: Snippet } = $props();
  let box = $state<HTMLDialogElement>();
  $effect(() => box?.showModal());
</script>

<dialog bind:this={box} style:width="min({width}px, calc(100vw - 24px))" aria-label={title} onclose={onclose} onclick={(e) => e.target === box && box?.close()}>
  <div class="in">
    <header><h2>{title}</h2>{@render head?.()}<button class="btn quiet icon" onclick={() => box?.close()} aria-label="Close"><Icon name="close" /></button></header>
    <div class="body scroll">{@render children()}</div>
  </div>
</dialog>

<style>
  dialog { padding: 0; border: 1px solid var(--line); border-radius: 16px; background: var(--panel); color: var(--ink); box-shadow: 0 24px 70px rgb(0 0 0 / 0.35); max-height: calc(100dvh - 32px); overflow: hidden; }
  dialog::backdrop { background: rgb(10 20 15 / 0.5); }
  .in { display: flex; flex-direction: column; max-height: calc(100dvh - 34px); }
  header { display: flex; align-items: center; gap: 12px; padding: 14px 12px 10px 22px; }
  h2 { flex: 1; font-size: 22px; }
  .body { padding: 4px 22px 22px; min-height: 0; }
</style>
