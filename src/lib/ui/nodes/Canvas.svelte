<script lang="ts">
  import { Background, BackgroundVariant, Controls, MiniMap, SvelteFlow, useSvelteFlow, type Connection, type Edge, type Node } from '@xyflow/svelte';
  import { untrack } from 'svelte';
  import { canLink, canSplice, NODE_W } from '../../core/doc';
  import { getDef, inputType } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import Icon from '../Icon.svelte';
  import Cable from './Cable.svelte';
  import { CATEGORIES, type Loose } from './catalog';
  import Inspector from './Inspector.svelte';
  import NodeCard from './NodeCard.svelte';
  import NoteCard from './NoteCard.svelte';
  import Palette from './Palette.svelte';
  import QuickAdd from './QuickAdd.svelte';

  const flow = useSvelteFlow();
  const nodeTypes = { card: NodeCard, note: NoteCard } as never;
  const edgeTypes = { cable: Cable } as never;
  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);
  let palette = $state(innerWidth > 1100);
  let adding = $state<{ x: number; y: number; loose: Loose | null } | null>(null);
  let pane = $state<HTMLDivElement>();

  // The document is the truth; the canvas keeps a copy it can drag around freely.
  $effect(() => {
    const doc = app.doc;
    const chosen = new Set(app.selection);
    untrack(() => {
      const old = new Map(nodes.map((n) => [n.id, n]));
      nodes = doc.nodes.map((n) => {
        const o = old.get(n.id);
        const selected = chosen.has(n.id);
        if (o && !o.dragging && o.position.x === n.x && o.position.y === n.y && !!o.selected === selected && (n.type !== 'note' || (o.width === (n.w ?? 260) && o.height === (n.h ?? 110)))) return o;
        const base: Node = { id: n.id, type: n.type === 'note' ? 'note' : 'card', data: {}, position: { x: n.x, y: n.y }, selected, ...(n.type === 'note' ? { width: n.w ?? 260, height: n.h ?? 110 } : {}) };
        return o ? { ...o, ...base } : base;
      });
      const oldE = new Map(edges.map((e) => [e.id, e]));
      edges = doc.edges.map((e) => {
        const t = getDef(app.nodes.get(e.from)?.type ?? '')?.outputs[e.fromPort]?.type ?? 'number';
        const quiet = !!app.nodes.get(e.to)?.bypass;
        const o = oldE.get(e.id);
        if (o && (o.data as { quiet: boolean }).quiet === quiet) return o;
        return { id: e.id, type: 'cable', source: e.from, sourceHandle: e.fromPort, target: e.to, targetHandle: e.toPort, data: { color: `var(--w-${t})`, quiet } };
      });
    });
  });
  $effect(() => {
    void app.fit;
    // Once quickly, and once more when every card has its final height.
    const go = () => void flow.fitView({ padding: { top: '64px', bottom: '24px', left: '28px', right: '28px' }, maxZoom: 1, duration: 300 });
    const ts = [setTimeout(go, 60), setTimeout(go, 520)];
    return () => ts.forEach(clearTimeout);
  });

  const toLink = (c: Connection | Edge) => ({ from: c.source, fromPort: c.sourceHandle!, to: c.target, toPort: c.targetHandle! });
  const centre = () => {
    const r = pane!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  function add(type: string, at = centre(), port?: string, loose?: Loose | null) {
    const p = flow.screenToFlowPosition(at);
    const n = app.doc.nodes.length;
    const nudge = at === undefined ? n % 5 : 0;
    if (loose && port) {
      const x = loose.needs === 'input' ? p.x : p.x - NODE_W;
      app.addLinked(type, x, p.y - 30, (id) => (loose.needs === 'input' ? { from: loose.node, fromPort: loose.port, to: id, toPort: port } : { from: id, fromPort: port, to: loose.node, toPort: loose.port }));
    } else app.add(type, p.x - NODE_W / 2 + nudge * 20, p.y - 60 + nudge * 20);
  }
  function addFromList(type: string) {
    // Look for a free spot near the middle, so new nodes do not land on top of each other.
    const c = centre();
    const p = flow.screenToFlowPosition(c);
    let y = p.y - 60;
    const x = p.x - NODE_W / 2;
    while (app.doc.nodes.some((n) => Math.abs(n.x - x) < 120 && Math.abs(n.y - y) < 60)) y += 70;
    app.add(type, x, y);
    if (innerWidth <= 760) palette = false;
  }
  /** The wire under a point that could take this kind of node. */
  function wireAt(x: number, y: number, type: string): string | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = el.closest('.svelte-flow__edge')?.getAttribute('data-id');
      if (id && canSplice(app.doc, id, type)) return id;
    }
    return null;
  }
  const point = (e: MouseEvent | TouchEvent) => ('changedTouches' in e ? e.changedTouches[0] : e);
  const loose = (id: string) => !app.doc.edges.some((e) => e.from === id || e.to === id);
  let dragged = '';
  const typing = (e: Event) => (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]');
  function key(e: KeyboardEvent) {
    if (app.view !== 'nodes' || app.dialog || adding || typing(e)) return;
    const cmd = e.ctrlKey || e.metaKey;
    if (!cmd && (e.key === 'a' || e.key === '/' || e.key === 'Tab')) {
      if (e.key === 'Tab') return;
      e.preventDefault();
      adding = { ...centre(), loose: null };
    } else if (cmd && e.key === 'd') {
      e.preventDefault();
      app.duplicate();
    } else if (cmd && e.key === 'a') {
      e.preventDefault();
      app.selection = app.doc.nodes.map((n) => n.id);
    } else if (!cmd && e.key === 'b' && app.selection.length) for (const id of app.selection) app.patch(id, { bypass: app.nodes.get(id)?.bypass ? undefined : true });
    else if (!cmd && e.key === 'f') app.fit++;
  }
</script>

<svelte:window onkeydown={key} oncopy={(e) => { if (app.view === 'nodes' && !typing(e) && app.selection.length && !getSelection()?.toString()) { e.clipboardData?.setData('text/plain', app.copyText()); e.preventDefault(); app.say(`Copied ${app.selection.length} ${app.selection.length === 1 ? 'node' : 'nodes'}`); } }} onpaste={(e) => { if (app.view === 'nodes' && !typing(e) && app.paste(e.clipboardData?.getData('text/plain') ?? '')) e.preventDefault(); }} />

<div class="wrap">
  {#if palette}<Palette ongrab={(t) => (dragged = t)} onadd={addFromList} onclose={() => (palette = false)} />{/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="pane" bind:this={pane} ondragover={(e) => { if (e.dataTransfer?.types.includes('application/x-cam-node')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; app.hotWire = wireAt(e.clientX, e.clientY, dragged); } }} ondragleave={() => (app.hotWire = null)} ondrop={(e) => { const t = e.dataTransfer?.getData('application/x-cam-node'); if (!t) return; e.preventDefault(); const w = wireAt(e.clientX, e.clientY, t); app.hotWire = null; if (w) { const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }); app.addOnWire(w, t, p.x - NODE_W / 2, p.y - 20); } else add(t, { x: e.clientX, y: e.clientY + 40 }); }}
    ondblclick={(e) => { if ((e.target as HTMLElement).classList.contains('svelte-flow__pane')) adding = { x: e.clientX, y: e.clientY, loose: null }; }}>
    <SvelteFlow bind:nodes bind:edges {nodeTypes} {edgeTypes} minZoom={0.12} maxZoom={1.8} zoomOnDoubleClick={false} forceColorMode={app.dark ? 'dark' : 'light'} connectionRadius={34} deleteKey={['Delete', 'Backspace']} multiSelectionKey={['Shift', 'Meta', 'Control']} selectionKey="Shift" panOnScroll={false} proOptions={{ hideAttribution: false }}
      isValidConnection={(c) => canLink(app.doc, toLink(c as Connection))}
      onbeforeconnect={(c) => { app.link(toLink(c)); return false; }}
      onbeforedelete={async ({ nodes: ns, edges: es }) => { app.remove(ns.map((n) => n.id), es.filter((e) => !ns.some((n) => n.id === e.source || n.id === e.target)).map((e) => e.id)); return false; }}
      onnodedrag={({ nodes: ns, event }) => { const n = ns.length === 1 && app.nodes.get(ns[0].id); app.hotWire = n && loose(n.id) ? wireAt(point(event).clientX, point(event).clientY, n.type) : null; }}
      onnodedragstop={({ nodes: ns }) => { const w = app.hotWire; app.hotWire = null; if (w) app.moveOntoWire(w, ns[0].id, ns[0].position); else app.move(Object.fromEntries(ns.map((n) => [n.id, n.position]))); }}
      onselectionchange={({ nodes: ns }) => { const ids = ns.map((n) => n.id); if (ids.join() !== app.selection.join()) app.selection = ids; }}
      onconnectend={(e, s) => {
        if (s.isValid || s.toNode || !s.fromNode || !s.fromHandle) return;
        const n = app.nodes.get(s.fromNode.id);
        const def = n && getDef(n.type);
        const port = s.fromHandle.id!;
        const src = s.fromHandle.type === 'source';
        const type = def && (src ? def.outputs[port]?.type : inputType(def, port));
        const p = 'changedTouches' in e ? e.changedTouches[0] : e;
        if (type) adding = { x: p.clientX, y: p.clientY, loose: { node: n!.id, port, type, needs: src ? 'input' : 'output' } };
      }}>
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.6} />
      <Controls showLock={false} />
      {#if app.doc.nodes.length > 6}<MiniMap pannable zoomable width={150} height={96} nodeColor={(n) => { const d = getDef(app.nodes.get(n.id)?.type ?? ''); return `var(--w-${CATEGORIES.find((c) => c.id === d?.cat)?.tint ?? 'timing'})`; }} />{/if}
    </SvelteFlow>
    <div class="bar">
      {#if !palette}<button class="btn" onclick={() => (palette = true)}><Icon name="plus" size={16} />Add nodes</button>{/if}
      <button class="btn" onclick={() => app.tidy()} title="Line everything up"><Icon name="tidy" size={16} />Tidy up</button>
      <button class="btn" onclick={() => app.roll()} title="New dice for every node that is not locked"><Icon name="dice" size={16} />Roll everything</button>
    </div>
    {#if app.doc.nodes.length < 2}<p class="empty">Double-click anywhere to add a node, then drag from one dot to another to wire them.</p>{/if}
  </div>
  <Inspector />
</div>
{#if adding}<QuickAdd x={adding.x} y={adding.y} loose={adding.loose} onclose={() => (adding = null)} onpick={(type, port) => { const { x, y, loose } = adding!; adding = null; add(type, { x, y }, port, loose); }} />{/if}

<style>
  .wrap { position: relative; display: flex; height: 100%; min-height: 0; }
  .pane { position: relative; flex: 1; min-width: 0; }
  .bar { position: absolute; top: 12px; left: 12px; z-index: 5; display: flex; flex-wrap: wrap; gap: 6px; }
  .bar .btn { box-shadow: var(--shadow); }
  .empty { position: absolute; left: 50%; top: 24%; translate: -50%; max-width: 330px; text-align: center; color: var(--dim); font-size: 16px; pointer-events: none; }
  .pane :global(.svelte-flow) { --xy-background-color: var(--bg); --xy-background-pattern-color: color-mix(in oklab, var(--dim), transparent 62%); --xy-minimap-background-color: var(--panel); --xy-minimap-mask-background-color: color-mix(in oklab, var(--bg), transparent 35%); --xy-attribution-background-color: transparent; }
  .pane :global(.svelte-flow__controls) { box-shadow: var(--shadow); border-radius: 8px; overflow: hidden; }
  .pane :global(.svelte-flow__controls-button) { width: 30px; height: 30px; border: 0; border-bottom: 1px solid var(--line); background: var(--raise); color: var(--ink); fill: currentColor; display: grid; place-items: center; }
  .pane :global(.svelte-flow__controls-button svg) { max-width: 12px; max-height: 12px; }
  .pane :global(.svelte-flow__minimap) { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  .pane :global(.svelte-flow__connection-path) { stroke: var(--ink); stroke-width: 2.6; }
  .pane :global(.svelte-flow__attribution) { color: var(--dim); font-size: 10px; }
  .pane :global(.svelte-flow__attribution a) { color: inherit; }
  .pane :global(.svelte-flow__edge:hover .svelte-flow__edge-path) { stroke-width: 4.5 !important; }
  .pane :global(.svelte-flow__selection) { background: color-mix(in oklab, var(--leaf), transparent 88%); border: 1px solid var(--leaf); }
  @media (max-width: 760px) { .pane :global(.svelte-flow__minimap) { display: none; } }
</style>
