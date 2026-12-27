/** Follows music through the graph: which nodes a part came from, and which parts a node reaches. */
import { family } from './compare';
import { getDef, inputType, wiresInto, type Doc, type Evaluator, type NodeResult } from './graph';
import type { Clip, Grid, Harmony, PortType, Rhythm, Song, Timing, Track, Value, Voice } from './types';
import { mod } from './theory';

type Graph = Pick<Doc, 'nodes' | 'edges'>;

/** For every track, the nodes its notes went through, from the first that made them to the last before Listen. */
export function makersOf(doc: Graph, res: Map<string, NodeResult>, listen: string): string[][] {
  const song = res.get(listen)?.out.song as unknown as Song | undefined;
  if (!song) return [];
  const type = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const clip = (id: string, port: string) => res.get(id)?.out[port] as Clip | undefined;
  const wires = wiresInto(doc, listen, 'tracks').filter((w) => res.get(w.from)?.out[w.fromPort] !== undefined);
  const has = (c: Clip | undefined, v: Pick<Voice, 'name' | 'program'>) => !!c?.voices?.some((x) => x.name === v.name && x.program === v.program);
  const made = (t: Track): string[] => {
    let e = t.from === undefined ? undefined : wires[t.from];
    // Listen numbers parts that share a name, so the voice is looked up as it was before.
    const names = e ? (clip(e.from, e.fromPort)?.voices ?? []).filter((v) => v.program === t.program && (t.name === v.name || t.name.replace(/ \d+$/, '') === v.name)) : [];
    const voice = names[0];
    const ids: string[] = [];
    while (e && !ids.includes(e.from)) {
      const id: string = e.from;
      ids.unshift(id);
      const def = getDef(type.get(id) ?? '');
      const into = def ? Object.keys(def.inputs).flatMap((p) => (inputType(def, p) === 'notes' ? wiresInto(doc, id, p) : [])) : [];
      // Where several parts come in, the one with the same voice is the one to follow. If none has it, the part was made here.
      e = into.length < 2 ? into[0] : voice && into.find((w) => has(clip(w.from, w.fromPort), voice));
    }
    return ids;
  };
  return song.tracks.map(made);
}

/** A small push, big enough to be noticed further down. */
const nudge: { [K in PortType]?: (v: any) => Value } = {
  number: (v: number) => (Number.isInteger(v) ? v + 1 : v < 0.5 ? v + 0.31 : v - 0.31),
  numbers: (v: number[]) => v.map((x, i) => (Number.isInteger(x) ? x + 1 + (i % 3) : x < 0.5 ? x + 0.31 : x - 0.31)),
  grid: (g: Grid) => ({ ...g, data: g.data.map((x) => (x > 0.5 ? 0 : 1)) }),
  rhythm: (r: Rhythm) => ({ ...r, hits: r.hits.map((h) => ({ ...h, t: mod(h.t + 0.25, r.len) })).sort((a, b) => a.t - b.t) }),
  notes: (c: Clip) => ({ ...c, notes: c.notes.map((n) => ({ ...n, p: n.p > 64 ? n.p - 1 : n.p + 1, v: n.v * 0.9 })) }),
  harmony: (h: Harmony) => ({ ...h, chords: h.chords.map((c) => ({ ...c, key: mod(c.key + 1, 12), tones: c.tones.map((x) => mod(x + 1, 12)), bass: mod(c.bass + 1, 12) })) }),
};
const print = (ts: Track[]) => JSON.stringify(ts.map((t) => [t.program, t.vol, t.auto ?? 0, t.notes.map((n) => [Math.round(n.t * 96), Math.round(n.d * 96), n.p, Math.round(n.v * 100)])]));

/** Which parts of the song would sound different if this node did something else. Found by trying it. */
export function reach(doc: Graph, ev: Evaluator, id: string): { parts: string[]; tempo: boolean } {
  const out = doc.nodes.find((n) => n.type === 'output');
  const def = getDef(doc.nodes.find((n) => n.id === id)?.type ?? '');
  if (!out || !def || id === out.id) return { parts: [], tempo: false };
  const song = (tweak?: Parameters<Evaluator['run']>[2]) => ev.run(doc, [out.id], tweak).get(out.id)?.out.song as unknown as Song | undefined;
  const was = song();
  const now = song({ id, how: (port, v) => nudge[def.outputs[port]?.type]?.(v) ?? v });
  if (!was) return { parts: [], tempo: false };
  const group = (s?: Song) => {
    const m = new Map<string, Track[]>();
    for (const t of s?.tracks ?? []) m.set(family(t), [...(m.get(family(t)) ?? []), t]);
    return m;
  };
  const [a, b] = [group(was), group(now)];
  const speed = (t?: Timing) => JSON.stringify(t?.tempo);
  // Timing cannot be nudged without breaking sections apart, but its wire says all there is to know.
  const timed = doc.edges.some((e) => e.from === id && e.to === out.id && e.toPort === 'timing');
  return { parts: [...a].filter(([k, ts]) => !b.has(k) || print(ts) !== print(b.get(k)!)).map(([k]) => k), tempo: timed || (!!now && speed(was.timing) !== speed(now.timing)) };
}
