<script lang="ts">
  import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/svelte';
  import { canLink } from '../../core/doc';
  import { getDef, inputType, paramPort } from '../../core/graph';
  import type { PortType } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { nodeTip } from '../help/canvas-tips';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import Socket from '../Socket.svelte';
  import { hear, keysOf } from '../keys/commands';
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
  const dice = $derived(node?.type === 'seed' || Object.entries(def?.params ?? {}).some(([k, d]) => d.kind === 'seed' && (!d.when || d.when(all)) && !app.wired.has(`${id}.${k}`)));
  const canHear = $derived(def && (node?.type === 'output' || outs.some(([, o]) => !['number', 'timing', 'settings'].includes(o.type))));
  const live = $derived(app.listening?.node === id);
  const first = $derived(outs.length ? app.previews[id]?.[outs[0][0]] : undefined);
  const tall = $derived(first?.type === 'grid' && first.h > 12 ? 60 : 44);
  let renaming = $state(false);
  /** While a wire is being dragged, says which sockets would take it. */
  const fit = (port: string, out: boolean): string => {
    const w = app.wiring;
    if (!w || (w.id === id && w.port === port && w.out === out)) return '';
    if (w.out === out || w.id === id) return 'no';
    return canLink(app.doc, out ? { from: id, fromPort: port, to: w.id, toPort: w.port } : { from: w.id, fromPort: w.port, to: id, toPort: port }) ? 'yes' : 'no';
  };
  const wave = $derived(app.ripple.far.get(id));
  const refresh = useUpdateNodeInternals();
  // Sockets move when rows appear or disappear, so the canvas has to measure again.
  $effect(() => {
    void params.length;
    void node?.expanded;
    void info?.error;
    refresh(id);
  });
</script>

{#snippet socket(port: string, type: PortType, out: boolean, cls = '')}
  <Handle type={out ? 'source' : 'target'} position={out ? Position.Right : Position.Left} id={port} class={[cls, `t-${type}`, fit(port, out)].join(' ')}>
    {#if cls === 'multi'}<Socket {type} size={13} />{/if}<Socket {type} size={cls === 'soft' ? 11 : 15} />
  </Handle>
{/snippet}

{#if node && def}
  <div class={['card', { fed: app.fed.has(id), selected, bypass: node.bypass, bad: info?.error, live, locked: node.locked, out: node.type === 'output' }]}>
    {#if wave !== undefined}{#key app.ripple.n}<i class="wave" style:animation-delay="{Math.min(wave, 9) * 110}ms"></i>{/key}{/if}
    <header>
      {#if renaming}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="rename nodrag" autofocus value={node.title ?? def.name} aria-label="Name" onblur={(e) => { renaming = false; const t = e.currentTarget.value.trim(); app.patch(id, { title: t && t !== def.name ? t : undefined }); }} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
      {:else}
        <button class="name" {@attach tip(() => nodeTip(def))} ondblclick={() => (renaming = true)}>{node.title ?? def.name}</button>
      {/if}
      {#if node.locked}<span class="mark" {@attach tip('Locked. Dice and variations leave it alone.')}><Icon name="lock" size={13} /></span>{/if}
      {#if dice && !node.locked && node.type !== 'seed'}<button class="tool nodrag" onclick={() => app.roll(id)} aria-label="Roll the dice" {@attach tip({ title: 'Roll the dice', text: 'A fresh take from this node only.', keys: keysOf('roll') })}><Icon name="dice" size={15} /></button>{/if}
      {#if canHear}<button class={['tool nodrag', { on: live }]} onclick={() => (node.type === 'output' ? (app.stopListening(), app.toggle()) : live ? app.stopListening() : hear(id))} aria-label={live ? 'Stop listening' : 'Listen to just this'} {@attach tip(node.type === 'output' ? { title: 'Play or pause', keys: keysOf('play') } : { title: live ? 'Stop listening' : 'Listen to just this', text: live ? undefined : 'Hear what this step makes on its own, without the rest of the song.', keys: keysOf('hear') })}><Icon name={live ? 'stop' : 'play'} size={13} /></button>{/if}
    </header>

    {#each Object.entries(def.inputs) as [port, d] (port)}
      <div class="row in">
        {@render socket(port, d.type, false, d.multi ? 'multi' : '')}
        <span>{d.label}</span>{#if !d.optional && !app.wired.has(`${id}.${port}`)}<em>needed</em>{/if}
      </div>
    {/each}

    {#each params as [key, d] (key)}
      <div class="row">
        {#if paramPort(d)}{@render socket(key, inputType(def, key)!, false, 'soft')}{/if}
        <div class="grow"><Param {node} name={key} def={d} /></div>
      </div>
    {/each}

    {#if hidden}<button class="more nodrag" aria-expanded={!!node.expanded} onclick={() => app.patch(id, { expanded: node.expanded ? undefined : true })}>{node.expanded ? 'Fewer options' : 'More options'}</button>{/if}

    {#if info?.error}
      <p class="error">{info.error}</p>
    {:else if first}
      <div class="row view">
        <div class="grow"><Preview preview={first} height={tall} /></div>
        {#if outs.length === 1}{@render socket(outs[0][0], outs[0][1].type, true)}{/if}
      </div>
    {/if}
    {#if outs.length > 1 || info?.error || !first}
      {#each outs as [port, o] (port)}
        <div class="row end"><span>{o.label}</span>{@render socket(port, o.type, true)}</div>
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
  .fed { border-color: color-mix(in oklab, var(--leaf), var(--line) 35%); }
  /* A soft pulse that follows a change from node to node. */
  .wave { position: absolute; inset: -5px; border: 3px solid var(--sun); border-radius: 16px; opacity: 0; pointer-events: none; animation: wave 0.75s ease-out both; }
  @keyframes wave { 0% { opacity: 0; inset: -1px; } 25% { opacity: 0.95; } 100% { opacity: 0; inset: -9px; } }
  .card :global(.svelte-flow__handle) { display: grid; place-items: center; width: 17px; height: 17px; border: 0; background: none; border-radius: 0; min-width: 0; min-height: 0; transition: opacity 0.12s; }
  .card :global(.svelte-flow__handle svg) { stroke: var(--raise); stroke-width: 3.4px; paint-order: stroke; pointer-events: none; transition: scale 0.12s; }
  .card :global(.svelte-flow__handle::after) { content: ''; position: absolute; inset: -7px; border-radius: 50%; }
  .card :global(.svelte-flow__handle.multi) { height: 29px; }
  .card :global(.svelte-flow__handle.soft) { width: 13px; height: 13px; }
  .card :global(.svelte-flow__handle:hover svg) { scale: 1.3; }
  .card :global(.svelte-flow__handle.yes svg) { scale: 1.35; }
  .card :global(.svelte-flow__handle.no) { opacity: 0.16; }
</style>
