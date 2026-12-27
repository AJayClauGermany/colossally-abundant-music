/**
 * The document model and its evaluator. A document is a graph of nodes; evaluating it is a pure function,
 * so results are cached by a hash of everything that went into them and only changed branches re-run.
 */
import { hashUnit } from './rng';
import type { Clip, Grid, Harmony, PortType, PortValues, Rhythm, Settings, Song, Timing, Value } from './types';
import { C_MAJOR, clamp } from './theory';

export interface GNode {
  id: string;
  type: string;
  x: number;
  y: number;
  params: Record<string, unknown>;
  title?: string;
  /** Skipped: its first matching input passes straight through. */ bypass?: boolean;
  /** Variations and dice leave it alone. */ locked?: boolean;
  /** Size, for resizable nodes such as notes and frames */ w?: number;
  h?: number;
  /** Show every parameter on the node instead of the main ones. */ expanded?: boolean;
}
export interface GEdge {
  id: string;
  from: string;
  fromPort: string;
  to: string;
  toPort: string;
  /** How a number drives a parameter. fit: spread over the parameter's range. raw: used as it is. */ mode?: 'fit' | 'raw';
}
export interface TrackMix {
  vol?: number;
  pan?: number;
  mute?: boolean;
  solo?: boolean;
  program?: number;
}
export interface Doc {
  v: 1;
  name: string;
  nodes: GNode[];
  edges: GEdge[];
  /** Mixer changes by track id, applied on top of the graph's result. */ mix: Record<string, TrackMix>;
}

export type ParamKind = 'float' | 'int' | 'seed' | 'choice' | 'bool' | 'text' | 'numbers' | 'bars' | 'grid' | 'notes' | 'program' | 'drum' | 'json' | 'song';
export interface ParamDef {
  kind: ParamKind;
  label: string;
  def: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: readonly (string | readonly [value: string | number, label: string])[];
  hint?: string;
  /** Hidden on the node until it is expanded. */ more?: boolean;
  /** Allowed to be blank, meaning "decide for me". */ optional?: boolean;
  /** Only shown when this returns true. */ when?: (p: Record<string, unknown>) => boolean;
  /** Section heading in the inspector. */ group?: string;
  /** Abundant Music property metadata for json params. */ schema?: unknown;
  /** No input socket. */ noPort?: boolean;
  unit?: string;
}
export interface InDef {
  type: PortType;
  label: string;
  multi?: boolean;
  optional?: boolean;
  hint?: string;
}
export interface OutDef {
  type: PortType;
  label: string;
  /** Values run 0..1 (or are seeds), so plugging into a parameter spreads over its range by default. */
  unit?: boolean | ((p: Record<string, any>) => boolean);
}
export type Category = 'numbers' | 'patterns' | 'rhythm' | 'harmony' | 'melody' | 'drums' | 'transform' | 'structure' | 'sound' | 'abundant' | 'notes';

export interface RunContext {
  /** Parameters after wires have been applied. */ p: Record<string, any>;
  /** First connected value for each input, or undefined. */ in: { [K: string]: any };
  /** Every connected value, for multi inputs. */ all: Record<string, any[]>;
}
export interface NodeDef {
  type: string;
  cat: Category;
  name: string;
  /** One plain sentence. */ blurb: string;
  help?: string;
  words?: string;
  params: Record<string, ParamDef>;
  inputs: Record<string, InDef>;
  outputs: Record<string, OutDef>;
  run: (c: RunContext) => Record<string, Value | Song | undefined>;
  /** Input port whose value is passed to an output when bypassed. */ pass?: [string, string];
  /** Not shown in the palette. */ hidden?: boolean;
}

export const NUMERIC: ReadonlySet<ParamKind> = new Set(['float', 'int', 'seed', 'program', 'drum']);
/** Parameters that can be driven by a wire, and what the wire must carry. */
export function paramPort(def: ParamDef): PortType | null {
  if (def.noPort) return null;
  if (NUMERIC.has(def.kind) || def.kind === 'choice' || def.kind === 'bool') return 'number';
  if (def.kind === 'numbers' || def.kind === 'bars') return 'numbers';
  if (def.kind === 'grid') return 'grid';
  return null;
}

const registry = new Map<string, NodeDef>();
export function register(...defs: NodeDef[]) {
  for (const d of defs) {
    if (registry.has(d.type)) throw new Error(`Duplicate node type ${d.type}`);
    registry.set(d.type, d);
  }
}
export const getDef = (type: string): NodeDef | undefined => registry.get(type);
export const allDefs = (): NodeDef[] => [...registry.values()];

export function defaultParams(def: NodeDef): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  for (const [k, d] of Object.entries(def.params)) p[k] = structuredClone(d.def);
  return p;
}

// ---------------------------------------------------------------- conversions

const CONVERT: Partial<Record<PortType, Partial<Record<PortType, (v: any) => Value>>>> = {
  number: { numbers: (v: number) => [v], timing: (v: number): Timing => ({ tempo: [{ t: 0, bpm: clamp(v, 10, 400) }], sections: [], beatsPerBar: 4 }) },
  numbers: { number: (v: number[]) => v[0] ?? 0, grid: (v: number[]): Grid => ({ w: v.length, h: 1, data: v }) },
  grid: { numbers: (g: Grid) => g.data.slice() },
  rhythm: {
    notes: (r: Rhythm): Clip => ({ notes: r.hits.map((h) => ({ t: h.t, d: h.d, p: 60, v: h.v })), len: r.len }),
    numbers: (r: Rhythm) => r.hits.map((h) => h.d),
  },
  notes: {
    rhythm: (c: Clip): Rhythm => {
      const hits = new Map<number, { t: number; d: number; v: number }>();
      for (const n of c.notes) {
        const k = Math.round(n.t * 960);
        const h = hits.get(k);
        if (!h) hits.set(k, { t: n.t, d: n.d, v: n.v });
        else {
          h.d = Math.max(h.d, n.d);
          h.v = Math.max(h.v, n.v);
        }
      }
      return { hits: [...hits.values()].sort((a, b) => a.t - b.t), len: c.len };
    },
    numbers: (c: Clip) => c.notes.map((n) => n.p),
  },
  harmony: { numbers: (h: Harmony) => h.chords.map((c) => 48 + c.tones[0]) },
};
export function canConvert(from: PortType, to: PortType): boolean {
  return from === to || !!CONVERT[from]?.[to];
}
export function convert(v: Value, from: PortType, to: PortType): Value {
  return from === to ? v : CONVERT[from]![to]!(v);
}

export function inputType(def: NodeDef, port: string): PortType | null {
  const i = def.inputs[port];
  if (i) return i.type;
  const p = def.params[port];
  return p ? paramPort(p) : null;
}

const optionValue = (o: string | readonly [string | number, string]) => (typeof o === 'string' ? o : o[0]);

/** Applies a wire's number to a parameter. */
export function driveParam(def: ParamDef, v: number, mode: 'fit' | 'raw'): unknown {
  if (!Number.isFinite(v)) return def.def;
  const unit = () => (v >= 0 && v <= 1 ? v : hashUnit(v));
  switch (def.kind) {
    case 'seed':
      return Number.isInteger(v) ? v : Math.floor(hashUnit(v) * 4294967296);
    case 'bool':
      return mode === 'fit' ? unit() >= 0.5 : v !== 0;
    case 'choice': {
      const n = def.options!.length;
      const i = mode === 'fit' ? Math.min(n - 1, Math.floor(unit() * n)) : ((Math.round(v) % n) + n) % n;
      return optionValue(def.options![i]);
    }
    default: {
      const lo = def.min ?? 0;
      const hi = def.max ?? 1;
      let x = mode === 'fit' ? lo + unit() * (hi - lo) : clamp(v, lo, hi);
      if (def.kind !== 'float') x = Math.round(x);
      return x;
    }
  }
}

function cleanParam(def: ParamDef, v: unknown): unknown {
  if (v === undefined || v === null || v === '') return def.optional ? null : v === '' && def.kind === 'text' ? '' : structuredClone(def.def);
  if (def.kind === 'float' || def.kind === 'int' || def.kind === 'program' || def.kind === 'drum') {
    const n = Number(v);
    if (!Number.isFinite(n)) return def.def;
    const c = clamp(n, def.min ?? -Infinity, def.max ?? Infinity);
    return def.kind === 'float' ? c : Math.round(c);
  }
  if (def.kind === 'choice') return def.options!.some((o) => optionValue(o) === v) ? v : def.def;
  return v;
}

// ---------------------------------------------------------------- evaluation

export type Outputs = Record<string, Value | Song | undefined>;
export interface NodeResult {
  key: string;
  out: Outputs;
  /** Parameters after wires were applied (for showing driven values). */ driven: Record<string, unknown>;
  /** Outputs whose numbers spread over a parameter's range unless told otherwise. */ unit: Record<string, boolean>;
  error?: string;
  ms: number;
}

/** 53-bit string hash (cyrb53). */
export function hashText(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const topDown = (nodes: Map<string, GNode>) => (a: GEdge, b: GEdge) => a.toPort.localeCompare(b.toPort) || nodes.get(a.from)!.y - nodes.get(b.from)!.y || a.from.localeCompare(b.from) || a.fromPort.localeCompare(b.fromPort);
/** The wires into a socket in the order their values arrive. */
export const wiresInto = (doc: Pick<Doc, 'nodes' | 'edges'>, id: string, port: string): GEdge[] => {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  return doc.edges.filter((e) => e.to === id && e.toPort === port && nodes.has(e.from)).sort(topDown(nodes));
};

export class Evaluator {
  private cache = new Map<string, NodeResult>();
  constructor(private maxCache = 400) {}
  clear() {
    this.cache.clear();
  }

  /** Runs every node that `targets` depend on (all nodes when omitted). */
  run(doc: Pick<Doc, 'nodes' | 'edges'>, targets?: string[], tweak?: { /** Pretends one node gave something else */ id: string; how: (port: string, v: Value) => Value }): Map<string, NodeResult> {
    const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
    const into = new Map<string, GEdge[]>();
    for (const e of doc.edges) {
      if (!nodes.has(e.from) || !nodes.has(e.to)) continue;
      const l = into.get(e.to);
      if (l) l.push(e);
      else into.set(e.to, [e]);
    }
    const done = new Map<string, NodeResult>();
    const visiting = new Set<string>();
    const visit = (id: string): NodeResult => {
      const ready = done.get(id);
      if (ready) return ready;
      if (visiting.has(id)) return { key: 'loop', out: {}, driven: {}, unit: {}, error: 'This wire makes a loop', ms: 0 };
      visiting.add(id);
      let r = this.evalNode(nodes.get(id)!, into.get(id) ?? [], nodes, visit);
      if (tweak?.id === id) r = { ...r, key: `${r.key}~`, out: Object.fromEntries(Object.entries(r.out).map(([k, v]) => [k, v === undefined ? v : tweak.how(k, v as Value)])) };
      visiting.delete(id);
      done.set(id, r);
      return r;
    };
    for (const id of targets ?? nodes.keys()) if (nodes.has(id)) visit(id);
    return done;
  }

  private evalNode(node: GNode, edges: GEdge[], nodes: Map<string, GNode>, visit: (id: string) => NodeResult): NodeResult {
    const def = getDef(node.type);
    if (!def) return { key: 'unknown', out: {}, driven: {}, unit: {}, error: `Unknown node "${node.type}"`, ms: 0 };
    const p: Record<string, unknown> = {};
    for (const [k, d] of Object.entries(def.params)) p[k] = cleanParam(d, node.params[k]);

    const all: Record<string, unknown[]> = {};
    const driven: Record<string, unknown> = {};
    let key = `${node.type}|${node.bypass ? 'b' : ''}`;
    let upstreamError = '';
    // A stable order makes multi inputs independent of the order wires were drawn in.
    const sorted = edges.slice().sort(topDown(nodes));
    for (const e of sorted) {
      const src = visit(e.from);
      const sdef = getDef(nodes.get(e.from)!.type);
      const out = sdef?.outputs[e.fromPort];
      const want = inputType(def, e.toPort);
      if (!out || !want || !canConvert(out.type, want)) continue;
      if (src.error && !upstreamError) upstreamError = src.error;
      const raw = src.out[e.fromPort] as Value | undefined;
      if (raw === undefined) continue;
      const v = convert(raw, out.type, want);
      const pd = def.params[e.toPort];
      if (pd) {
        const val = want === 'number' ? driveParam(pd, v as number, e.mode ?? (src.unit[e.fromPort] ? 'fit' : 'raw')) : v;
        p[e.toPort] = val;
        driven[e.toPort] = val;
        key += `|${e.toPort}=${src.key}.${e.fromPort}.${e.mode ?? ''}`;
      } else {
        (all[e.toPort] ??= []).push(v);
        key += `|${e.toPort}<${src.key}.${e.fromPort}`;
      }
    }
    const own: Record<string, unknown> = {};
    for (const k in p) if (!(k in driven)) own[k] = p[k];
    key = hashText(key + JSON.stringify(own));

    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const inputs: Record<string, unknown> = {};
    const unit: Record<string, boolean> = {};
    for (const [k, o] of Object.entries(def.outputs)) unit[k] = typeof o.unit === 'function' ? o.unit(p) : !!o.unit;
    for (const k in all) inputs[k] = all[k][0];
    const start = performance.now();
    let result: NodeResult;
    const missing = Object.entries(def.inputs).find(([k, d]) => !d.optional && !all[k]?.length);
    if (node.bypass && def.pass) {
      const [from, to] = def.pass;
      result = { key, out: inputs[from] === undefined ? {} : { [to]: inputs[from] as Value }, driven, unit, ms: 0 };
    } else if (missing) {
      result = { key, out: {}, driven, unit, error: upstreamError ? 'Waiting for a node before this one' : `Connect something to “${missing[1].label}”`, ms: 0 };
    } else {
      try {
        const out = def.run({ p, in: inputs, all: all as Record<string, any[]> });
        result = { key, out, driven, unit, ms: performance.now() - start };
      } catch (err) {
        result = { key, out: {}, driven, unit, error: err instanceof Error ? err.message : String(err), ms: performance.now() - start };
      }
    }
    this.cache.set(key, result);
    if (this.cache.size > this.maxCache) this.cache.delete(this.cache.keys().next().value!);
    return result;
  }
}

/** Would adding this wire create a cycle? */
export function wouldLoop(doc: Pick<Doc, 'edges'>, from: string, to: string): boolean {
  if (from === to) return true;
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const e of doc.edges) if (e.from === id) stack.push(e.to);
  }
  return false;
}

export const EMPTY_HARMONY: Harmony = { chords: [C_MAJOR], len: 4 };
export type { PortValues, Settings };
