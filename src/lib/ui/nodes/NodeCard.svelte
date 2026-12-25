<script lang="ts">
  import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/svelte';
  import { getDef, inputType, paramPort } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import Icon from '../Icon.svelte';
  import Param from '../controls/Param.svelte';
  import Preview from './Preview.svelte';

  let { id, selected }: NodeProps = $props();
  const node = $derived(app.nodes.get(id));
  const def = $derived(node && getDef(node.type));
  const info = $derived(app.info[id]);
  const outs = $derived(Object.entries(def?.outputs ?? {}));
  const all = $derived(node && def ? { ...Object.fromEntries(Object.entries(def.params).map(([k, d]) => [k, d.def])), ...node.params } : {});
  const params = $derived(Object.entries(def?.params ?? {}).filter(([k, d]) => (!d.when || d.when(all) || app.wired.has(`${id}.${k}`)) && (!d.more || node?.expanded || app.wired.has(`${id}.${k}`))));
  const hidden = $derived(Object.values(def?.params ?? {}).some((d) => d.more));
  const dice = $derived(node?.type === 'seed' || Object.entries(def?.params ?? {}).some(([k, d]) => d.kind === 'seed' && !app.wired.has(`${id}.${k}`)));
  const canHear = $derived(def && (node?.type === 'output' || outs.some(([, o]) => !['number', 'timing', 'settings'].includes(o.type))));
  const live = $derived(app.listening?.node === id);
  const first = $derived(outs.length ? app.previews[id]?.[outs[0][0]] : undefined);
  const tall = $derived(first?.type === 'grid' && first.h > 12 ? 60 : 44);
  let renaming = $state(false);
  const refresh = useUpdateNodeInternals();
  // Sockets move when rows appear or disappear, so the canvas has to measure again.
  $effect(() => {
    void params.length;
    void node?.expanded;
    void info?.error;
    refresh(id);
  });
</script>

{#if node && def}
  <div class={['card', { selected, bypass: node.bypass, bad: info?.error, live, locked: node.locked, out: node.type === 'output' }]}>
    <header>
      {#if renaming}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="rename nodrag" autofocus value={node.title ?? def.name} aria-label="Name" onblur={(e) => { renaming = false; const t = e.currentTarget.value.trim(); app.patch(id, { title: t && t !== def.name ? t : undefined }); }} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
      {:else}
        <button class="name" title={def.blurb} ondblclick={() => (renaming = true)}>{node.title ?? def.name}</button>
      {/if}
      {#if node.locked}<span class="mark" title="Locked: dice and variations leave it alone"><Icon name="lock" size={13} /></span>{/if}
      {#if dice && !node.locked && node.type !== 'seed'}<button class="tool nodrag" onclick={() => app.roll(id)} aria-label="Roll the dice" title="Roll the dice"><Icon name="dice" size={15} /></button>{/if}
      {#if canHear}<button class={['tool nodrag', { on: live }]} onclick={() => (node.type === 'output' ? (app.stopListening(), app.toggle()) : app.listen(id))} aria-label={live ? 'Stop listening' : 'Listen to just this'} title={live ? 'Stop listening' : node.type === 'output' ? 'Play or pause' : 'Listen to just this'}><Icon name={live ? 'stop' : 'play'} size={13} /></button>{/if}
    </header>

    {#each Object.entries(def.inputs) as [port, d] (port)}
      <div class="row in" title={d.hint}>
        <Handle type="target" position={Position.Left} id={port} style="--c: var(--w-{d.type})" class={d.multi ? 'multi' : ''} />
        <span>{d.label}</span>{#if !d.optional && !app.wired.has(`${id}.${port}`)}<em>needed</em>{/if}
      </div>
    {/each}

    {#each params as [key, d] (key)}
      <div class="row">
        {#if paramPort(d)}<Handle type="target" position={Position.Left} id={key} style="--c: var(--w-{inputType(def, key)})" class="soft" />{/if}
        <div class="grow"><Param {node} name={key} def={d} /></div>
      </div>
    {/each}

    {#if hidden}<button class="more nodrag" aria-expanded={!!node.expanded} onclick={() => app.patch(id, { expanded: node.expanded ? undefined : true })}>{node.expanded ? 'Fewer options' : 'More options'}</button>{/if}

    {#if info?.error}
      <p class="error">{info.error}</p>
    {:else if first}
      <div class="row view">
        <div class="grow"><Preview preview={first} height={tall} /></div>
        {#if outs.length === 1}<Handle type="source" position={Position.Right} id={outs[0][0]} style="--c: var(--w-{outs[0][1].type})" />{/if}
      </div>
    {/if}
    {#if outs.length > 1 || info?.error || !first}
      {#each outs as [port, o] (port)}
        <div class="row end"><span>{o.label}</span><Handle type="source" position={Position.Right} id={port} style="--c: var(--w-{o.type})" /></div>
      {/each}
    {/if}
    {#if node.type === 'output'}<p class="end-note dim">{app.song ? `${app.song.tracks.length} ${app.song.tracks.length === 1 ? 'track' : 'tracks'}` : ''}</p>{/if}
  </div>
{/if}

<style>
  .card { width: 232px; padding: 0 0 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); box-shadow: var(--shadow); color: var(--ink); cursor: default; }
  .selected { border-color: var(--leaf); outline: 2px solid var(--leaf); outline-offset: -1px; }
  .live { border-color: var(--sun-deep); outline: 3px solid var(--sun); }
  .bypass > :not(header) { opacity: 0.4; }
  .bypass .name { text-decoration: line-through; }
  .bad { border-color: var(--bad); }
  header { display: flex; align-items: center; gap: 2px; height: 36px; padding: 0 6px 0 12px; cursor: grab; }
  .out header { background: var(--sun); color: var(--on-sun); border-radius: 11px 11px 0 0; margin-bottom: 6px; }
  .name { flex: 1; min-width: 0; border: 0; background: none; padding: 0; text-align: left; font: 650 14px var(--display); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: grab; }
  .rename { flex: 1; min-width: 0; height: 26px; border: 1px solid var(--line); border-radius: 5px; background: var(--panel); font: 650 14px var(--display); padding: 0 6px; }
  .tool { display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; color: inherit; opacity: 0.62; }
  .tool:hover, .tool.on { opacity: 1; background: color-mix(in oklab, currentColor, transparent 88%); }
  .mark { color: var(--dim); display: grid; margin-right: 3px; }
  .row { position: relative; display: flex; align-items: center; min-height: 24px; padding: 0 12px; margin-bottom: 4px; font-size: 12.5px; }
  .row.in { gap: 6px; margin-bottom: 0; }
  .row.in em { font-style: normal; font-size: 11px; color: var(--dim); }
  .row.end { justify-content: flex-end; margin-bottom: 0; }
  .grow { flex: 1; min-width: 0; }
  .view { margin-top: 6px; }
  .more { display: block; margin: 2px 12px 4px; padding: 0; border: 0; background: none; color: var(--dim); font-size: 11.5px; text-decoration: underline; text-underline-offset: 2px; text-decoration-color: var(--line); }
  .more:hover { color: var(--ink); }
  .error { margin: 6px 12px 4px; color: var(--bad); font-size: 12px; line-height: 1.35; }
  .end-note { padding: 0 12px; font-size: 12px; }
  .card :global(.svelte-flow__handle) { width: 13px; height: 13px; border: 2.5px solid var(--raise); background: var(--c); border-radius: 50%; min-width: 0; min-height: 0; }
  .card :global(.svelte-flow__handle::after) { content: ''; position: absolute; inset: -9px; border-radius: 50%; }
  .card :global(.svelte-flow__handle.multi) { height: 22px; border-radius: 7px; }
  .card :global(.svelte-flow__handle.soft) { width: 9px; height: 9px; border-width: 2px; }
  .card :global(.svelte-flow__handle:hover) { box-shadow: 0 0 0 4px color-mix(in oklab, var(--c), transparent 65%); }
</style>
