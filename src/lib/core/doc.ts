/** Pure operations on documents. Every one returns a new document and leaves the old one alone, which makes undo free. */
import { deflateSync, inflateSync } from 'fflate';
import { canConvert, defaultParams, getDef, inputType, NUMERIC, paramPort, wouldLoop, type Doc, type GEdge, type GNode } from './graph';
import { REROLL_NAMES, rerollSeeds } from './nodes/abundant';
import { Rng } from './rng';
import type { PortType } from './types';
import { clamp } from './theory';

export const uid = () => Math.random().toString(36).slice(2, 8);
export const emptyDoc = (name = 'Untitled'): Doc => ({ v: 1, name, nodes: [], edges: [], mix: {} });

export function addNode(doc: Doc, type: string, x: number, y: number, params: Record<string, unknown> = {}, id = freshId(doc)): [Doc, GNode] {
  const def = getDef(type);
  if (!def) throw new Error(`Unknown node ${type}`);
  const p = { ...params };
  // New dice start on different faces, so two fresh nodes never sound the same.
  for (const [k, d] of Object.entries(def.params)) if (d.kind === 'seed' && p[k] === undefined) p[k] = 1 + Math.floor(Math.random() * 9999);
  const n: GNode = { id, type, x: Math.round(x), y: Math.round(y), params: p };
  return [{ ...doc, nodes: [...doc.nodes, n] }, n];
}
function freshId(doc: Doc): string {
  const used = new Set(doc.nodes.map((n) => n.id));
  let id = uid();
  while (used.has(id)) id = uid();
  return id;
}

export const patchNode = (doc: Doc, id: string, patch: Partial<GNode>): Doc => ({ ...doc, nodes: doc.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
export const setParam = (doc: Doc, id: string, key: string, value: unknown): Doc => ({ ...doc, nodes: doc.nodes.map((n) => (n.id === id ? { ...n, params: { ...n.params, [key]: value } } : n)) });

export function paramOf(n: GNode, key: string): any {
  return n.params[key] ?? getDef(n.type)?.params[key]?.def;
}

export type Link = Omit<GEdge, 'id' | 'mode'>;
export function canLink(doc: Doc, l: Link): boolean {
  const a = doc.nodes.find((n) => n.id === l.from);
  const b = doc.nodes.find((n) => n.id === l.to);
  const out = a && getDef(a.type)?.outputs[l.fromPort];
  const def = b && getDef(b.type);
  const want = def && inputType(def, l.toPort);
  return !!out && !!want && canConvert(out.type, want) && !wouldLoop(doc, l.from, l.to);
}
/** Adds a wire. Sockets that take one wire swap the old one out. */
export function link(doc: Doc, l: Link): Doc {
  if (!canLink(doc, l)) return doc;
  const def = getDef(doc.nodes.find((n) => n.id === l.to)!.type)!;
  const multi = def.inputs[l.toPort]?.multi;
  const same = (e: GEdge) => e.to === l.to && e.toPort === l.toPort && (!multi || (e.from === l.from && e.fromPort === l.fromPort));
  return { ...doc, edges: [...doc.edges.filter((e) => !same(e)), { ...l, id: uid() + uid() }] };
}
/** The way through a node for a given kind of signal: [socket in, socket out]. */
function wayThrough(type: string, t: PortType): [string, string] | null {
  const def = getDef(type);
  if (!def) return null;
  const list = [...(def.pass ? [def.pass] : []), ...Object.keys(def.inputs).flatMap((i) => Object.keys(def.outputs).map((o) => [i, o] as [string, string]))];
  return list.find(([i, o]) => def.inputs[i]?.type === t && def.outputs[o]?.type === t) ?? null;
}
/** Whether a node of this kind could sit in the middle of a wire. */
export function canSplice(doc: Doc, edgeId: string, type: string): boolean {
  const e = doc.edges.find((x) => x.id === edgeId);
  const src = e && doc.nodes.find((n) => n.id === e.from);
  const t = src && getDef(src.type)?.outputs[e.fromPort]?.type;
  return !!t && !!wayThrough(type, t);
}
/** Puts an unwired node into the middle of a wire. */
export function splice(doc: Doc, edgeId: string, nodeId: string): Doc {
  const e = doc.edges.find((x) => x.id === edgeId);
  const n = doc.nodes.find((x) => x.id === nodeId);
  if (!e || !n || doc.edges.some((x) => x.from === nodeId || x.to === nodeId) || !canSplice(doc, edgeId, n.type)) return doc;
  const t = getDef(doc.nodes.find((x) => x.id === e.from)!.type)!.outputs[e.fromPort].type;
  const [i, o] = wayThrough(n.type, t)!;
  const cut = { ...doc, edges: doc.edges.filter((x) => x !== e) };
  return link(link(cut, { from: e.from, fromPort: e.fromPort, to: nodeId, toPort: i }), { from: nodeId, fromPort: o, to: e.to, toPort: e.toPort });
}
export function remove(doc: Doc, nodes: string[], edges: string[] = []): Doc {
  const gone = new Set(nodes);
  let d = doc;
  // Closing the gap: a node with one obvious way through is taken out without cutting the chain.
  if (nodes.length === 1) {
    const n = doc.nodes.find((x) => x.id === nodes[0]);
    const pass = n && getDef(n.type)?.pass;
    if (pass) {
      const inn = doc.edges.find((e) => e.to === n.id && e.toPort === pass[0]);
      if (inn) for (const o of doc.edges.filter((e) => e.from === n.id && e.fromPort === pass[1])) d = link({ ...d, nodes: d.nodes }, { from: inn.from, fromPort: inn.fromPort, to: o.to, toPort: o.toPort });
    }
  }
  const cut = new Set(edges);
  return { ...d, nodes: d.nodes.filter((n) => !gone.has(n.id)), edges: d.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to) && !cut.has(e.id)) };
}

/** Copies nodes and the wires between them. Wires coming in from outside are kept when duplicating. */
export function paste(doc: Doc, nodes: GNode[], edges: GEdge[], dx = 40, dy = 40): [Doc, string[]] {
  const ids = new Map<string, string>();
  let d = doc;
  for (const n of nodes) {
    const id = freshId(d);
    ids.set(n.id, id);
    d = { ...d, nodes: [...d.nodes, { ...structuredClone(n), id, x: n.x + dx, y: n.y + dy }] };
  }
  const have = new Set(doc.nodes.map((n) => n.id));
  for (const e of edges) {
    const to = ids.get(e.to);
    const from = ids.get(e.from) ?? (have.has(e.from) ? e.from : undefined);
    if (to && from) d = { ...d, edges: [...d.edges, { ...e, id: uid() + uid(), from, to }] };
  }
  return [d, [...ids.values()]];
}

// ------------------------------------------------------------------ layout

export const NODE_W = 232;
export function nodeHeight(n: GNode, edges: GEdge[]): number {
  if (n.type === 'note') return n.h ?? 110;
  const def = getDef(n.type);
  if (!def) return 80;
  const shown = Object.entries(def.params).filter(([k, d]) => (!d.when || d.when({ ...defaultParams(def), ...n.params })) && (!d.more || n.expanded || edges.some((e) => e.to === n.id && e.toPort === k)));
  const tall: Record<string, number> = { bars: 86, grid: 120, notes: 130, json: 36, song: 78 };
  const rows = Object.keys(def.inputs).length * 24 + shown.reduce((a, [, d]) => a + (tall[d.kind] ?? 30), 0) + Object.keys(def.outputs).length * 24;
  return 96 + rows;
}
/** Arranges nodes in columns that follow the flow. */
export function tidy(doc: Doc): Doc {
  const depth = new Map<string, number>();
  const real = doc.nodes.filter((n) => n.type !== 'note');
  const into = (id: string) => doc.edges.filter((e) => e.to === id);
  const outOf = (id: string) => doc.edges.filter((e) => e.from === id);
  const visit = (id: string, guard = 0): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (guard > 200) return 0;
    const d = Math.max(-1, ...into(id).map((e) => visit(e.from, guard + 1))) + 1;
    depth.set(id, d);
    return d;
  };
  real.forEach((n) => visit(n.id));
  // Pull sources up against what they feed, so wires stay short.
  for (const n of real.slice().sort((a, b) => depth.get(b.id)! - depth.get(a.id)!)) {
    const next = outOf(n.id).map((e) => depth.get(e.to)!);
    if (next.length) depth.set(n.id, Math.min(...next) - 1);
  }
  const cols = new Map<number, GNode[]>();
  for (const n of real) {
    const d = depth.get(n.id)!;
    cols.set(d, [...(cols.get(d) ?? []), n]);
  }
  const pos = new Map<string, { x: number; y: number }>();
  const mid = (id: string) => pos.get(id)!.y;
  for (const d of [...cols.keys()].sort((a, b) => a - b)) {
    const list = cols.get(d)!;
    const key = new Map(
      list.map((n) => {
        const src = into(n.id).filter((e) => pos.has(e.from));
        return [n.id, src.length ? src.reduce((a, e) => a + mid(e.from), 0) / src.length : n.y] as const;
      }),
    );
    list.sort((a, b) => key.get(a.id)! - key.get(b.id)!);
    const total = list.reduce((a, n) => a + nodeHeight(n, doc.edges) + 36, -36);
    let y = -total / 2;
    for (const n of list) {
      pos.set(n.id, { x: d * (NODE_W + 88), y: Math.round(y) });
      y += nodeHeight(n, doc.edges) + 36;
    }
  }
  const top = Math.min(...[...pos.values()].map((p) => p.y), 0);
  let nx = 0;
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      const p = pos.get(n.id);
      if (p) return { ...n, ...p };
      const placed = { ...n, x: nx, y: top - (n.h ?? 110) - 50 };
      nx += (n.w ?? 260) + 30;
      return placed;
    }),
  };
}

// ------------------------------------------------------------------ variations

/** Knobs variations leave alone: they set how long the piece is or how it is mixed, not how it feels. */
const KEEP = new Set(['len', 'bars', 'columns', 'beatsPerBar', 'vol', 'block', 'w', 'times']);

export interface VaryOptions {
  /** 0 barely different .. 1 very different */ amount: number;
  seeds: boolean;
  numbers: boolean;
  choices: boolean;
}
/** A relative of this document: same graph, some dice rerolled and knobs nudged. Locked nodes stay as they are. */
export function vary(doc: Doc, seed: number, o: VaryOptions): Doc {
  const r = new Rng(seed, 1201);
  const wired = new Set(doc.edges.map((e) => `${e.to}.${e.toPort}`));
  const small = o.amount < 0.6;
  let touched = false;
  const go = (force: boolean): GNode[] =>
    doc.nodes.map((n) => {
      const def = getDef(n.type);
      if (!def || n.locked || n.type === 'note') return n;
      const p = { ...n.params };
      let changed = false;
      const set = (k: string, v: unknown) => {
        p[k] = v;
        changed = touched = true;
      };
      // A small change to an Abundant Music song keeps its main seed and rerolls a few sides of it.
      if (n.type === 'abundant' && small && o.seeds) {
        let s = { ...(p.settings as object) };
        for (const what of REROLL_NAMES) if (r.chance(o.amount * 0.75 + (force ? 0.2 : 0))) s = { ...s, ...rerollSeeds(what, r.int(1, 1e9)) };
        if (Object.keys(s).length !== Object.keys(p.settings ?? {}).length || JSON.stringify(s) !== JSON.stringify(p.settings ?? {})) set('settings', s);
        return changed ? { ...n, params: p } : n;
      }
      for (const [k, d] of Object.entries(def.params)) {
        const roll = r.next();
        const x = r.next();
        const g = r.gauss();
        if (wired.has(`${n.id}.${k}`)) continue;
        const cur = p[k] ?? d.def;
        if (d.kind === 'seed') {
          if (o.seeds && roll < 0.15 + o.amount * 0.85) set(k, 1 + Math.floor(x * 99999));
        } else if (n.type === 'seed' && k === 'value') {
          if (o.seeds && !(small && drivesAbundant(doc, n.id)) && roll < 0.3 + o.amount) set(k, String(1 + Math.floor(x * 999999)));
        } else if ((d.kind === 'float' || d.kind === 'int') && o.numbers && !KEEP.has(k) && !(n.type === 'output' && k !== 'bpm')) {
          if (roll < o.amount * 0.45) {
            const span = (d.max ?? 1) - (d.min ?? 0);
            const near = k === 'bpm' ? 30 : Math.min(span, Math.max(Math.abs(Number(cur)) * 1.5, span * 0.12));
            const v = clamp(Number(cur) + g * near * (0.12 + 0.4 * o.amount), d.min ?? -1e9, d.max ?? 1e9);
            set(k, d.kind === 'int' ? Math.round(v) : Math.round(v * 1000) / 1000);
          }
        } else if (d.kind === 'choice' && o.choices && n.type !== 'output' && !['key', 'step', 'each'].includes(k) && roll < o.amount * 0.18) {
          const v = d.options![Math.floor(x * d.options!.length)];
          set(k, typeof v === 'string' ? v : v[0]);
        } else if (d.kind === 'program' && o.choices && roll < o.amount * 0.3) set(k, clamp(Math.floor(Number(cur) / 8) * 8 + Math.floor(x * 8), 0, 119));
      }
      return changed ? { ...n, params: p } : n;
    });
  let nodes = go(false);
  for (let i = 0; i < 6 && !touched; i++) nodes = go(true);
  return { ...doc, nodes };
}
const drivesAbundant = (doc: Doc, id: string) => doc.edges.some((e) => e.from === id && e.toPort === 'seed' && doc.nodes.find((n) => n.id === e.to)?.type === 'abundant');

/** Splits an Abundant Music node wired straight to Listen into separate parts with their own nodes. */
export function takeApart(doc: Doc, id: string): Doc {
  const am = doc.nodes.find((n) => n.id === id);
  if (!am) return doc;
  let d = doc;
  const targets = doc.edges.filter((e) => e.from === id && e.fromPort === 'all');
  const to = targets[0] ?? { to: doc.nodes.find((n) => n.type === 'output')?.id, toPort: 'tracks' };
  if (!to.to) return doc;
  d = { ...d, edges: d.edges.filter((e) => !targets.includes(e)) };
  const out = d.nodes.find((n) => n.id === to.to)!;
  const parts: [string, string, Record<string, unknown>][] = [
    ['melody', 'echo', { times: 0 }],
    ['inner1', 'loudness', {}],
    ['inner2', 'human', { time: 0, loud: 0 }],
    ['bass', 'transpose', {}],
    ['percussion', 'thin', { chance: 1 }],
  ];
  parts.forEach(([port, type, params], i) => {
    const [nd, n] = addNode(d, port === 'melody' ? 'transpose' : type, am.x + NODE_W + 110, am.y - 260 + i * 250, port === 'melody' ? {} : params);
    const label = getDef('abundant')!.outputs[port].label;
    const named = patchNode(nd, n.id, { title: `${label}: ${getDef(n.type)!.name.toLowerCase()}` });
    d = link(link(named, { from: id, fromPort: port, to: n.id, toPort: 'notes' }), { from: n.id, fromPort: 'out', to: out.id, toPort: to.toPort! });
  });
  return tidy(d);
}

// ------------------------------------------------------------------ saving and sharing

/** Drops anything that equals its default. */
export function slim(doc: Doc): Doc {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      const def = getDef(n.type);
      if (!def) return n;
      return { ...n, params: Object.fromEntries(Object.entries(n.params).filter(([k, v]) => def.params[k] && JSON.stringify(v) !== JSON.stringify(def.params[k].def))) };
    }),
  };
}

/** Checks a document from outside before it is trusted. */
export function readDoc(x: unknown): Doc {
  const d = x as Doc;
  if (!d || typeof d !== 'object' || !Array.isArray(d.nodes) || !Array.isArray(d.edges)) throw new Error('This is not a song made here');
  if (d.nodes.length > 2000 || d.edges.length > 8000) throw new Error('This song is too big to open');
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const nodes = d.nodes
    .filter((n) => n && typeof n.id === 'string' && getDef(n.type))
    .map((n): GNode => ({ id: n.id, type: n.type, x: num(n.x), y: num(n.y), params: n.params && typeof n.params === 'object' ? n.params : {}, ...(n.title ? { title: String(n.title) } : {}), ...(n.bypass ? { bypass: true } : {}), ...(n.locked ? { locked: true } : {}), ...(n.expanded ? { expanded: true } : {}), ...(n.w ? { w: num(n.w) } : {}), ...(n.h ? { h: num(n.h) } : {}) }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = d.edges.filter((e) => e && ids.has(e.from) && ids.has(e.to) && typeof e.fromPort === 'string' && typeof e.toPort === 'string').map((e): GEdge => ({ id: String(e.id ?? uid()), from: e.from, fromPort: e.fromPort, to: e.to, toPort: e.toPort, ...(e.mode === 'fit' || e.mode === 'raw' ? { mode: e.mode } : {}) }));
  return { v: 1, name: String(d.name ?? 'Untitled').slice(0, 200), nodes, edges, mix: d.mix && typeof d.mix === 'object' ? d.mix : {} };
}

/** Bytes as text that is safe in a link. */
export const b64 = {
  to: (u: Uint8Array) => btoa(Array.from(u, (c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  from: (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
};
/** Packs a document into text short enough for a link. */
export function pack(doc: Doc): string {
  const s = slim(doc);
  const index = new Map(s.nodes.map((n, i) => [n.id, i]));
  const flags = (n: GNode) => (n.bypass ? 1 : 0) | (n.locked ? 2 : 0) | (n.expanded ? 4 : 0);
  const small = [1, s.name, s.nodes.map((n) => [n.type, n.x, n.y, n.params, flags(n), n.title ?? 0, n.w ?? 0, n.h ?? 0]), s.edges.map((e) => [index.get(e.from), e.fromPort, index.get(e.to), e.toPort, ...(e.mode ? [e.mode] : [])]), s.mix];
  return b64.to(deflateSync(new TextEncoder().encode(JSON.stringify(small)), { level: 9 }));
}
export function unpack(s: string): Doc {
  const x = JSON.parse(new TextDecoder().decode(inflateSync(b64.from(s)))) as [number, string, [string, number, number, Record<string, unknown>, number, string | 0, number, number][], [number, string, number, string, ('fit' | 'raw')?][], Doc['mix']];
  return readDoc({
    v: 1,
    name: x[1],
    nodes: x[2].map(([type, nx, y, params, f, title, w, h], i) => ({ id: `n${i}`, type, x: nx, y, params, bypass: !!(f & 1), locked: !!(f & 2), expanded: !!(f & 4), title: title || undefined, w: w || undefined, h: h || undefined })),
    edges: x[3].map(([a, ap, b, bp, mode], i) => ({ id: `e${i}`, from: `n${a}`, fromPort: ap, to: `n${b}`, toPort: bp, mode })),
    mix: x[4],
  });
}

/** Numbers a wire can drive on a node, for the "connect to" menu. */
export const openPorts = (type: string) => {
  const def = getDef(type)!;
  return [...Object.entries(def.inputs).map(([k, d]) => ({ port: k, type: d.type, label: d.label })), ...Object.entries(def.params).flatMap(([k, d]) => (paramPort(d) ? [{ port: k, type: paramPort(d)!, label: d.label }] : []))];
};
export { NUMERIC };
