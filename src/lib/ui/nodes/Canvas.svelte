<script lang="ts">
  import { Background, BackgroundVariant, Controls, MiniMap, SvelteFlow, useSvelteFlow, type Connection, type Edge, type Node } from '@xyflow/svelte';
  import { untrack } from 'svelte';
  import { canLink, canSplice, NODE_W } from '../../core/doc';
  import { readLink } from '../../core/songs';
  import { dissolve, replaceNode } from '../../core/wrangle';
  import { getDef, inputType } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import { socketTip, wireTip } from '../help/canvas-tips';
  import { tip, tipFor } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { canvas, hear, keysOf } from '../keys/commands';
  import { portType, nodeName } from '../wires';
  import Cable from './Cable.svelte';
  import { CATEGORIES, type Loose } from './catalog';
  import { follow, nodeAt, type Gesture } from './gestures';
  import Inspector from './Inspector.svelte';
  import NodeCard from './NodeCard.svelte';
  import NoteCard from './NoteCard.svelte';
  import Palette from './Palette.svelte';
  import QuickAdd from './QuickAdd.svelte';
  import ToolMenu from './ToolMenu.svelte';
  import WireKey from './WireKey.svelte';

  const flow = useSvelteFlow();
  const nodeTypes = { card: NodeCard, note: NoteCard } as never;
  const edgeTypes = { cable: Cable } as never;
  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);
  let palette = $state(innerWidth > 1100);
  let adding = $state<{ x: number; y: number; loose: Loose | null; /** Swap this node instead of adding one */ swap?: string } | null>(null);
  let menu = $state<{ x: number; y: number; pick?: [string, string] } | null>(null);
  let gesture = $state.raw<Gesture | null>(null);
  let details = $state(true);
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
        return { id: e.id, type: 'cable', source: e.from, sourceHandle: e.fromPort, target: e.to, targetHandle: e.toPort, data: { type: t, quiet } };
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
  /** The canvas calls this from inside an effect. Untracked, or every selection made in code would be undone at once. */
  const born = performance.now();
  const picked = ({ nodes: ns }: { nodes: Node[] }) =>
    untrack(() => {
      // While it opens, the canvas reports that nothing is chosen, which would undo a choice made on another page.
      if (!ns.length && performance.now() - born < 400) return;
      const ids = ns.map((n) => n.id);
      if ([...ids].sort().join() !== [...app.selection].sort().join()) app.selection = ids;
    });
  const typing = (e: Event) => (e.target as HTMLElement)?.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]');

  // Menus open where the pointer is, as long as it is over the canvas.
  let mouse: { x: number; y: number } | null = null;
  const here = () => mouse ?? centre();
  $effect(() => {
    canvas.add = () => (adding = { ...here(), loose: null });
    canvas.replace = () => (adding = { ...here(), loose: null, swap: app.selection[0] });
    canvas.menu = () => (menu = here());
    canvas.focus = () => void flow.fitView({ nodes: app.selection.map((id) => ({ id })), padding: 0.35, maxZoom: 1.4, duration: 300 });
    canvas.list = () => (palette = !palette);
    canvas.side = () => (details = !details);
    canvas.remove = () => {
      const ids = new Set(app.selection);
      app.remove([...ids], edges.filter((e) => e.selected && !ids.has(e.source) && !ids.has(e.target)).map((e) => e.id));
    };
    const off = [tipFor('.svelte-flow__handle', (el) => (app.wiring ? null : socketTip(app, el))), tipFor('.svelte-flow__edge', (el) => wireTip(app, el))];
    return () => {
      off.forEach((f) => f());
      for (const k of Object.keys(canvas) as (keyof typeof canvas)[]) delete canvas[k];
      app.wiring = null;
      app.litWire = null;
    };
  });
  /** The right button wires and cuts, and Ctrl Shift click listens. Everything else is left to the canvas. */
  function press(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !(e.target as Element).closest('.svelte-flow__renderer, .svelte-flow__pane') || typing(e)) return;
    if (e.button === 2) {
      e.preventDefault();
      e.stopPropagation();
      const over = nodeAt(e.clientX, e.clientY);
      follow(e, pane!, {
        show: (g) => (gesture = g),
        pick: (a, b, x, y) => (menu = { x, y, pick: [a, b] }),
        menu: (x, y) => {
          if (over && !app.selection.includes(over)) app.selection = [over];
          menu = { x, y };
        },
      });
    } else if (e.button === 0 && e.shiftKey && (e.ctrlKey || e.metaKey)) {
      const id = nodeAt(e.clientX, e.clientY);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      app.selection = [id];
      hear(id);
    }
  }
  const line = $derived.by(() => {
    const g = gesture;
    if (!g || !pane) return null;
    const b = pane.getBoundingClientRect();
    const pts = g.points.map(([x, y]) => [x - b.left, y - b.top] as const);
    return { pts: pts.map((p) => p.join()).join(' '), end: pts[pts.length - 1], start: pts[0] };
  });
  $effect(() => {
    const marks = gesture && gesture.kind !== 'cut' ? [gesture.from, gesture.over] : [];
    for (const el of pane?.querySelectorAll<HTMLElement>('.svelte-flow__node') ?? []) el.classList.toggle('aim', marks.includes(el.dataset.id!));
    const cut = new Set(gesture?.hit ?? []);
    for (const el of pane?.querySelectorAll<HTMLElement>('.svelte-flow__edge') ?? []) el.classList.toggle('cut', cut.has(el.dataset.id!));
  });
  /** A song from outside, as a file or a link, becomes a node. A song dropped on a song node fills that one. */
  function bring(data: DataTransfer | null, e: Event, at: { x: number; y: number }): boolean {
    const file = data?.files[0];
    const link = file ? null : readLink(data?.getData('text/plain') || data?.getData('text/uri-list') || '');
    if (!file && !link) return false;
    e.preventDefault();
    e.stopPropagation();
    const over = nodeAt(at.x, at.y);
    const p = flow.screenToFlowPosition(at);
    void (async () => {
      const src = link ?? (await app.sourceOf(file!));
      if (!src) return;
      if (over && e.type === 'drop' && app.nodes.get(over)?.type === 'song') app.setSource(over, src);
      else app.addSource(src, p.x - NODE_W / 2, p.y - 40);
    })();
    return true;
  }
  const onpage = (e: ClipboardEvent) => app.view === 'nodes' && !app.dialog && !typing(e);
  function copy(e: ClipboardEvent, cut: boolean) {
    if (!onpage(e) || !app.selection.length || getSelection()?.toString()) return;
    const n = app.selection.length;
    e.clipboardData?.setData('text/plain', app.copyText());
    e.preventDefault();
    if (cut) {
      app.commit(dissolve(app.doc, app.selection));
      app.selection = [];
    }
    app.say(`${cut ? 'Cut' : 'Copied'} ${n} ${n === 1 ? 'node' : 'nodes'}`, cut);
  }
</script>

<svelte:window oncopy={(e) => copy(e, false)} oncut={(e) => copy(e, true)} onpaste={(e) => { if (!onpage(e)) return; if (app.paste(e.clipboardData?.getData('text/plain') ?? '')) e.preventDefault(); else bring(e.clipboardData, e, here()); }} />

<div class="wrap">
  {#if palette}<Palette ongrab={(t) => (dragged = t)} onadd={addFromList} onclose={() => (palette = false)} />{/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="pane" style:--wire={app.wiring ? `var(--w-${app.wiring.type})` : null} bind:this={pane} ondragover={(e) => { if (e.dataTransfer?.types.includes('application/x-cam-node')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; app.hotWire = wireAt(e.clientX, e.clientY, dragged); } else if (e.dataTransfer?.types.includes('Files') || e.dataTransfer?.types.includes('text/uri-list')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }} ondragleave={() => (app.hotWire = null)} ondrop={(e) => { const t = e.dataTransfer?.getData('application/x-cam-node'); if (!t) return bring(e.dataTransfer, e, { x: e.clientX, y: e.clientY }); e.preventDefault(); const w = wireAt(e.clientX, e.clientY, t); app.hotWire = null; if (w) { const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }); app.addOnWire(w, t, p.x - NODE_W / 2, p.y - 20); } else add(t, { x: e.clientX, y: e.clientY + 40 }); }}
    onpointerdowncapture={press} oncontextmenu={(e) => { if (!typing(e)) e.preventDefault(); }} onpointermove={(e) => (mouse = { x: e.clientX, y: e.clientY })} onpointerleave={() => (mouse = null)}
    ondblclick={(e) => { if ((e.target as HTMLElement).classList.contains('svelte-flow__pane')) adding = { x: e.clientX, y: e.clientY, loose: null }; }}>
    <SvelteFlow bind:nodes bind:edges {nodeTypes} {edgeTypes} minZoom={0.12} maxZoom={1.8} zoomOnDoubleClick={false} forceColorMode={app.dark ? 'dark' : 'light'} connectionRadius={34} deleteKey={[]} multiSelectionKey={['Shift', 'Meta', 'Control']} selectionKey="Shift" panOnScroll={false} proOptions={{ hideAttribution: false }}
      isValidConnection={(c) => canLink(app.doc, toLink(c as Connection))}
      onbeforeconnect={(c) => { app.link(toLink(c)); return false; }}
      onnodedrag={({ nodes: ns, event }) => { const n = ns.length === 1 && app.nodes.get(ns[0].id); app.hotWire = n && loose(n.id) ? wireAt(point(event).clientX, point(event).clientY, n.type) : null; }}
      onnodedragstop={({ nodes: ns }) => { const w = app.hotWire; app.hotWire = null; if (w) app.moveOntoWire(w, ns[0].id, ns[0].position); else app.move(Object.fromEntries(ns.map((n) => [n.id, n.position]))); }}
      onselectionchange={picked}
      onconnectstart={(_, s) => { const t = s.nodeId && s.handleId && portType(app, s.nodeId, s.handleId, s.handleType === 'source'); app.wiring = t ? { id: s.nodeId!, port: s.handleId!, out: s.handleType === 'source', type: t } : null; }}
      onconnectend={(e, s) => {
        app.wiring = null;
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
      <button class="btn" onclick={() => addFromList('song')} {@attach tip({ title: 'Add a song', text: 'Puts a whole song into one node: from a link, a MIDI file or your saved songs.', more: 'You can also paste a link or drop a file straight onto the canvas.' })}><Icon name="folder" size={16} />Add a song</button>
      <button class="btn" onclick={() => app.tidy()} {@attach tip({ text: 'Lines everything up, from left to right.', keys: keysOf('tidy'), title: 'Tidy up' })}><Icon name="tidy" size={16} />Tidy up</button>
      <button class="btn" onclick={() => app.roll()} {@attach tip({ title: 'Roll everything', text: 'New dice for every node. Lock the ones you want to keep.', keys: keysOf('rollall') })}><Icon name="dice" size={16} />Roll everything</button>
    </div>
    <WireKey />
    {#if gesture && line}
      <svg class="draw" aria-hidden="true"><polyline points={line.pts} class={gesture.kind} />{#if gesture.kind !== 'cut' && gesture.from}<circle cx={line.start[0]} cy={line.start[1]} r="5" />{/if}</svg>
      {#if gesture.text}<p class="say" style:left="{line.end[0] + 16}px" style:top="{line.end[1] + 14}px">{gesture.text}</p>{/if}
    {/if}
    {#if app.doc.nodes.length < 2}<p class="empty">Double-click anywhere to add a node, then drag from one shape to a matching one to wire them.</p>{/if}
  </div>
  {#if details}<Inspector />{/if}
</div>
{#if adding}{#key adding}<QuickAdd x={adding.x} y={adding.y} loose={adding.loose} swap={adding.swap && nodeName(app, adding.swap)} onclose={() => (adding = null)} onpick={(type, port) => { const { x, y, loose, swap } = adding!; adding = null; if (swap) app.commit(replaceNode(app.doc, swap, type)); else add(type, { x, y }, port, loose); }} />{/key}{/if}
{#if menu}<ToolMenu x={menu.x} y={menu.y} pick={menu.pick} onclose={() => (menu = null)} />{/if}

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
  .pane :global(.svelte-flow__connection-path) { stroke: var(--wire, var(--ink)); stroke-width: 2.6; }
  .pane :global(.svelte-flow__attribution) { color: var(--dim); font-size: 10px; }
  .pane :global(.svelte-flow__attribution a) { color: inherit; }
  .pane :global(.svelte-flow__edge:hover .svelte-flow__edge-path) { stroke-width: 4.5 !important; }
  .pane :global(.svelte-flow__edge.cut .svelte-flow__edge-path) { stroke: var(--bad) !important; stroke-dasharray: 5 5; }
  .pane :global(.svelte-flow__node.aim > .card) { outline: 3px solid var(--sun); }
  .draw { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 6; pointer-events: none; }
  .draw polyline { fill: none; stroke: var(--sun-deep); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .draw polyline.cut { stroke: var(--bad); stroke-width: 2; }
  .draw circle { fill: var(--sun-deep); }
  .say { position: absolute; z-index: 7; padding: 4px 10px; border-radius: 7px; background: var(--ink); color: var(--panel); font-size: 12.5px; white-space: nowrap; pointer-events: none; }
  .pane :global(.svelte-flow__selection) { background: color-mix(in oklab, var(--leaf), transparent 88%); border: 1px solid var(--leaf); }
  @media (max-width: 760px) { .pane :global(.svelte-flow__minimap) { display: none; } }
</style>
