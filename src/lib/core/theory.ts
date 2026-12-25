import type { Chord, Harmony } from './types';

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const pc = (n: number) => ((Math.round(n) % 12) + 12) % 12;
export const noteName = (p: number) => NOTE_NAMES[pc(p)] + (Math.floor(Math.round(p) / 12) - 1);
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const SCALES: Record<string, number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Locrian: [0, 1, 3, 5, 6, 8, 10],
  'Harmonic minor': [0, 2, 3, 5, 7, 8, 11],
  'Melodic minor': [0, 2, 3, 5, 7, 9, 11],
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  Blues: [0, 3, 5, 6, 7, 10],
  'Phrygian dominant': [0, 1, 4, 5, 7, 8, 10],
  'Hungarian minor': [0, 2, 3, 6, 7, 8, 11],
  'Lydian dominant': [0, 2, 4, 6, 7, 9, 10],
  Hirajoshi: [0, 2, 3, 7, 8],
  'In (Japanese)': [0, 1, 5, 7, 8],
  Pelog: [0, 1, 3, 7, 8],
  'Whole tone': [0, 2, 4, 6, 8, 10],
  Diminished: [0, 2, 3, 5, 6, 8, 9, 11],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
export const SCALE_NAMES = Object.keys(SCALES);

/** Pitch of scale step `deg` (0 = key note at `base`), any number of octaves up or down. */
export function degreeToPitch(base: number, scale: number[], deg: number): number {
  const n = scale.length;
  return base + 12 * Math.floor(deg / n) + scale[mod(deg, n)];
}

/** Nearest pitch to `p` whose pitch class is allowed. Ties go down unless `up`. */
export function snapPitch(p: number, pcs: readonly number[], up = false): number {
  if (!pcs.length) return p;
  const r = Math.round(p);
  for (let k = 0; k < 12; k++) {
    const first = up ? r + k : r - k;
    const second = up ? r - k : r + k;
    if (pcs.includes(pc(first))) return first;
    if (pcs.includes(pc(second))) return second;
  }
  return r;
}

export const scalePcs = (c: Chord) => c.scale.map((s) => mod(s + c.key, 12));

/** Moves a pitch by a number of steps of the chord's scale. */
export function stepInScale(p: number, c: Chord, steps: number): number {
  const pcs = scalePcs(c);
  let q = snapPitch(p, pcs);
  const dir = Math.sign(steps);
  for (let i = 0; i < Math.abs(Math.round(steps)); i++) {
    do q += dir;
    while (!pcs.includes(pc(q)));
  }
  return q;
}

/** The chord sounding at beat t. Loops if t is past the end. */
export function chordAt(h: Harmony, t: number): Chord {
  const x = h.len > 0 ? mod(t + 1e-6, h.len) : 0;
  let lo = 0;
  let hi = h.chords.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (h.chords[m].t <= x + 1e-6) lo = m;
    else hi = m - 1;
  }
  return h.chords[lo] ?? C_MAJOR;
}

export function loopHarmony(h: Harmony, len: number): Harmony {
  if (!h.chords.length || h.len <= 0) return { chords: [{ ...C_MAJOR, d: len }], len };
  if (Math.abs(h.len - len) < 1e-6) return h;
  const chords: Chord[] = [];
  for (let o = 0; o < len - 1e-6; o += h.len) {
    for (const c of h.chords) {
      const t = o + c.t;
      if (t >= len - 1e-6) break;
      chords.push({ ...c, t, d: Math.min(c.d, len - t) });
    }
  }
  return { chords, len };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export interface ChordSpec {
  deg: number;
  /** semitone shift of the root, for ♭VII and friends */ acc: number;
  quality: 'maj' | 'min' | 'dim' | 'aug' | 'sus2' | 'sus4' | 'five' | null;
  ext: '' | '6' | '7' | 'maj7' | '9' | 'add9';
  inv: number;
}

/** Parses "I V vi IV", "ii7 V7 Imaj7", "bVII", "V/3" … Case sets major or minor. */
export function parseRoman(text: string): ChordSpec[] {
  const out: ChordSpec[] = [];
  for (const raw of text.split(/[\s,|–-]+/)) {
    const m = /^([b♭#♯]*)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(°|o|dim|\+|aug|sus2|sus4|5)?(maj7|M7|Δ|add9|7|9|6)?(sus2|sus4)?(?:\/([1357]))?$/.exec(raw.trim());
    if (!m) continue;
    const upper = m[2] === m[2].toUpperCase();
    const deg = ROMAN.indexOf(m[2].toUpperCase());
    const acc = [...(m[1] ?? '')].reduce((a, c) => a + (c === 'b' || c === '♭' ? -1 : 1), 0);
    const q = m[5] ?? m[3];
    const quality =
      q === '°' || q === 'o' || q === 'dim' ? 'dim' : q === '+' || q === 'aug' ? 'aug' : q === 'sus2' ? 'sus2' : q === 'sus4' ? 'sus4' : q === '5' ? 'five' : upper ? 'maj' : 'min';
    const e = m[4];
    const ext = !e ? '' : e === 'M7' || e === 'Δ' ? 'maj7' : (e as ChordSpec['ext']);
    out.push({ deg, acc, quality, ext, inv: m[6] ? { '1': 0, '3': 1, '5': 2, '7': 3 }[m[6]]! : 0 });
  }
  return out;
}

const QUALITY: Record<string, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], five: [0, 7] };

/** Builds a chord from a Roman-numeral spec in a key. A null quality means "whatever the scale gives". */
export function buildChord(spec: ChordSpec, key: number, scale: number[], t: number, d: number): Chord {
  const seven = scale.length === 7 ? scale : SCALES.Major;
  let root: number;
  let offs: number[];
  if (spec.quality === null) {
    root = degreeToPitch(0, scale, spec.deg);
    const step = scale.length >= 7 ? 2 : scale.length >= 5 ? 2 : 1;
    const idx = [0, step, 2 * step, ...(spec.ext === '7' || spec.ext === '9' ? [3 * step] : []), ...(spec.ext === '9' ? [4 * step] : [])];
    offs = idx.map((i) => degreeToPitch(0, scale, spec.deg + i) - root);
  } else {
    root = degreeToPitch(0, seven, spec.deg) + spec.acc;
    offs = QUALITY[spec.quality].slice();
    if (spec.ext === 'maj7') offs.push(11);
    else if (spec.ext === '7' || spec.ext === '9') offs.push(spec.quality === 'dim' ? 9 : 10);
    if (spec.ext === '9' || spec.ext === 'add9') offs.push(14);
    if (spec.ext === '6') offs.push(9);
  }
  const tones = [...new Set(offs.map((o) => pc(key + root + o)))];
  // Bend the scale so it contains the chord: borrowed chords then carry a scale that fits them.
  const fitted = fitScale(scale, tones.map((x) => mod(x - key, 12)));
  const minorChord = offs.includes(3) && !offs.includes(4);
  const name = ROMAN[mod(spec.deg, 7)] ?? '?';
  const label =
    (spec.acc < 0 ? '♭' : spec.acc > 0 ? '♯' : '') +
    (minorChord ? name.toLowerCase() : name) +
    (offs.includes(6) && minorChord ? '°' : offs.includes(8) && offs.includes(4) ? '+' : spec.quality === 'sus2' || spec.quality === 'sus4' ? spec.quality : '') +
    spec.ext;
  return { t, d, key: pc(key), scale: fitted, tones, bass: tones[Math.min(spec.inv, tones.length - 1)], label };
}

export function fitScale(scale: number[], offs: number[]): number[] {
  let s = scale.slice();
  for (const o of offs) {
    if (s.includes(o)) continue;
    // Replace the neighbour that is not itself a chord tone, else add.
    const near = [mod(o - 1, 12), mod(o + 1, 12)].find((x) => s.includes(x) && !offs.includes(x) && x !== 0);
    s = near === undefined ? [...s, o] : s.map((x) => (x === near ? o : x));
  }
  return [...new Set(s)].sort((a, b) => a - b);
}

export const C_MAJOR: Chord = { t: 0, d: 4, key: 0, scale: SCALES.Major, tones: [0, 4, 7], bass: 0, label: 'I' };

/** Chord symbol such as "Am7" from pitch classes. */
export function chordName(c: Chord): string {
  const r = c.tones[0];
  const o = c.tones.map((x) => mod(x - r, 12));
  const has = (n: number) => o.includes(n);
  let q = has(4) ? (has(8) && !has(7) ? '+' : '') : has(3) ? (has(6) && !has(7) ? '°' : 'm') : has(5) ? 'sus4' : has(2) ? 'sus2' : has(7) ? '5' : '';
  if (has(11)) q += 'maj7';
  else if (has(10)) q += '7';
  return NOTE_NAMES[r] + q + (c.bass !== r ? '/' + NOTE_NAMES[c.bass] : '');
}
