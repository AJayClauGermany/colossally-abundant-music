/** Says, part by part, what is different between two versions of a song. This is what turns a knob into a lesson. */
import type { Song, Track } from './types';

export type Kind = 'same' | 'little' | 'some' | 'lots' | 'new' | 'gone';
export interface PartChange {
  /** What people call it: Melody, Drums, Tempo… */ name: string;
  kind: Kind;
  /** Share of the notes that are different, 0..1 */ share: number;
  /** Position in the song's track list, for its colour */ track?: number;
  detail?: string;
}
export interface Comparison {
  parts: PartChange[];
  /** Everything that is not a part: tempo, chords, sections, sounds. Only what changed. */ facts: { name: string; was: string; now: string }[];
  /** How much changes in each slice of the song, 0..1 */ where: number[];
  /** First beat that sounds different */ first: number;
  /** Nothing you could hear is different */ same: boolean;
}

const SLICES = 64;
const key = (n: { t: number; d: number; p: number }, drums?: boolean) => `${Math.round(n.t * 96)}.${n.p}${drums ? '' : `.${Math.round(n.d * 24)}`}`;

/** Counts notes that exist in one version and not the other. */
function noteDiff(a: Track[], b: Track[], hit: (t: number) => void): number {
  const left = new Map<string, number>();
  let total = 0;
  let same = 0;
  for (const x of a) for (const n of x.notes) {
    const k = key(n, x.drums);
    left.set(k, (left.get(k) ?? 0) + 1);
    total++;
  }
  let other = 0;
  for (const x of b) for (const n of x.notes) {
    other++;
    const k = key(n, x.drums);
    const c = left.get(k) ?? 0;
    if (c) {
      left.set(k, c - 1);
      same++;
    } else hit(n.t);
  }
  for (const [k, c] of left) if (c) hit(parseInt(k, 10) / 96);
  const most = Math.max(total, other);
  return most ? 1 - same / most : 0;
}
const grade = (x: number): Kind => (x < 0.0005 ? 'same' : x < 0.12 ? 'little' : x < 0.5 ? 'some' : 'lots');

/** "Melody A" and "Melody B" are the same part as far as listeners care. */
export const family = (t: Track) => (t.drums ? 'Drums' : t.name.replace(/ [A-C]$/, ''));
function families(s: Song): Map<string, { tracks: Track[]; at: number }> {
  const r = new Map<string, { tracks: Track[]; at: number }>();
  s.tracks.forEach((t, i) => {
    const f = family(t);
    const e = r.get(f);
    if (e) e.tracks.push(t);
    else r.set(f, { tracks: [t], at: i });
  });
  return r;
}
const tempoOf = (s: Song) => {
  const v = s.timing.tempo.map((x) => x.bpm);
  const lo = Math.round(Math.min(...v));
  const hi = Math.round(Math.max(...v));
  return lo === hi ? `${lo} bpm` : `${lo} to ${hi} bpm`;
};
const seconds = (s: Song) => {
  let sec = 0;
  const t = s.timing.tempo;
  t.forEach((x, i) => {
    const from = i ? x.t : 0;
    const to = Math.min(s.len, t[i + 1]?.t ?? s.len);
    if (to > from) sec += ((to - from) * 60) / x.bpm;
  });
  return sec;
};
const clock = (x: number) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, '0')}`;

export function compare(a: Song, b: Song): Comparison {
  const len = Math.max(a.len, b.len, 1);
  const where = new Array<number>(SLICES).fill(0);
  let first = Infinity;
  const hit = (t: number) => {
    where[Math.min(SLICES - 1, Math.max(0, Math.floor((t / len) * SLICES)))]++;
    first = Math.min(first, t);
  };
  const A = families(a);
  const B = families(b);
  const parts: PartChange[] = [];
  const facts: Comparison['facts'] = [];
  const fact = (name: string, was: string, now: string) => was !== now && facts.push({ name, was, now });
  for (const [name, y] of B) {
    const x = A.get(name);
    if (!x) {
      for (const t of y.tracks) for (const n of t.notes) hit(n.t);
      parts.push({ name, kind: 'new', share: 1, track: y.at });
      continue;
    }
    const share = noteDiff(x.tracks, y.tracks, hit);
    parts.push({ name, kind: grade(share), share, track: y.at });
  }
  for (const [name, x] of A) if (!B.has(name)) {
    for (const t of x.tracks) for (const n of t.notes) hit(n.t);
    parts.push({ name, kind: 'gone', share: 1 });
  }
  fact('Tempo', tempoOf(a), tempoOf(b));
  if (!facts.length && JSON.stringify(a.timing.tempo) !== JSON.stringify(b.timing.tempo)) facts.push({ name: 'Tempo', was: '', now: 'speeds up and slows down at other moments' });
  fact('Length', clock(seconds(a)), clock(seconds(b)));
  fact('Beats per bar', String(a.timing.beatsPerBar), String(b.timing.beatsPerBar));
  const form = (s: Song) => s.timing.sections.map((x) => x.name).join(', ');
  if (form(a) !== form(b)) facts.push({ name: 'Sections', was: form(a) || 'none', now: form(b) || 'none' });
  const chords = (s: Song) => s.harmony?.chords.map((c) => `${Math.round(c.t * 24)}:${c.tones.join()}`) ?? [];
  const ca = new Set(chords(a));
  const cb = chords(b);
  if (cb.length || ca.size) {
    const kept = cb.filter((c) => ca.has(c)).length;
    const share = 1 - kept / Math.max(cb.length, ca.size);
    if (share > 0.0005) facts.push({ name: 'Chords', was: '', now: share > 0.5 ? 'mostly different' : share > 0.12 ? 'partly different' : 'a few different' });
  }
  const sounds = (s: Map<string, { tracks: Track[] }>) => [...s].filter(([n]) => A.has(n) && B.has(n)).map(([n, f]) => `${n}:${[...new Set(f.tracks.map((t) => (t.drums ? 'drums' : t.program)))].join()}`);
  const sa = new Set(sounds(A));
  const moved = sounds(B).filter((x) => !sa.has(x)).map((x) => x.slice(0, x.indexOf(':')));
  if (moved.length) facts.push({ name: 'Instruments', was: '', now: moved.join(', ') });
  const mixOf = (s: Song) => JSON.stringify([s.reverbSize, s.tracks.map((t) => [t.id, t.vol, t.pan, t.reverb, t.chorus, t.auto ?? {}])]);
  const loud = (s: Song) => s.tracks.reduce((x, t) => x + t.notes.reduce((y, n) => y + Math.round(n.v * 100), 0), 0);
  if (!facts.length && parts.every((p) => p.kind === 'same')) {
    if (mixOf(a) !== mixOf(b)) facts.push({ name: 'Mix', was: '', now: 'loudness, position or effects' });
    else if (loud(a) !== loud(b)) facts.push({ name: 'Loudness', was: '', now: loud(b) > loud(a) ? 'louder notes' : 'softer notes' });
  }
  const top = Math.max(1, ...where);
  return { parts, facts, where: where.map((x) => x / top), first: Number.isFinite(first) ? first : 0, same: !facts.length && parts.every((p) => p.kind === 'same') };
}
