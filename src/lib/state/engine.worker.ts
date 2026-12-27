/** Runs the graph away from the page, so dragging a slider never stutters. */
import '../core/nodes';
import { Evaluator, getDef, type Doc, type GNode } from '../core/graph';
import { abundantMidi } from '../core/abundant/engine';
import { harmonySettings, mergeSettings } from '../core/abundant/settings';
import { tryOptions } from '../core/options';
import { forget, provide } from '../core/songs';
import { previewsOf, type Preview } from '../core/preview';
import { makersOf, reach } from '../core/trace';
import { buildSong } from '../core/nodes/sound';
import { voice } from '../core/nodes/kit';
import type { Clip, Harmony, PortType, Song, Timing } from '../core/types';

export interface NodeInfo {
  key: string;
  error?: string;
  ms: number;
  driven: Record<string, unknown>;
  /** Only sent when it changed. */ previews?: Record<string, Preview>;
}
export type Request =
  | { id: number; op: 'eval'; doc: Pick<Doc, 'nodes' | 'edges'> }
  | { id: number; op: 'listen'; doc: Pick<Doc, 'nodes' | 'edges'>; node: string; port?: string }
  | { id: number; op: 'options'; doc: Pick<Doc, 'nodes' | 'edges'>; node: string; key: string }
  | { id: number; op: 'reach'; doc: Pick<Doc, 'nodes' | 'edges'>; node: string }
  | { id: number; op: 'files'; files: Record<string, string> }
  | { id: number; op: 'song'; doc: Pick<Doc, 'nodes' | 'edges'> }
  | { id: number; op: 'original'; doc: Pick<Doc, 'nodes' | 'edges'>; node: string };
export type Reply = { id: number; error?: string; nodes?: Record<string, NodeInfo>; song?: Song | null; songKey?: string; options?: (Preview | null)[]; /** For every track, the nodes it went through */ makers?: string[][]; reach?: { parts: string[]; tempo: boolean }; midi?: Uint8Array };

const ev = new Evaluator();
const sent = new Map<string, string>();

const outputOf = (nodes: GNode[]) => nodes.find((n) => n.type === 'output');

/** Makes a playable song out of whatever a single node produces. */
function listen(req: Extract<Request, { op: 'listen' }>): Song {
  const node = req.doc.nodes.find((n) => n.id === req.node)!;
  const def = getDef(node.type)!;
  const run = (nodes: GNode[], edges: Doc['edges'], id: string) => {
    const r = ev.run({ nodes, edges }, [id]).get(id)!;
    if (r.error) throw new Error(r.error);
    return r.out;
  };
  if (node.type === 'output') return run(req.doc.nodes, req.doc.edges, node.id).song as unknown as Song;
  const port = req.port ?? Object.keys(def.outputs)[0];
  const type: PortType = def.outputs[port].type;
  const main = outputOf(req.doc.nodes);
  let timing: Timing[] = [];
  let bpm = 100;
  if (main) {
    const t = req.doc.edges.find((e) => e.to === main.id && e.toPort === 'timing');
    const got = t && ev.run(req.doc, [t.from]).get(t.from)?.out[t.fromPort];
    if (got) timing = [got as Timing];
    bpm = Number(main.params.bpm ?? 100);
  }
  // Anything that is not notes yet is passed through a simple player node.
  const via: Partial<Record<PortType, [string, string, Record<string, unknown>]>> = {
    numbers: ['playnumbers', 'x', { step: 0.5 }],
    number: ['playnumbers', 'x', {}],
    rhythm: ['drumhit', 'r', { drum: 76 }],
    grid: ['gridnotes', 'grid', {}],
    harmony: ['playchords', 'h', { size: 4 }],
  };
  let clip: Clip;
  let harmony: Harmony | undefined;
  if (type === 'notes') clip = run(req.doc.nodes, req.doc.edges, node.id)[port] as Clip;
  else {
    const v = via[type];
    if (!v) throw new Error('This node has nothing to hear');
    const out = run([...req.doc.nodes, { id: '§', type: v[0], x: 0, y: 0, params: v[2] }], [...req.doc.edges, { id: '§', from: node.id, fromPort: port, to: '§', toPort: v[1] }], '§');
    clip = out.out as Clip;
    if (type === 'harmony') harmony = ev.run(req.doc, [node.id]).get(node.id)!.out[port] as Harmony;
  }
  if (!clip.voices) clip = { ...clip, voices: [voice(def.name, 0)] };
  return buildSong([clip], timing, harmony, { bpm, room: 0.4, loop: false });
}

self.onmessage = (e: MessageEvent<Request>) => {
  const req = e.data;
  const reply = (r: Omit<Reply, 'id'>) => (self as unknown as Worker).postMessage({ id: req.id, ...r });
  try {
    if (req.op === 'files') {
      for (const [id, packed] of Object.entries(req.files)) provide(id, packed);
      // Whatever was missing a file may work now.
      forget();
      ev.clear();
      sent.clear();
      reply({});
    } else if (req.op === 'eval') {
      const res = ev.run(req.doc);
      // Forget deleted nodes, so undoing the deletion sends their previews again.
      const here = new Set(req.doc.nodes.map((n) => n.id));
      for (const id of sent.keys()) if (id !== 'song' && !here.has(id)) sent.delete(id);
      const nodes: Record<string, NodeInfo> = {};
      for (const n of req.doc.nodes) {
        const r = res.get(n.id)!;
        const fresh = sent.get(n.id) !== r.key;
        nodes[n.id] = { key: r.key, error: r.error, ms: r.ms, driven: r.driven, ...(fresh ? { previews: previewsOf(getDef(n.type)?.outputs ?? {}, r.out) } : {}) };
        sent.set(n.id, r.key);
      }
      const out = outputOf(req.doc.nodes);
      const r = out && res.get(out.id);
      const known = r && sent.get('song') === r.key;
      if (r) sent.set('song', r.key);
      reply({ nodes, makers: out ? makersOf(req.doc, res, out.id) : [], songKey: r?.key ?? '', ...(known ? {} : { song: ((r?.out.song as unknown as Song) ?? null) as Song | null }) });
    } else if (req.op === 'reach') reply({ reach: reach(req.doc, ev, req.node) });
    else if (req.op === 'options') reply({ options: tryOptions(req.doc, req.node, req.key) });
    else if (req.op === 'listen') reply({ song: listen(req) });
    else if (req.op === 'song') {
      const out = outputOf(req.doc.nodes);
      const r = out && ev.run(req.doc, [out.id]).get(out.id);
      if (!r || r.error) throw new Error(r?.error ?? 'There is no Listen node');
      reply({ song: r.out.song as unknown as Song });
    } else {
      const n = req.doc.nodes.find((x) => x.id === req.node)!;
      const from = (port: string) => req.doc.edges.filter((x) => x.to === n.id && x.toPort === port).map((x) => ev.run(req.doc, [x.from]).get(x.from)?.out[x.fromPort]);
      const seed = ev.run(req.doc, [n.id]).get(n.id)!.driven.seed ?? n.params.seed ?? 12345;
      const [h] = from('h');
      const settings = mergeSettings([(n.params.settings as object) ?? {}, ...(from('settings') as object[]), ...(h ? [harmonySettings(h as Harmony)] : [])] as never);
      const midi = abundantMidi(Number(seed), settings);
      reply({ midi });
    }
  } catch (err) {
    reply({ error: err instanceof Error ? err.message : String(err) });
  }
};
