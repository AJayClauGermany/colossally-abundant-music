<script lang="ts">
  import { getDef, inputType } from '../../core/graph';
  import { app } from '../../state/app.svelte';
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
  const setMode = (id: string, mode: 'fit' | 'raw') => app.commit({ ...app.doc, edges: app.doc.edges.map((e) => (e.id === id ? { ...e, mode } : e)) });
</script>

{#if node && def}
  <aside class="scroll" aria-label="Selected node">
    <div class="head"><h2>{node.title ?? def.name}</h2><button class="btn quiet icon" onclick={() => (app.selection = [])} aria-label="Close"><Icon name="close" size={16} /></button></div>
    <p>{def.blurb}</p>
    {#if def.help}<p class="dim">{def.help}</p>{/if}
    <div class="acts">
      {#if def.pass}<button class="btn" aria-pressed={!!node.bypass} onclick={() => app.patch(node.id, { bypass: node.bypass ? undefined : true })}><Icon name="bypass" size={16} />Skip</button>{/if}
      <button class="btn" aria-pressed={!!node.locked} title="Dice and variations leave a locked node alone" onclick={() => app.patch(node.id, { locked: node.locked ? undefined : true })}><Icon name="lock" size={16} />Lock</button>
      <button class="btn" onclick={() => app.duplicate()}><Icon name="copy" size={16} />Copy</button>
      <button class="btn" onclick={() => app.remove([node.id])}><Icon name="trash" size={16} />Delete</button>
    </div>
    {#if node.type === 'abundant' && app.doc.edges.some((e) => e.from === node.id && e.fromPort === 'all')}
      <button class="btn sun wide" onclick={() => app.takeApart(node.id)}><Icon name="split" size={16} />Take it apart</button>
      <p class="dim small">Gives melody, bass, drums and the rest their own wires, so you can rework each one. It sounds the same until you change something.</p>
    {/if}
    {#each Object.entries(def.params).filter(([k, d]) => !d.when || d.when(all) || app.wired.has(`${node.id}.${k}`)) as [k, d] (node.id + k)}
      <div class="param"><Param {node} name={k} def={d} />{#if d.hint}<small class="dim">{d.hint}</small>{/if}</div>
    {/each}
    {#if wires.length}
      <h3>Wires turning knobs</h3>
      {#each wires as w (w.e.id)}
        <div class="wire">
          <span><b>{w.label}</b> <span class="dim">from {w.from}</span></span>
          {#if w.kind !== 'seed'}
            <div class="two" role="group" aria-label="How {w.from} drives {w.label}">
              <button aria-pressed={w.mode === 'fit'} title="Spreads the number over the knob’s whole range" onclick={() => setMode(w.e.id, 'fit')}>Stretch to fit</button>
              <button aria-pressed={w.mode === 'raw'} title="Uses the number exactly as it is" onclick={() => setMode(w.e.id, 'raw')}>Exact</button>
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
  .param { margin-bottom: 8px; }
  .param small { display: block; margin: 3px 2px 0; font-size: 12px; line-height: 1.35; }
  h3 { margin: 18px 0 8px; }
  .wire { margin-bottom: 10px; font-size: 13px; }
  .two { display: flex; margin-top: 4px; border: 1px solid var(--line); border-radius: 7px; overflow: hidden; }
  .two button { flex: 1; height: 28px; border: 0; background: var(--raise); font-size: 12.5px; }
  .two button[aria-pressed='true'] { background: var(--ink); color: var(--panel); }
  @media (max-width: 980px) { aside { position: absolute; right: 0; top: 0; bottom: 0; z-index: 15; box-shadow: var(--shadow); max-width: 88vw; } }
</style>
