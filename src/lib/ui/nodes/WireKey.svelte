<script lang="ts">
  /** The key to the canvas: which shape and colour carries what. Point at one to find its wires. */
  import { app } from '../../state/app.svelte';
  import { getDef } from '../../core/graph';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import Socket from '../Socket.svelte';
  import { WIRES, WIRE_TYPES } from '../wires';
  const read = () => {
    try {
      return localStorage.getItem('cam.key') !== 'false';
    } catch {
      return true;
    }
  };
  let open = $state(read());
  function flip() {
    open = !open;
    app.litWire = null;
    try {
      localStorage.setItem('cam.key', String(open));
    } catch {
      /* only a preference */
    }
  }
  const used = $derived(new Set(app.doc.edges.map((e) => getDef(app.nodes.get(e.from)?.type ?? '')?.outputs[e.fromPort]?.type)));
</script>

<div class="key">
  <button class="top" aria-expanded={open} onclick={flip}>What the shapes mean<Icon name="chevron" size={14} /></button>
  {#if open}
    <ul>{#each WIRE_TYPES as t (t)}<li><button class={{ off: !used.has(t) }} {@attach tip({ title: WIRES[t].name, port: t, text: WIRES[t].what, more: WIRES[t].fits, side: 'left' })} onpointerenter={() => (app.litWire = used.has(t) ? t : null)} onpointerleave={() => (app.litWire = null)} onfocus={() => (app.litWire = used.has(t) ? t : null)} onblur={() => (app.litWire = null)}><Socket type={t} size={14} />{WIRES[t].name}</button></li>{/each}</ul>
  {/if}
</div>

<style>
  .key { position: absolute; top: 12px; right: 12px; z-index: 5; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); box-shadow: var(--shadow); font-size: 12.5px; }
  .top { display: flex; align-items: center; gap: 6px; width: 100%; padding: 6px 8px 6px 11px; border: 0; background: none; font-weight: 600; justify-content: space-between; }
  .top :global(svg) { rotate: 90deg; }
  .top[aria-expanded='true'] :global(svg) { rotate: -90deg; }
  ul { list-style: none; display: grid; grid-template-columns: 1fr 1fr; margin: 0; padding: 0 5px 6px; }
  li button { display: flex; align-items: center; gap: 7px; width: 100%; padding: 3px 7px; border: 0; border-radius: 5px; background: none; text-align: left; }
  li button:hover { background: var(--sunk); }
  .off { color: var(--dim); }
  @media (max-width: 760px) { .key { display: none; } }
</style>
