/** Small summaries of what comes out of a node, cheap to send to the page and draw. */
import type { Outputs } from './graph';
import type { Clip, Grid, Harmony, PortType, Rhythm, Timing } from './types';
import { chordName } from './theory';

export type Preview =
  | { type: 'number'; x: number }
  | { type: 'numbers'; xs: number[]; n: number }
  | { type: 'grid'; w: number; h: number; data: Uint8Array }
  | { type: 'rhythm'; hits: number[]; len: number; n: number }
  | { type: 'notes'; notes: number[]; len: number; n: number }
  | { type: 'harmony'; chords: { t: number; name: string }[]; len: number; n: number }
  | { type: 'timing'; bpm: [number, number][]; sections: number }
  | { type: 'settings'; n: number };

export function previewOf(type: PortType, v: unknown): Preview | null {
  if (v === undefined || v === null) return null;
  switch (type) {
    case 'number':
      return { type, x: v as number };
    case 'numbers':
      return { type, xs: (v as number[]).slice(0, 96), n: (v as number[]).length };
    case 'grid': {
      const g = v as Grid;
      return { type, w: g.w, h: g.h, data: Uint8Array.from(g.data, (x) => (x > 0.5 ? 1 : 0)) };
    }
    case 'rhythm': {
      const r = v as Rhythm;
      return { type, len: r.len, n: r.hits.length, hits: r.hits.slice(0, 96).flatMap((h) => [h.t, h.d, h.v]) };
    }
    case 'notes': {
      const c = v as Clip;
      const step = Math.max(1, Math.ceil(c.notes.length / 700));
      const notes: number[] = [];
      for (let i = 0; i < c.notes.length; i += step) notes.push(c.notes[i].t, c.notes[i].d, c.notes[i].p);
      return { type, len: c.len, n: c.notes.length, notes };
    }
    case 'harmony': {
      const h = v as Harmony;
      return { type, len: h.len, n: h.chords.length, chords: h.chords.slice(0, 16).map((c) => ({ t: c.t, name: chordName(c) })) };
    }
    case 'timing': {
      const t = v as Timing;
      return { type, bpm: t.tempo.slice(0, 64).map((x) => [x.t, x.bpm]), sections: t.sections.length };
    }
    default:
      return { type: 'settings', n: Object.keys(v as object).length };
  }
}
export function previewsOf(defs: Record<string, { type: PortType }>, out: Outputs): Record<string, Preview> {
  const r: Record<string, Preview> = {};
  for (const [k, d] of Object.entries(defs)) {
    const p = previewOf(d.type, out[k]);
    if (p) r[k] = p;
  }
  return r;
}
