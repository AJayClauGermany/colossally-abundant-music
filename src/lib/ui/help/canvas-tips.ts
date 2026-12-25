/** What the canvas says about sockets, wires and nodes when you point at them. */
import { canConvert, getDef, type NodeDef } from '../../core/graph';
import { tryFor, wordsFor } from '../../core/help';
import type { PortType } from '../../core/types';
import type { App } from '../../state/app.svelte';
import { flowing, inputLabel, nodeName, portType, WIRE_TYPES, WIRES } from '../wires';
import type { Tip } from './tips.svelte';

/** Other kinds of wire a socket accepts, because one can be read as the other. */
const alsoTakes = (t: PortType) => WIRE_TYPES.filter((x) => x !== t && canConvert(x, t));

export function socketTip(app: App, el: Element): Tip | null {
  const { nodeid: id, handleid: port } = (el as HTMLElement).dataset;
  const node = id && app.nodes.get(id);
  const def = node && getDef(node.type);
  if (!node || !def || !port) return null;
  const out = el.classList.contains('source');
  const type = portType(app, id, port, out);
  if (!type) return null;
  const w = WIRES[type];
  if (out) {
    const to = app.doc.edges.filter((e) => e.from === id && e.fromPort === port);
    return {
      title: def.outputs[port].label, tag: `${w.name} out`, port: type, side: 'right', text: w.what,
      facts: [
        ...(app.previews[id]?.[port] ? [['Now', flowing(app.previews[id][port])] as [string, string]] : []),
        ...(to.length ? [['Goes to', to.slice(0, 4).map((e) => nodeName(app, e.to)).join(', ') + (to.length > 4 ? ' …' : '')] as [string, string]] : []),
      ],
      more: `Drag from here to a matching ${w.shape}. Let go over empty space to see everything that could use it.`,
    };
  }
  const into = def.inputs[port];
  const from = app.doc.edges.filter((e) => e.to === id && e.toPort === port);
  const facts: [string, string][] = from.slice(0, 4).map((e) => ['Comes from', `${nodeName(app, e.from)}  ${flowing(app.previews[e.from]?.[e.fromPort])}`]);
  if (into) {
    return {
      title: into.label, tag: from.length ? `${w.name} in` : into.optional ? `${w.name}, optional` : `${w.name}, needed`, port: type, side: 'left',
      text: into.hint ?? w.what, facts, also: alsoTakes(type),
      more: [into.hint ? w.what : '', into.multi ? 'Takes as many wires as you like.' : '', from.length ? 'Drag the end of the wire away to unplug it.' : `Pull a wire out of here to see what could feed it.`].filter(Boolean).join(' '),
    };
  }
  const d = def.params[port];
  return {
    title: d.label, tag: `${w.name}, optional`, port: type, side: 'left',
    text: from.length ? 'A wire is turning this knob for you.' : d.kind === 'seed' ? 'Plug a Seed in here, and one roll changes everything that shares it.' : 'Plug something in here and it turns this knob for you.', facts, also: alsoTakes(type),
    more: wordsFor(node.type, port, d)?.[0],
  };
}

export function wireTip(app: App, el: Element): Tip | null {
  const e = app.doc.edges.find((x) => x.id === (el as HTMLElement).dataset.id);
  if (!e) return null;
  const type = portType(app, e.from, e.fromPort, true)!;
  const want = portType(app, e.to, e.toPort, false)!;
  const label = inputLabel(getDef(app.nodes.get(e.to)!.type), e.toPort);
  return {
    title: WIRES[type].name, port: type,
    text: `${nodeName(app, e.from)} → ${nodeName(app, e.to)}, into “${label}”`,
    facts: [['Now', flowing(app.previews[e.from]?.[e.fromPort])], ...(type !== want ? [['Read as', WIRES[want].name] as [string, string]] : [])],
    more: 'Drop a node onto this wire to put it in between. Click it and press Delete to cut it.',
  };
}

export const nodeTip = (def: NodeDef): Tip => ({ title: def.name, text: def.blurb, more: def.help, tryIt: tryFor(def.type), side: 'right' });
