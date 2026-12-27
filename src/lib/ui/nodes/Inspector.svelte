<script lang="ts">
  import { family } from '../../core/compare';
  import { getDef, inputType } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import { tryFor } from '../../core/help';
  import { tip } from '../help/tips.svelte';
  import { keysOf } from '../keys/commands';
  import Socket from '../Socket.svelte';
  import { trackColor } from '../colors';
  import { inputLabel, nodeName, portType } from '../wires';
  import Icon from '../Icon.svelte';
  import Param from '../controls/Param.svelte';
  const ids = $derived(app.selection);
  const node = $derived(ids.length === 1 ? app.nodes.get(ids[0]) : undefined);
  const def = $derived(node && getDef(node.type));
  const all = $derived(node && def ? { ...Object.fromEntries(Object.entries(def.params).map(([k, d]) => [k, d.def])), ...node.params } : {});
  const wires = $derived(
    node && def
      ? app.doc.edges.filter((e) => e.to === node.id && def.params[e.toPort] && inputType(def, e.toPort) === 'number').map((e) => {
          const src = app.nodes.get(e.from)!;
          const o = getDef(src.type)!.outputs[e.fromPort];
          const auto = typeof o.unit === 'function' ? o.unit({ ...Object.fromEntries(Object.entries(getDef(src.type)!.params).map(([k, d]) => [k, d.def])), ...src.params }) : !!o.unit;
          return { e, label: def.params[e.toPort].label, from: src.title ?? getDef(src.type)!.name, mode: e.mode ?? (auto ? 'fit' : 'raw'), kind: def.params[e.toPort].kind };
        })
      : [],
  );
  const links = $derived(
    node
      ? [
          { title: 'Comes from', list: app.doc.edges.filter((e) => e.to === node.id).map((e) => ({ key: e.id, id: e.from, type: portType(app, e.from, e.fromPort, true)!, at: inputLabel(def, e.toPort) })) },
          { title: 'Goes to', list: app.doc.edges.filter((e) => e.from === node.id).map((e) => ({ key: e.id, id: e.to, type: portType(app, e.from, e.fromPort, true)!, at: inputLabel(getDef(app.nodes.get(e.to)?.type ?? ''), e.toPort) })) },
        ].filter((l) => l.list.length)
      : [],
  );
  /** Which parts of the finished song change when this node does, found by trying it */
  let heard = $state.raw<{ parts: string[]; tempo: boolean } | null>(null);
  $effect(() => {
    const [id, song] = [node?.id, app.song];
    void app.doc.edges;
    if (!id || !song || node?.type === 'output' || node?.type === 'note') return void (heard = null);
    let live = true;
    const t = setTimeout(async () => {
      const r = await app.engine.ask({ op: 'reach', doc: { nodes: app.doc.nodes, edges: app.doc.edges }, node: id });
      if (live) heard = r.reach ?? null;
    }, 260);
    return () => ((live = false), clearTimeout(t));
  });
  const parts = $derived(new Map(app.song?.tracks.map((t, i) => [family(t), i] as const).reverse() ?? []));
  const setMode = (id: string, mode: 'fit' | 'raw') => app.commit({ ...app.doc, edges: app.doc.edges.map((e) => (e.id === id ? { ...e, mode } : e)) });
</script>

{#if node && def}
  <aside class="scroll" aria-label="Selected node">
    <div class="head"><h2>{node.title ?? def.name}</h2><button class="btn quiet icon" onclick={() => (app.selection = [])} aria-label="Close"><Icon name="close" size={16} /></button></div>
    <p>{def.blurb}</p>
    {#if def.help}<p class="dim">{def.help}</p>{/if}
    {#if tryFor(node.type)}<p class="try"><b>Try this.</b> {tryFor(node.type)}</p>{/if}
    <div class="acts">
      {#if def.pass}<button class="btn" {@attach tip({ title: 'Skip', text: 'Hear the song without this node, while it stays in place.', keys: keysOf('skip') })} aria-pressed={!!node.bypass} onclick={() => app.patch(node.id, { bypass: node.bypass ? undefined : true })}><Icon name="bypass" size={16} />Skip</button>{/if}
      <button class="btn" aria-pressed={!!node.locked} {@attach tip({ title: 'Lock', text: 'Dice and variations leave a locked node alone.', keys: keysOf('lock') })} onclick={() => app.patch(node.id, { locked: node.locked ? undefined : true })}><Icon name="lock" size={16} />Lock</button>
      <button class="btn" onclick={() => app.duplicate()}><Icon name="copy" size={16} />Copy</button>
      <button class="btn" onclick={() => app.remove([node.id])}><Icon name="trash" size={16} />Delete</button>
    </div>
    {#if node.type === 'abundant' && app.doc.edges.some((e) => e.from === node.id && e.fromPort === 'all')}
      <button class="btn sun wide" onclick={() => app.takeApart(node.id)}><Icon name="split" size={16} />Take it apart</button>
      <p class="dim small">Gives melody, bass, drums and the rest their own wires, so you can rework each one. It sounds the same until you change something.</p>
    {/if}
    {#if node.type === 'song' && node.params.src && 'link' in (node.params.src as object)}
      <button class="btn sun wide" onclick={() => app.openUp(node.id)}><Icon name="split" size={16} />Open it up</button>
      <p class="dim small">Replaces this node with everything inside it, so you can change how it is made.</p>
    {/if}
    {#if node.type === 'output' && app.doc.nodes.length > 2}
      <button class="btn wide" onclick={() => app.fold()}><Icon name="nodes" size={16} />Fold the song into one node</button>
      <p class="dim small">Everything before Listen becomes a single node. It sounds the same, takes less room, and is ready to be bred, echoed or layered with something else. You can open it up again.</p>
    {/if}
    {#each Object.entries(def.params).filter(([k, d]) => !d.when || d.when(all) || app.wired.has(`${node.id}.${k}`)) as [k, d] (node.id + k)}
      <div class="param"><Param {node} name={k} def={d} /></div>
    {/each}
    {#if heard}
      <h3>You hear it in</h3>
      <p class="heard">{#if heard.parts.length === parts.size && parts.size > 1}The whole song{:else}{#each heard.parts as name (name)}<span class="chip"><i style:background={trackColor(parts.get(name) ?? 0, app.dark)}></i>{name}</span>{/each}{/if}{#if heard.tempo}<span class="chip">Tempo</span>{/if}{#if !heard.parts.length && !heard.tempo}<span class="dim">Nothing right now. Its result does not reach Listen.</span>{/if}</p>
    {/if}
    {#each links as l (l.title)}
      <h3>{l.title}</h3>
      <ul>{#each l.list as x (x.key)}<li><button onclick={() => (app.selection = [x.id])}><Socket type={x.type} />{nodeName(app, x.id)}<span class="dim">{x.at}</span></button></li>{/each}</ul>
    {/each}
    {#if wires.length}
      <h3>Wires turning knobs</h3>
      {#each wires as w (w.e.id)}
        <div class="wire">
          <span><b>{w.label}</b> <span class="dim">from {w.from}</span></span>
          {#if w.kind !== 'seed'}
            <div class="two" role="group" aria-label="How {w.from} drives {w.label}">
              <button aria-pressed={w.mode === 'fit'} {@attach tip('Spreads the number over the knob’s whole range')} onclick={() => setMode(w.e.id, 'fit')}>Stretch to fit</button>
              <button aria-pressed={w.mode === 'raw'} {@attach tip('Uses the number exactly as it is')} onclick={() => setMode(w.e.id, 'raw')}>Exact</button>
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </aside>
{:else if ids.length > 1}
  <aside class="scroll" aria-label="Selected nodes">
    <div class="head"><h2>{ids.length} nodes</h2></div>
    <div class="acts"><button class="btn" onclick={() => app.duplicate()}><Icon name="copy" size={16} />Copy</button><button class="btn" onclick={() => app.remove(ids)}><Icon name="trash" size={16} />Delete</button></div>
  </aside>
{/if}

<style>
  aside { width: 292px; padding: 12px 14px 20px; border-left: 1px solid var(--line); background: var(--panel); }
  .head { display: flex; align-items: center; justify-content: space-between; min-height: 34px; margin-bottom: 4px; }
  p { margin-bottom: 8px; }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 12px 0 14px; }
  .wide { width: 100%; margin-bottom: 6px; }
  .small { font-size: 12.5px; }
  .param { margin-bottom: 6px; }
  .try { padding: 7px 10px; border-radius: 8px; background: color-mix(in oklab, var(--sun), var(--panel) 78%); font-size: 13px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li button { display: flex; align-items: center; gap: 7px; width: 100%; padding: 4px 6px; border: 0; border-radius: 6px; background: none; text-align: left; font-size: 13px; }
  li button:hover { background: var(--sunk); }
  li span { margin-left: auto; font-size: 12px; }
  h3 { margin: 18px 0 8px; }
  .heard { display: flex; flex-wrap: wrap; gap: 4px 12px; }
  .chip { display: inline-flex; align-items: center; gap: 6px; font-weight: 550; }
  .chip i { width: 9px; height: 9px; border-radius: 50%; }
  .wire { margin-bottom: 10px; font-size: 13px; }
  .two { display: flex; margin-top: 4px; border: 1px solid var(--line); border-radius: 7px; overflow: hidden; }
  .two button { flex: 1; height: 28px; border: 0; background: var(--raise); font-size: 12.5px; }
  .two button[aria-pressed='true'] { background: var(--ink); color: var(--panel); }
  @media (max-width: 980px) { aside { position: absolute; right: 0; top: 0; bottom: 0; z-index: 15; box-shadow: var(--shadow); max-width: 88vw; } }
</style>
