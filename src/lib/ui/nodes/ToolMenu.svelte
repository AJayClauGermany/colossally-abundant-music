<script lang="ts">
  /** A small menu at the pointer: every shortcut by name, or the sockets two nodes could share. */
  import { getDef } from '../../core/graph';
  import { link } from '../../core/doc';
  import { app } from '../../state/app.svelte';
  import { COMMANDS, GROUPS, keysOf } from '../keys/commands';
  import Socket from '../Socket.svelte';
  import { allWires, wireLabel } from './gestures';
  let { x, y, pick, onclose }: { x: number; y: number; /** Two nodes to wire by hand */ pick?: [string, string]; onclose: () => void } = $props();
  let q = $state('');
  let at = $state(0);
  let h = $state(300);
  interface Row { id: string; name: string; keys?: string; head?: string; off?: boolean; port?: Parameters<typeof Socket>[1]['type']; run: () => void }
  const rows = $derived.by((): Row[] => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list: Row[] = pick
      ? allWires(...pick).slice(0, 24).map((o) => ({ id: `${o.fromPort}>${o.toPort}`, name: wireLabel(o), port: getDef(app.nodes.get(o.from)!.type)!.outputs[o.fromPort].type, run: () => app.commit(link(app.doc, o)) }))
      : COMMANDS.filter((c) => !c.anywhere && !c.song && c.id !== 'menu').map((c) => ({ id: c.id, name: c.name, keys: keysOf(c.id), head: c.group, off: !!c.can && !c.can(), run: c.run }));
    const hits = list.filter((r) => words.every((w) => r.name.toLowerCase().includes(w)));
    if (pick) return hits;
    // What works right now comes first inside each group.
    return GROUPS.flatMap((g) => hits.filter((r) => r.head === g).sort((a, b) => +!!a.off - +!!b.off)).filter((r) => !words.length || !r.off);
  });
  let field = $state<HTMLInputElement>();
  let box = $state<HTMLDivElement>();
  $effect(() => {
    app.popup = true;
    const t = setTimeout(() => field?.focus(), 20);
    return () => {
      clearTimeout(t);
      app.popup = false;
    };
  });
  function go(r: Row | undefined) {
    if (!r || r.off) return;
    onclose();
    // The menu has to be gone first, because some commands open the next one.
    queueMicrotask(r.run);
  }
  function key(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') onclose();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const by = e.key === 'ArrowDown' ? 1 : -1;
      let i = at + by;
      while (rows[i]?.off) i += by;
      if (rows[i]) at = i;
      box?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter') go(rows[at]);
  }
</script>

<button class="veil" aria-label="Close" onclick={onclose} oncontextmenu={(e) => { e.preventDefault(); onclose(); }}></button>
<div class="menu" role="dialog" aria-label={pick ? 'Choose the sockets' : 'Quick menu'} bind:offsetHeight={h} style:left="{Math.max(8, Math.min(x, innerWidth - 288))}px" style:top="{Math.max(8, Math.min(y, innerHeight - h - 8))}px">
  <input class="field" bind:this={field} bind:value={q} placeholder={pick ? 'Which sockets?' : 'What would you like to do?'} oninput={() => (at = 0)} onkeydown={key} />
  <div class="list scroll" bind:this={box}>
    {#each rows as r, i (r.id)}
      {#if r.head && r.head !== rows[i - 1]?.head}<h4>{r.head}</h4>{/if}
      <button data-i={i} class={{ at: i === at }} disabled={r.off} onpointermove={() => (at = i)} onclick={() => go(r)}>{#if r.port}<Socket type={r.port} />{/if}<span>{r.name}</span>{#if r.keys}<kbd>{r.keys}</kbd>{/if}</button>
    {:else}<p class="dim">Nothing by that name.</p>{/each}
  </div>
</div>

<style>
  .veil { position: fixed; inset: 0; z-index: 40; background: none; border: 0; cursor: default; }
  .menu { position: fixed; z-index: 41; width: 280px; padding: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); box-shadow: var(--shadow); }
  .list { max-height: min(430px, calc(100dvh - 90px)); margin-top: 6px; }
  h4 { margin: 8px 8px 2px; font: 600 11.5px var(--body); color: var(--dim); }
  .list button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 28px; padding: 3px 8px; border: 0; border-radius: 6px; background: none; text-align: left; font-size: 13px; }
  .list button.at:not(:disabled) { background: var(--sunk); }
  .list button:disabled { opacity: 0.42; cursor: default; }
  span { flex: 1; }
  kbd { font: 500 11.5px var(--mono); color: var(--dim); }
  p { padding: 10px; }
</style>
