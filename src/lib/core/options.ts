/** Works out what each option of a list would do to a node, without changing anything. */
import { Evaluator, getDef, type Doc } from './graph';
import { previewOf, type Preview } from './preview';
import type { Clip, PortType, Value } from './types';

const ev = new Evaluator(120);

/** The same preview, cut to its first `span` beats. */
function cut(p: Preview, span: number): Preview {
  if (p.type === 'notes') {
    const notes: number[] = [];
    for (let i = 0; i < p.notes.length; i += 3) if (p.notes[i] < span - 1e-6) notes.push(p.notes[i], Math.min(p.notes[i + 1], span - p.notes[i]), p.notes[i + 2]);
    return { ...p, notes, len: span };
  }
  if (p.type === 'rhythm') {
    const hits: number[] = [];
    for (let i = 0; i < p.hits.length; i += 3) if (p.hits[i] < span - 1e-6) hits.push(p.hits[i], Math.min(p.hits[i + 1], span - p.hits[i]), p.hits[i + 2]);
    return { ...p, hits, len: span };
  }
  return p;
}
/** Drum numbers are scattered, so each drum gets the next free row instead: kick at the bottom, cymbals on top. */
function rows(p: Preview | null): Preview | null {
  if (p?.type !== 'notes') return p;
  const drums = [...new Set(p.notes.filter((_, i) => i % 3 === 2))].sort((a, b) => a - b);
  return { ...p, notes: p.notes.map((x, i) => (i % 3 === 2 ? 1 + 2 * drums.indexOf(x) : i % 3 === 1 ? Math.min(x, 0.2) : x)) };
}
const count = (p: Preview | null) => (p?.type === 'notes' ? p.notes.length / 3 : p?.type === 'rhythm' ? p.hits.length / 3 : 0);
const different = (list: (Preview | null)[]) => new Set(list.map((p) => JSON.stringify(p && ('notes' in p ? p.notes : 'hits' in p ? p.hits : p)))).size;

/** One small picture per option. Shows the shortest stretch in which the options can be told apart. */
export function tryOptions(doc: Pick<Doc, 'nodes' | 'edges'>, id: string, key: string): (Preview | null)[] {
  const node = doc.nodes.find((n) => n.id === id);
  const def = node && getDef(node.type);
  const list = def?.params[key]?.options;
  if (!def || !list) return [];
  const [port, out] = Object.entries(def.outputs)[0] ?? [];
  if (!port || !out || ['settings', 'timing'].includes(out.type)) return list.map(() => null);
  const all = list.map((o) => {
    const value = typeof o === 'string' ? o : o[0];
    const nodes = doc.nodes.map((n) => (n.id === id ? { ...n, bypass: false, params: { ...n.params, [key]: value } } : n));
    const r = ev.run({ nodes, edges: doc.edges }, [id]).get(id)!;
    if (r.error) return null;
    const made = r.out[port] as Value;
    const p = previewOf(out.type as PortType, made);
    return (made as Clip).voices?.length && (made as Clip).voices!.every((v) => v.drums) ? rows(p) : p;
  });
  const lens = all.flatMap((p) => (p && (p.type === 'notes' || p.type === 'rhythm') ? [p.len] : []));
  if (!lens.length) return all;
  const longest = Math.max(...lens);
  const best = different(all);
  let shown = all.map((p) => p && cut(p, longest));
  for (const span of [4, 8, 16, 32, 64]) {
    if (span >= longest) break;
    const tried = all.map((p) => p && cut(p, span));
    if (different(tried) >= best && tried.reduce((a, p) => a + count(p), 0) >= 5 * tried.length) {
      shown = tried;
      break;
    }
  }
  return shown;
}
