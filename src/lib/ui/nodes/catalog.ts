import { allDefs, canConvert, inputType, paramPort, type Category, type NodeDef } from '../../core/graph';
import type { PortType } from '../../core/types';

export const CATEGORIES: { id: Category; name: string; tint: PortType }[] = [
  { id: 'numbers', name: 'Numbers', tint: 'numbers' },
  { id: 'patterns', name: 'Patterns', tint: 'grid' },
  { id: 'rhythm', name: 'Rhythm', tint: 'rhythm' },
  { id: 'harmony', name: 'Chords', tint: 'harmony' },
  { id: 'melody', name: 'Melody and bass', tint: 'notes' },
  { id: 'drums', name: 'Drums', tint: 'rhythm' },
  { id: 'transform', name: 'Change notes', tint: 'notes' },
  { id: 'structure', name: 'Song form', tint: 'timing' },
  { id: 'sound', name: 'Sound', tint: 'number' },
  { id: 'abundant', name: 'Abundant Music', tint: 'settings' },
  { id: 'notes', name: 'Notes to self', tint: 'timing' },
];

export interface Loose {
  node: string;
  port: string;
  type: PortType;
  /** Which end is still loose */ needs: 'input' | 'output';
}
/** Best socket on a node for a loose cable, with a score so natural partners come first. */
export function fitFor(def: NodeDef, l: Loose): { port: string; score: number } | null {
  let best: { port: string; score: number } | null = null;
  const offer = (port: string, score: number) => {
    if (!best || score > best.score) best = { port, score };
  };
  if (l.needs === 'input') {
    for (const [k, d] of Object.entries(def.inputs)) if (canConvert(l.type, d.type)) offer(k, (d.type === l.type ? 10 : 4) + (d.optional ? 0 : 3));
    for (const [k, d] of Object.entries(def.params)) {
      const t = paramPort(d) && inputType(def, k);
      if (t && canConvert(l.type, t)) offer(k, (t === l.type ? 5 : 1) + (d.kind === 'seed' ? 2 : 0) - (d.more ? 2 : 0));
    }
  } else for (const [k, d] of Object.entries(def.outputs)) if (canConvert(d.type, l.type)) offer(k, d.type === l.type ? 10 : 3);
  return best;
}

export function search(q: string, loose?: Loose | null): { def: NodeDef; port?: string }[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const res: { def: NodeDef; port?: string; score: number }[] = [];
  for (const def of allDefs()) {
    if (def.hidden) continue;
    const fit = loose ? fitFor(def, loose) : null;
    if (loose && !fit) continue;
    let score = fit?.score ?? 0;
    const name = def.name.toLowerCase();
    const blurb = def.blurb.toLowerCase();
    // Earlier keywords describe a node best.
    const tags = (def.words ?? '').split(' ');
    let ok = true;
    for (const w of words) {
      if (name.startsWith(w)) score += 30;
      else if (name.includes(w)) score += 20;
      else if (tags.some((t) => t.startsWith(w))) score += 16 - Math.min(6, tags.findIndex((t) => t.startsWith(w)));
      else if (blurb.split(/[^\p{L}\p{N}]+/u).some((t) => t.startsWith(w))) score += 8;
      else if (blurb.includes(w)) score += 3;
      else ok = false;
    }
    if (ok) res.push({ def, port: fit?.port, score });
  }
  return res.sort((a, b) => b.score - a.score);
}
