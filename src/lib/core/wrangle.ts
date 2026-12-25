/** Quick ways to wire a graph, modelled on Blender's Node Wrangler. All pure: a document goes in, a new one comes out. */
import { addNode, canLink, link, NODE_W, remove, type Link } from './doc';
import { getDef, inputType, NUMERIC, paramPort, type Doc, type GNode } from './graph';
import type { PortType } from './types';

const find = (doc: Doc, id: string) => doc.nodes.find((n) => n.id === id);

/** Every node this one feeds, directly or through others, with how many steps away it is. */
export function downstream(doc: Doc, ids: string[]): Map<string, number> {
  return reach(doc, ids, 'to');
}
/** Every node that feeds this one. */
export function upstream(doc: Doc, ids: string[]): Map<string, number> {
  return reach(doc, ids, 'from');
}
function reach(doc: Doc, ids: string[], way: 'to' | 'from'): Map<string, number> {
  const next = new Map<string, string[]>();
  for (const e of doc.edges) {
    const [a, b] = way === 'to' ? [e.from, e.to] : [e.to, e.from];
    next.set(a, [...(next.get(a) ?? []), b]);
  }
  const far = new Map<string, number>();
  let edge = ids;
  for (let d = 1; edge.length; d++) {
    const more: string[] = [];
    for (const id of edge) for (const n of next.get(id) ?? []) if (!far.has(n) && !ids.includes(n)) {
      far.set(n, d);
      more.push(n);
    }
    edge = more;
  }
  return far;
}

export interface Offer extends Link {
  score: number;
  /** The socket already has a wire that this one would push out. */ replaces: boolean;
}
/** Every wire that could run from one node to another, best first: same kind of signal, still free, needed, similar name. */
export function offers(doc: Doc, from: string, to: string): Offer[] {
  const a = getDef(find(doc, from)?.type ?? '');
  const b = getDef(find(doc, to)?.type ?? '');
  if (!a || !b) return [];
  const taken = new Set(doc.edges.filter((e) => e.to === to).map((e) => e.toPort));
  const have = new Set(doc.edges.filter((e) => e.from === from && e.to === to).map((e) => `${e.fromPort}>${e.toPort}`));
  const list: Offer[] = [];
  const sockets: { port: string; type: PortType; label: string; worth: number; multi?: boolean }[] = [
    ...Object.entries(b.inputs).map(([port, d]) => ({ port, type: d.type, label: d.label, worth: d.optional ? 6 : 10, multi: d.multi })),
    ...Object.entries(b.params).filter(([, d]) => paramPort(d)).map(([port, d]) => ({ port, type: inputType(b, port)!, label: d.label, worth: d.kind === 'seed' ? 4 : d.more ? 0 : NUMERIC.has(d.kind) || d.kind === 'numbers' || d.kind === 'bars' ? 3 : 1 })),
  ];
  Object.entries(a.outputs).forEach(([fromPort, o], i) => {
    for (const s of sockets) {
      const l = { from, fromPort, to, toPort: s.port };
      if (have.has(`${fromPort}>${s.port}`) || !canLink(doc, l)) continue;
      const busy = taken.has(s.port) && !s.multi;
      const name = o.label.toLowerCase() === s.label.toLowerCase() || fromPort === s.port ? 5 : 0;
      list.push({ ...l, replaces: busy, score: (o.type === s.type ? 20 : 0) + s.worth + name - i * 0.5 - (busy ? 30 : 0) });
    }
  });
  return list.sort((x, y) => y.score - x.score);
}
/** The wires for a pair of nodes. Which one comes first is only a hint: a natural match the other way beats a forced one this way. */
export function between(doc: Doc, a: string, b: string): Offer[] {
  const ahead = offers(doc, a, b);
  const natural = (l: Offer[]) => l.some((o) => o.score + (o.replaces ? 30 : 0) >= 20);
  if (natural(ahead)) return ahead;
  const back = offers(doc, b, a);
  return natural(back) ? back : ahead;
}
/** Lazy Connect: the best wire between two nodes, without aiming for sockets. */
export function lazyConnect(doc: Doc, from: string, to: string): [Doc, Offer | null] {
  const best = between(doc, from, to)[0];
  return best ? [link(doc, best), best] : [doc, null];
}
/** Make Links: runs a chain through the chosen nodes from left to right. Again adds the next best wires. */
export function connectAll(doc: Doc, ids: string[], replace = false): [Doc, number] {
  const row = ids.map((id) => find(doc, id)).filter((n): n is GNode => !!n && n.type !== 'note').sort((a, b) => a.x - b.x || a.y - b.y);
  let d = doc;
  let made = 0;
  for (let i = 1; i < row.length; i++) {
    // The nearest node on the left that has something to give.
    for (let k = i - 1; k >= 0; k--) {
      const good = (x: Offer) => replace || !x.replaces;
      const o = between(d, row[k].id, row[i].id).find(good);
      if (!o) continue;
      d = link(d, o);
      made++;
      break;
    }
  }
  return [d, made];
}

/** Swap Links. Two nodes trade everything they feed; one node trades its two inputs, or moves its only wire to the next socket. */
export function swapLinks(doc: Doc, ids: string[]): Doc {
  if (ids.length === 2) {
    const [a, b] = ids;
    const ta = getDef(find(doc, a)?.type ?? '');
    const tb = getDef(find(doc, b)?.type ?? '');
    if (!ta || !tb) return doc;
    const trade = doc.edges.filter((e) => (e.from === a || e.from === b) && e.to !== a && e.to !== b);
    let d: Doc = { ...doc, edges: doc.edges.filter((e) => !trade.includes(e)) };
    for (const e of trade) {
      const to = e.from === a ? b : a;
      const [old, def] = e.from === a ? [ta, tb] : [tb, ta];
      const t = old.outputs[e.fromPort].type;
      const port = def.outputs[e.fromPort]?.type === t ? e.fromPort : (Object.entries(def.outputs).find(([, o]) => o.type === t)?.[0] ?? Object.keys(def.outputs)[0]);
      const l = { from: to, fromPort: port, to: e.to, toPort: e.toPort };
      // Nothing is lost when the other node cannot take over a wire: it stays where it was.
      const next = port ? link(d, l) : d;
      d = next === d ? { ...d, edges: [...d.edges, e] } : keepMode(next, e);
    }
    return d;
  }
  if (ids.length !== 1) return doc;
  const id = ids[0];
  const def = getDef(find(doc, id)?.type ?? '');
  if (!def) return doc;
  const inn = doc.edges.filter((e) => e.to === id);
  const without = { ...doc, edges: doc.edges.filter((e) => e.to !== id) };
  const put = (list: { e: (typeof inn)[number]; port: string }[]) => {
    let d: Doc = { ...without, edges: [...without.edges, ...inn.filter((e) => !list.some((x) => x.e === e))] };
    for (const x of list) {
      const next = link(d, { from: x.e.from, fromPort: x.e.fromPort, to: id, toPort: x.port });
      if (next === d) return doc;
      d = keepMode(next, x.e);
    }
    return d;
  };
  for (let i = 0; i < inn.length; i++) for (let k = i + 1; k < inn.length; k++) {
    const [p, q] = [inn[i], inn[k]];
    if (p.toPort !== q.toPort && inputType(def, p.toPort) === inputType(def, q.toPort)) return put([{ e: p, port: q.toPort }, { e: q, port: p.toPort }]);
  }
  if (inn.length === 1) {
    const e = inn[0];
    const src = getDef(find(doc, e.from)!.type)!.outputs[e.fromPort].type;
    const same = [...Object.keys(def.inputs), ...Object.keys(def.params).filter((k) => paramPort(def.params[k]))].filter((p) => inputType(def, p) === src || p === e.toPort);
    const at = same.indexOf(e.toPort);
    for (let i = 1; i < same.length; i++) {
      const d = put([{ e, port: same[(at + i) % same.length] }]);
      if (d !== doc) return d;
    }
  }
  return doc;
}
const keepMode = (d: Doc, e: { mode?: 'fit' | 'raw' }): Doc => (e.mode ? { ...d, edges: d.edges.map((x, i) => (i === d.edges.length - 1 ? { ...x, mode: e.mode } : x)) } : d);

/** Nodes nobody will ever hear: they lead nowhere that matters. Comments and the Listen node stay. */
export function unused(doc: Doc): string[] {
  const ends = doc.nodes.filter((n) => n.type === 'output').map((n) => n.id);
  if (!ends.length) return [];
  const used = upstream(doc, ends);
  return doc.nodes.filter((n) => n.type !== 'note' && n.type !== 'output' && !used.has(n.id)).map((n) => n.id);
}

export type Merge = 'mix' | 'add' | 'subtract' | 'multiply';
/** How each kind of signal is joined: the node, its sockets in order, and what each way of joining is called there. */
const JOIN: Partial<Record<PortType, { type: string; ports: string[]; key?: string; ways?: Partial<Record<Merge, string>> }>> = {
  number: { type: 'combine', ports: ['a', 'bs'], key: 'op', ways: { mix: 'Mix', add: 'Add', subtract: 'Subtract', multiply: 'Multiply' } },
  numbers: { type: 'combine', ports: ['a', 'bs'], key: 'op', ways: { mix: 'Mix', add: 'Add', subtract: 'Subtract', multiply: 'Multiply' } },
  grid: { type: 'gridmath', ports: ['a', 'b'], key: 'op', ways: { mix: 'Only where they differ', add: 'Either', subtract: 'A but not B', multiply: 'Both' } },
  rhythm: { type: 'rhythmops', ports: ['a', 'b'], key: 'op', ways: { mix: 'Fill the gaps', add: 'Layer', multiply: 'Only together' } },
  harmony: { type: 'chain-chords', ports: ['a', 'b', 'c', 'd'] },
  notes: { type: 'layer', ports: ['notes'] },
};
/** Merge: joins what the chosen nodes make into one, with the node that suits that kind of signal. */
export function merge(doc: Doc, ids: string[], how: Merge): [Doc, string[]] {
  const row = ids.map((id) => find(doc, id)).filter((n): n is GNode => !!n && Object.keys(getDef(n.type)?.outputs ?? {}).length > 0).sort((a, b) => a.y - b.y || a.x - b.x);
  if (row.length < 2) return [doc, []];
  const outs = row.map((n) => Object.entries(getDef(n.type)!.outputs));
  const kinds = (t: PortType): PortType => (t === 'number' ? 'numbers' : t);
  const kind = outs[0].map(([, o]) => kinds(o.type)).find((t) => JOIN[t] && outs.every((l) => l.some(([, o]) => kinds(o.type) === t)));
  const j = kind && JOIN[kind];
  if (!j) return [doc, []];
  if (j.key && !j.ways?.[how]) return [doc, []];
  const port = outs.map((l) => l.find(([, o]) => kinds(o.type) === kind)![0]);
  const multi = getDef(j.type)!.inputs[j.ports[0]].multi;
  const step = multi ? row.length : j.ports.length;
  let d = doc;
  const made: string[] = [];
  const x = Math.max(...row.map((n) => n.x)) + NODE_W + 88;
  const y = row.reduce((a, n) => a + n.y, 0) / row.length;
  let last: Omit<Link, 'to' | 'toPort'> | null = null;
  // Nodes with two sockets are chained when more than two things are joined.
  let i = 0;
  while (i < row.length) {
    const params = j.key ? { [j.key]: j.ways![how] } : j.type === 'chain-chords' ? { plan: 'ABCD'.slice(0, Math.min(4, row.length - i + (last ? 1 : 0))) } : {};
    const [d2, n] = addNode(d, j.type, x + made.length * (NODE_W + 60), y, params);
    d = d2;
    let k = 0;
    if (last) d = link(d, { ...last, to: n.id, toPort: j.ports[k++] });
    for (; k < step && i < row.length; k++, i++) d = link(d, { from: row[i].id, fromPort: port[i], to: n.id, toPort: multi ? j.ports[0] : j.ports[k] });
    made.push(n.id);
    last = { from: n.id, fromPort: Object.keys(getDef(j.type)!.outputs)[0] };
  }
  return [d, made];
}

/** Swaps a node for another kind and keeps every wire and knob that still makes sense. */
export function replaceNode(doc: Doc, id: string, type: string): Doc {
  const n = find(doc, id);
  const def = getDef(type);
  const old = n && getDef(n.type);
  if (!n || !def || !old || n.type === type) return doc;
  const wires = doc.edges.filter((e) => e.from === id || e.to === id);
  const [blank, made] = addNode({ ...doc, nodes: [] }, type, n.x, n.y, {}, id);
  void blank;
  const params = { ...made.params };
  for (const [k, v] of Object.entries(n.params)) {
    const a = old.params[k];
    const b = def.params[k];
    if (!a || !b || a.kind !== b.kind) continue;
    if (b.kind === 'choice' && !b.options!.some((o) => (typeof o === 'string' ? o : o[0]) === v)) continue;
    if (typeof v === 'number' && ((b.min !== undefined && v < b.min) || (b.max !== undefined && v > b.max))) continue;
    params[k] = v;
  }
  let d: Doc = { ...doc, nodes: doc.nodes.map((x) => (x.id === id ? { ...x, type, params, title: undefined, bypass: undefined } : x)), edges: doc.edges.filter((e) => !wires.includes(e)) };
  for (const e of wires) {
    const into = e.to === id;
    const t = into ? inputType(old, e.toPort) : old.outputs[e.fromPort]?.type;
    const label = into ? (old.inputs[e.toPort] ?? old.params[e.toPort])?.label : old.outputs[e.fromPort]?.label;
    const free = (p: string) => !d.edges.some((x) => x.to === id && x.toPort === p) || def.inputs[p]?.multi;
    const list = into
      ? [...Object.entries(def.inputs).map(([k, v]) => [k, v.type, v.label] as const), ...Object.entries(def.params).filter(([, v]) => paramPort(v)).map(([k, v]) => [k, inputType(def, k)!, v.label] as const)].filter(([k]) => free(k))
      : Object.entries(def.outputs).map(([k, v]) => [k, v.type, v.label] as const);
    const rank = ([k, ty, l]: readonly [string, PortType, string]) => (ty === t ? 4 : 0) + (k === (into ? e.toPort : e.fromPort) ? 2 : 0) + (l === label ? 1 : 0) + (into && def.inputs[k] ? 1 : 0);
    // A knob is only taken over by a knob of the same name; anything else would be a surprise.
    const knob = into && !old.inputs[e.toPort];
    const spot = list.filter((x) => (knob ? x[0] === e.toPort || x[2] === label : !into || !!def.inputs[x[0]])).sort((a, b) => rank(b) - rank(a))[0];
    if (!spot) continue;
    const next = link(d, into ? { from: e.from, fromPort: e.fromPort, to: id, toPort: spot[0] } : { from: id, fromPort: spot[0], to: e.to, toPort: e.toPort });
    if (next !== d) d = keepMode(next, e);
  }
  return d;
}
/** Takes nodes out one at a time, so each one closes the gap it leaves. */
export const dissolve = (doc: Doc, ids: string[]): Doc => ids.reduce((d, id) => remove(d, [id]), doc);
/** Cuts every wire going into or out of these nodes. */
export const detach = (doc: Doc, ids: string[]): Doc => ({ ...doc, edges: doc.edges.filter((e) => ids.includes(e.from) === ids.includes(e.to)) });
