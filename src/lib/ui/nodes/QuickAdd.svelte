<script lang="ts">
  import { CATEGORIES, search, type Loose } from './catalog';
  import { nodeTip } from '../help/canvas-tips';
  import { tip } from '../help/tips.svelte';
  import { app } from '../../state/app.svelte';
  let { x, y, loose, swap, onpick, onclose }: { x: number; y: number; loose: Loose | null; /** Name of the node being swapped for another kind */ swap?: string; onpick: (type: string, port?: string) => void; onclose: () => void } = $props();
  let q = $state('');
  let at = $state(0);
  const hits = $derived(search(q, loose).slice(0, swap ? 120 : 40));
  const tint = (cat: string) => `var(--w-${CATEGORIES.find((c) => c.id === cat)!.tint})`;
  let list = $state<HTMLDivElement>();
  let field = $state<HTMLInputElement>();
  // Focus after the pointer event that opened this has finished, or the canvas takes it back.
  $effect(() => {
    const t = setTimeout(() => field?.focus(), 30);
    app.popup = true;
    return () => {
      clearTimeout(t);
      app.popup = false;
    };
  });
  function key(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') onclose();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      at = Math.max(0, Math.min(hits.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
      list?.children[at]?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter' && hits[at]) onpick(hits[at].def.type, hits[at].port);
  }
  const left = $derived(Math.max(8, Math.min(x, innerWidth - 308)));
  const top = $derived(Math.max(8, Math.min(y, innerHeight - 380)));
</script>

<button class="veil" aria-label="Close" onclick={onclose}></button>
<div class="pop" style:left="{left}px" style:top="{top}px" role="dialog" aria-label="Add a node">
  <input class="field" bind:this={field} placeholder={swap ? `Swap ${swap} for…` : loose ? (loose.needs === 'input' ? 'Send this to…' : 'Get this from…') : 'Add a node…'} bind:value={q} oninput={() => (at = 0)} onkeydown={key} />
  <div class="list scroll" bind:this={list}>
    {#each hits as h, i (h.def.type)}
      <button class={{ at: i === at }} {@attach tip(() => ({ ...nodeTip(h.def), text: undefined }))} onpointermove={() => (at = i)} onclick={() => onpick(h.def.type, h.port)}><i style:background={tint(h.def.cat)}></i><span><b>{h.def.name}</b><small>{h.def.blurb}</small></span></button>
    {:else}<p class="dim">Nothing by that name. Try a simpler word, such as “echo” or “random”.</p>{/each}
  </div>
</div>

<style>
  .veil { position: fixed; inset: 0; z-index: 40; background: none; border: 0; cursor: default; }
  .pop { position: fixed; z-index: 41; width: 300px; padding: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); box-shadow: var(--shadow); }
  .list { max-height: 310px; margin-top: 6px; }
  .list button { display: flex; gap: 9px; width: 100%; padding: 6px 7px; border: 0; border-radius: 7px; background: none; text-align: left; }
  .list button.at { background: var(--sunk); }
  i { flex: none; width: 9px; height: 9px; margin-top: 5px; border-radius: 50%; }
  b { display: block; font-weight: 600; }
  small { display: block; color: var(--dim); font-size: 12px; line-height: 1.35; }
  p { padding: 10px; }
</style>
