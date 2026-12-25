<script lang="ts">
  import { app } from '../../state/app.svelte';
  import { getDef } from '../../core/graph';
  import { nodeTip } from '../help/canvas-tips';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { CATEGORIES, search } from './catalog';
  let { onadd, ongrab, onclose }: { onadd: (type: string) => void; /** The browser hides what is being dragged until it is dropped, so say it up front */ ongrab: (type: string) => void; onclose: () => void } = $props();
  let q = $state('');
  let open = $state<string[]>(['numbers']);
  const hits = $derived(q.trim() ? search(q) : null);
  const groups = $derived(CATEGORIES.map((c) => ({ ...c, defs: search('').filter((h) => h.def.cat === c.id).map((h) => h.def) })));
  const flip = (id: string) => (open = open.includes(id) ? open.filter((x) => x !== id) : [...open, id]);
</script>

{#snippet item(type: string, name: string, blurb: string, tint: string)}
  <button class="item" draggable="true" {@attach tip(() => ({ ...nodeTip(getDef(type)!), text: undefined, facts: [['Use it', 'Click, or drag it onto a wire or the canvas']] }))} ondragstart={(e) => { ongrab(type); e.dataTransfer!.setData('application/x-cam-node', type); e.dataTransfer!.effectAllowed = 'copy'; }} onclick={() => onadd(type)}>
    <i style:background="var(--w-{tint})"></i><span><b>{name}</b><small>{blurb}</small></span>
  </button>
{/snippet}

<aside aria-label="Nodes you can add">
  <div class="top">
    <label class="find"><Icon name="search" size={16} /><input placeholder="Search nodes" bind:value={q} onkeydown={(e) => e.stopPropagation()} /></label>
    <button class="btn quiet icon" onclick={onclose} aria-label="Hide the node list"><Icon name="close" size={16} /></button>
  </div>
  <div class="body scroll">
    {#if hits}
      {#each hits as h (h.def.type)}{@render item(h.def.type, h.def.name, h.def.blurb, CATEGORIES.find((c) => c.id === h.def.cat)!.tint)}
      {:else}<p class="dim">Nothing by that name. Try a simpler word, such as “echo” or “random”.</p>{/each}
    {:else}
      {#each groups as g (g.id)}
        <section>
          <button class="cat" aria-expanded={open.includes(g.id)} onclick={() => flip(g.id)}><i style:background="var(--w-{g.tint})"></i>{g.name}<span class="dim mono">{g.defs.length}</span></button>
          {#if open.includes(g.id)}{#each g.defs as d (d.type)}{@render item(d.type, d.name, d.blurb, g.tint)}{/each}{/if}
        </section>
      {/each}
    {/if}
  </div>
  <button class="btn foot" onclick={() => (app.dialog = 'start')}>Start from an example</button>
</aside>

<style>
  aside { display: flex; flex-direction: column; width: 272px; min-height: 0; border-right: 1px solid var(--line); background: var(--panel); }
  .top { display: flex; gap: 4px; padding: 10px 8px 8px 12px; }
  .find { flex: 1; display: flex; align-items: center; gap: 7px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--raise); color: var(--dim); }
  .find:focus-within { outline: 2px solid var(--leaf); }
  .find input { flex: 1; min-width: 0; height: 32px; border: 0; background: none; outline: none; color: var(--ink); }
  .body { flex: 1; min-height: 0; padding: 0 8px 12px; }
  .cat { display: flex; align-items: center; gap: 9px; width: 100%; height: 36px; padding: 0 8px; border: 0; border-radius: 7px; background: none; font-weight: 600; text-align: left; }
  .cat span { margin-left: auto; font-size: 12px; font-weight: 400; }
  .cat:hover, .item:hover { background: var(--sunk); }
  .cat i { width: 11px; height: 11px; border-radius: 50%; }
  .item { display: flex; width: 100%; gap: 9px; padding: 6px 8px; border: 0; border-radius: 7px; background: none; text-align: left; cursor: grab; }
  .item i { flex: none; width: 7px; height: 7px; margin: 6px 2px 0; border-radius: 50%; }
  b { display: block; font-weight: 550; }
  small { display: block; color: var(--dim); font-size: 12px; line-height: 1.35; }
  .foot { margin: 8px 12px 12px; }
  p { padding: 10px; }
  @media (max-width: 760px) { aside { position: absolute; inset: 0 0 0 0; z-index: 20; width: 100%; border: 0; } }
</style>
