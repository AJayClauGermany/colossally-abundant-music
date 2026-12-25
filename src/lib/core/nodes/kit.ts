/** Helpers shared by node definitions. */
import type { NodeDef, OutDef, ParamDef } from '../graph';
import { mod } from '../theory';
import type { Clip, Harmony, Note, Rhythm, Voice } from '../types';

type Extra = Partial<ParamDef>;
export const float = (label: string, def: number, min: number, max: number, x: Extra = {}): ParamDef => ({ kind: 'float', label, def, min, max, ...x });
export const int = (label: string, def: number, min: number, max: number, x: Extra = {}): ParamDef => ({ kind: 'int', label, def, min, max, ...x });
export const pct = (label: string, def: number, x: Extra = {}): ParamDef => ({ kind: 'float', label, def, min: 0, max: 1, unit: '%', ...x });
export const seed = (label = 'Seed', def = 1, x: Extra = {}): ParamDef => ({ kind: 'seed', label, def, hint: 'Same seed, same result. Roll it to hear another one.', ...x });
export const choice = (label: string, def: string | number, options: NonNullable<ParamDef['options']>, x: Extra = {}): ParamDef => ({ kind: 'choice', label, def, options, ...x });
export const bool = (label: string, def: boolean, x: Extra = {}): ParamDef => ({ kind: 'bool', label, def, ...x });
export const text = (label: string, def: string, x: Extra = {}): ParamDef => ({ kind: 'text', label, def, ...x });
export const list = (label: string, def: number[], x: Extra = {}): ParamDef => ({ kind: 'numbers', label, def, ...x });
export const pitch = (label: string, def: number, x: Extra = {}): ParamDef => ({ kind: 'int', label, def, min: 21, max: 108, unit: 'pitch', ...x });
export const sound = (def: number, x: Extra = {}): ParamDef => ({ kind: 'program', label: 'Sound', def, min: 0, max: 127, noPort: false, ...x });
export const beatsPerBar: ParamDef = int('Beats per bar', 4, 2, 12, { more: true });

export const out = (type: OutDef['type'], label: string, unit?: OutDef['unit']): OutDef => ({ type, label, unit });
export const node = (d: NodeDef): NodeDef => d;

export const MAX_NOTES = 24000;
export const MAX_LEN = 8192;

export function voice(name: string, program: number, x: Partial<Voice> = {}): Voice {
  return { name, program, vol: 0.8, pan: 0.5, reverb: 0.25, chorus: 0, ...x };
}

export const byTime = (a: { t: number }, b: { t: number }) => a.t - b.t;

export function finish(notes: Note[], len: number, voices?: Voice[]): Clip {
  if (notes.length > MAX_NOTES) throw new Error(`That makes ${notes.length.toLocaleString()} notes, which is more than the ${MAX_NOTES.toLocaleString()} this app can play. Try fewer bars or a sparser rhythm.`);
  notes.sort((a, b) => a.t - b.t || a.p - b.p);
  return { notes, len: Math.min(len, MAX_LEN), ...(voices ? { voices } : {}) };
}

/** Repeats a clip until it covers `len` beats, and cuts off what sticks out. */
export function fitClip(c: Clip, len: number): Clip {
  if (Math.abs(c.len - len) < 1e-6 || c.len <= 0) return { ...c, len };
  const notes: Note[] = [];
  for (let o = 0; o < len - 1e-6; o += c.len) {
    for (const n of c.notes) {
      const t = o + n.t;
      if (t >= len - 1e-6) break;
      notes.push({ ...n, t, d: Math.min(n.d, len - t) });
    }
    if (notes.length > MAX_NOTES) break;
  }
  const voices = c.voices?.map((v) => {
    if (!v.auto || !Object.keys(v.auto).length) return v;
    const auto: Voice['auto'] = {};
    for (const [k, pts] of Object.entries(v.auto) as [keyof NonNullable<Voice['auto']>, [number, number][]][]) {
      const r: [number, number][] = [];
      for (let o = 0; o < len - 1e-6; o += c.len) for (const [t, x] of pts) if (o + t < len) r.push([o + t, x]);
      auto[k] = r;
    }
    return { ...v, auto };
  });
  return { notes, len, ...(voices ? { voices } : {}) };
}

export function fitRhythm(r: Rhythm, len: number): Rhythm {
  if (Math.abs(r.len - len) < 1e-6 || r.len <= 0) return { ...r, len };
  const hits = [];
  for (let o = 0; o < len - 1e-6; o += r.len) for (const h of r.hits) if (o + h.t < len - 1e-6) hits.push({ ...h, t: o + h.t, d: Math.min(h.d, len - o - h.t) });
  return { hits, len };
}

const PLAIN = voice('Part', 0);
/** Lays clips on top of each other, keeping each one's sounds. */
export function mergeClips(clips: Clip[], len = Math.max(0, ...clips.map((c) => c.len))): Clip {
  const notes: Note[] = [];
  const voices: Voice[] = [];
  for (const c of clips) {
    const base = voices.length;
    voices.push(...(c.voices?.length ? c.voices : [PLAIN]));
    for (const n of c.notes) notes.push({ ...n, i: base + (n.i ?? 0) });
  }
  return finish(notes, len, voices);
}

/** The musical length to use: explicit bars, else whatever is plugged in, else a default. */
export const lengthFrom = (h: Harmony | undefined, r: Rhythm | undefined, fallback: number) => h?.len ?? r?.len ?? fallback;

/** Keeps a pitch inside [lo, hi] by octaves where possible. */
export function foldPitch(p: number, lo: number, hi: number): number {
  let q = p;
  while (q < lo) q += 12;
  while (q > hi) q -= 12;
  return q < lo ? (lo - q < q + 12 - hi ? q : q + 12) : q;
}

export const at = <T>(xs: readonly T[], i: number): T => xs[mod(i, xs.length)];
