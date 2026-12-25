import { register } from '../graph';
import { Rng } from '../rng';
import { chordAt, clamp, degreeToPitch, mod, NOTE_NAMES, SCALE_NAMES, SCALES, scalePcs, snapPitch } from '../theory';
import type { Chord, Grid, Harmony, Hit, Note } from '../types';
import { bool, choice, finish, float, int, node, out, pct, pitch, seed } from './kit';

const W = int('Steps', 32, 2, 256);
const H = int('Rows', 16, 1, 64);
const STEP = [[0.125, '1/32'], [0.25, '1/16'], [1 / 3, '1/8 triplet'], [0.5, '1/8'], [1, '1/4'], [2, '1/2'], [4, 'Whole']] as const;
export const stepParam = (def = 0.25, label = 'Step length') => choice(label, def, STEP);

/** One row of cells after another; row 0 is the start. */
export function automaton(rule: number, w: number, h: number, first: number[], reach = 1): number[] {
  const data: number[] = first.slice(0, w);
  const span = 2 * reach + 1;
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let k = 0;
      for (let d = -reach; d <= reach; d++) k = (k << 1) | data[(y - 1) * w + mod(x + d, w)];
      // For reach 2 the 32-bit rule number covers all 2^5 neighbourhoods.
      data.push((rule >>> (k & ((1 << span) - 1))) & 1);
    }
  }
  return data;
}

register(
  node({
    type: 'automaton',
    cat: 'patterns',
    name: 'Cellular automaton',
    blurb: 'Wolfram’s rules: each cell looks at its neighbours to decide if it lives. Tiny rule, endless patterns.',
    help: 'This is the idea behind WolframTones. Rules worth trying are 30 (chaotic), 90 (triangles), 110 (moving shapes), 54, 60, 73, 105 and 150. Time runs left to right.',
    words: 'wolfram tones rule 30 110 ca elementary',
    params: {
      rule: int('Rule', 110, 0, 255),
      start: choice('Start from', 'One cell', ['One cell', 'Random cells', 'Every other']),
      seed: seed('Seed', 1, { when: (p) => p.start === 'Random cells' }),
      w: W,
      h: H,
      wide: bool('Look two cells away', false, { more: true, hint: 'Uses the rule number, scrambled into a much bigger family of rules.' }),
      skip: int('Skip first', 0, 0, 500, { more: true }),
    },
    inputs: {},
    outputs: { out: out('grid', 'Grid') },
    run: ({ p }) => {
      const r = new Rng(p.seed, 201);
      const cells = p.start === 'Random cells' ? Array.from({ length: p.h }, () => +r.chance(0.5)) : Array.from({ length: p.h }, (_, i) => +(p.start === 'One cell' ? i === p.h >> 1 : i % 2 === 0));
      const rule = p.wide ? (Math.imul(p.rule + 1, 0x9e3779b1) & ~1) >>> 0 : p.rule;
      const all = automaton(rule, p.h, p.w + p.skip, cells, p.wide ? 2 : 1).slice(p.skip * p.h);
      // The automaton grows downwards; turn it so time runs left to right.
      const data = new Array(p.w * p.h);
      for (let t = 0; t < p.w; t++) for (let y = 0; y < p.h; y++) data[y * p.w + t] = all[t * p.h + y];
      return { out: { w: p.w, h: p.h, data } };
    },
  }),
  node({
    type: 'life',
    cat: 'patterns',
    name: 'Game of Life',
    blurb: 'Conway’s cells are born, live and die. Slices through time become the pattern.',
    help: 'Every step plays one column of the board and then lets the board live for a moment, so the pattern keeps changing while it scans.',
    words: 'conway cellular automaton glider',
    params: { seed: seed(), density: pct('Cells at start', 0.35), w: W, h: H, every: int('Steps per generation', 4, 1, 32) },
    inputs: { from: { type: 'grid', label: 'Start from', optional: true } },
    outputs: { out: out('grid', 'Grid') },
    run: ({ p, in: { from } }) => {
      const r = new Rng(p.seed, 202);
      const bw = 16;
      let b: number[] = Array.from({ length: bw * p.h }, (_, i) => (from ? +(cell(from, i % bw, Math.floor(i / bw)) > 0.5) : +r.chance(p.density)));
      const data = new Array(p.w * p.h).fill(0);
      for (let t = 0; t < p.w; t++) {
        if (t && t % p.every === 0) {
          b = b.map((alive, i) => {
            const x = i % bw;
            const y = Math.floor(i / bw);
            let n = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += b[mod(y + dy, p.h) * bw + mod(x + dx, bw)];
            return +(n === 3 || (alive && n === 2));
          });
        }
        for (let y = 0; y < p.h; y++) data[y * p.w + t] = b[y * bw + (t % bw)];
      }
      return { out: { w: p.w, h: p.h, data } };
    },
  }),
  node({
    type: 'randomgrid',
    cat: 'patterns',
    name: 'Random grid',
    blurb: 'Scattered cells, with optional clumping and mirroring.',
    words: 'noise dots scatter',
    params: { seed: seed(), density: pct('Filled', 0.25), clump: pct('Clumping', 0), mirror: choice('Mirror', 'None', ['None', 'In time', 'Up and down', 'Both']), w: W, h: H },
    inputs: {},
    outputs: { out: out('grid', 'Grid') },
    run: ({ p }) => {
      const r = new Rng(p.seed, 203);
      let xs: number[] = Array.from({ length: p.w * p.h }, () => r.next());
      for (let k = 0; k < Math.round(p.clump * 4); k++)
        xs = xs.map((v, i) => {
          const x = i % p.w;
          const y = Math.floor(i / p.w);
          return (v * 2 + xs[y * p.w + mod(x + 1, p.w)] + xs[y * p.w + mod(x - 1, p.w)] + xs[mod(y + 1, p.h) * p.w + x] + xs[mod(y - 1, p.h) * p.w + x]) / 6;
        });
      const cut = xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p.density * xs.length))];
      let data = xs.map((v) => +(p.density >= 1 || v < cut));
      const g = { w: p.w, h: p.h };
      if (p.mirror === 'In time' || p.mirror === 'Both') data = data.map((_, i) => data[Math.floor(i / g.w) * g.w + Math.min(i % g.w, g.w - 1 - (i % g.w))]);
      if (p.mirror === 'Up and down' || p.mirror === 'Both') data = data.map((_, i) => data[Math.min(Math.floor(i / g.w), g.h - 1 - Math.floor(i / g.w)) * g.w + (i % g.w)]);
      return { out: { ...g, data } };
    },
  }),
  node({
    type: 'drawgrid',
    cat: 'patterns',
    name: 'Draw a grid',
    blurb: 'Click cells on and off, like a step sequencer.',
    words: 'step sequencer pixels manual',
    params: { grid: { kind: 'grid', label: 'Cells', def: { w: 16, h: 8, data: Array.from({ length: 128 }, (_, i) => +((i % 16) % 7 === Math.floor(i / 16) % 7)) } } },
    inputs: {},
    outputs: { out: out('grid', 'Grid') },
    run: ({ p }) => ({ out: p.grid as Grid }),
  }),
  node({
    type: 'gridmath',
    cat: 'patterns',
    name: 'Combine grids',
    blurb: 'Overlay two grids, or flip and turn one.',
    words: 'and or xor invert rotate transpose flip',
    params: { op: choice('How', 'Only where they differ', ['Either', 'Both', 'Only where they differ', 'A but not B', 'Swap filled and empty', 'Turn sideways', 'Reverse time', 'Upside down']) },
    inputs: { a: { type: 'grid', label: 'A' }, b: { type: 'grid', label: 'B', optional: true } },
    outputs: { out: out('grid', 'Grid') },
    pass: ['a', 'out'],
    run: ({ p, in: { a, b } }) => {
      const A = a as Grid;
      const map = (f: (x: number, y: number) => number, w = A.w, h = A.h): Grid => ({ w, h, data: Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w))) });
      const B = (x: number, y: number) => (b ? cell(b, x, y) : 0);
      const o: Record<string, () => Grid> = {
        Either: () => map((x, y) => Math.max(cell(A, x, y), B(x, y))),
        Both: () => map((x, y) => Math.min(cell(A, x, y), b ? B(x, y) : 1)),
        'Only where they differ': () => map((x, y) => Math.abs(cell(A, x, y) - B(x, y))),
        'A but not B': () => map((x, y) => Math.min(cell(A, x, y), 1 - B(x, y))),
        'Swap filled and empty': () => map((x, y) => 1 - cell(A, x, y)),
        'Turn sideways': () => map((x, y) => cell(A, y, x), A.h, A.w),
        'Reverse time': () => map((x, y) => cell(A, A.w - 1 - x, y)),
        'Upside down': () => map((x, y) => cell(A, x, A.h - 1 - y)),
      };
      return { out: o[p.op]() };
    },
  }),
  node({
    type: 'gridnotes',
    cat: 'patterns',
    name: 'Grid to notes',
    blurb: 'Reads a grid like a piano roll: across is time, up is pitch.',
    words: 'piano roll wolfram play cells',
    params: {
      step: stepParam(),
      lowest: pitch('Lowest note', 48),
      voices: int('Notes at once, at most', 3, 1, 12, { hint: 'Picks the highest cells first, then the lowest, then the middle.' }),
      merge: bool('Join neighbours into long notes', true),
      key: choice('Key', 0, NOTE_NAMES.map((n, i) => [i, n] as const), { more: true, hint: 'Used when no chords are plugged in.' }),
      scale: choice('Scale', 'Minor pentatonic', SCALE_NAMES, { hint: 'Used when no chords are plugged in.' }),
      loud: pct('Loudness', 0.75, { more: true }),
    },
    inputs: { grid: { type: 'grid', label: 'Grid' }, harmony: { type: 'harmony', label: 'Chords', optional: true } },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { grid, harmony } }) => {
      const g = grid as Grid;
      const h = harmony as Harmony | undefined;
      const scale = SCALES[p.scale];
      const base = Math.ceil((p.lowest - p.key) / 12) * 12 + p.key;
      const rows = (t: number): number[] => {
        if (!h) return Array.from({ length: g.h }, (_, i) => degreeToPitch(base, scale, i));
        const c = chordAt(h, t);
        // Chord tones sit on every other row and scale notes between them, so any cell sounds fine.
        return rowsFor(c, p.lowest, g.h);
      };
      const notes: Note[] = [];
      const held = new Map<number, Note>();
      for (let x = 0; x < g.w; x++) {
        const t = x * p.step;
        const on: number[] = [];
        for (let y = 0; y < g.h; y++) if (g.data[(g.h - 1 - y) * g.w + x] > 0.5) on.push(y);
        const keep: number[] = [];
        while (on.length && keep.length < p.voices) keep.push(keep.length % 3 === 0 ? on.pop()! : keep.length % 3 === 1 ? on.shift()! : on.splice(on.length >> 1, 1)[0]);
        const map = rows(t);
        const pitches = new Set(keep.map((y) => map[y]).filter((q) => q <= 120));
        for (const [q] of held) if (!pitches.has(q)) held.delete(q);
        for (const q of pitches) {
          const n = held.get(q);
          if (n && p.merge) n.d += p.step;
          else {
            const m: Note = { t, d: p.step, p: q, v: clamp(p.loud * (x % 4 === 0 ? 1.08 : 0.92), 0, 1) };
            notes.push(m);
            held.set(q, m);
          }
        }
      }
      return { out: finish(notes, g.w * p.step) };
    },
  }),
  node({
    type: 'gridrhythm',
    cat: 'patterns',
    name: 'Grid row to rhythm',
    blurb: 'Uses one row of a grid as a rhythm.',
    words: 'step beats row',
    params: { row: int('Row', 0, 0, 63), step: stepParam(), hold: bool('Hold through neighbours', false) },
    inputs: { grid: { type: 'grid', label: 'Grid' } },
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p, in: { grid } }) => {
      const g = grid as Grid;
      const hits: Hit[] = [];
      for (let x = 0; x < g.w; x++) {
        const v = cell(g, x, p.row);
        if (v <= 0.5) continue;
        const last = hits[hits.length - 1];
        if (p.hold && last && Math.abs(last.t + last.d - x * p.step) < 1e-6) last.d += p.step;
        else hits.push({ t: x * p.step, d: p.step, v: 0.5 + 0.35 * v });
      }
      return { out: { hits, len: g.w * p.step } };
    },
  }),
  node({
    type: 'gridnumbers',
    cat: 'patterns',
    name: 'Grid to numbers',
    blurb: 'Counts the filled cells in each column, or finds the top one.',
    words: 'count height skyline read',
    params: { how: choice('Read', 'How many', ['How many', 'Highest cell', 'Lowest cell', 'As binary']) },
    inputs: { grid: { type: 'grid', label: 'Grid' } },
    outputs: { out: out('numbers', 'Numbers', true) },
    run: ({ p, in: { grid } }) => {
      const g = grid as Grid;
      return {
        out: Array.from({ length: g.w }, (_, x) => {
          const col = Array.from({ length: g.h }, (_, y) => +(cell(g, x, g.h - 1 - y) > 0.5));
          if (p.how === 'How many') return col.reduce((a, b) => a + b, 0) / g.h;
          if (p.how === 'Highest cell') return (col.lastIndexOf(1) + 1) / g.h;
          if (p.how === 'Lowest cell') return (col.indexOf(1) + 1) / g.h;
          return col.slice(0, 30).reduce((a, b) => a * 2 + b, 0) / (2 ** Math.min(30, g.h) - 1);
        }),
      };
    },
  }),
  node({
    type: 'numbersgrid',
    cat: 'patterns',
    name: 'Numbers to grid',
    blurb: 'Draws numbers as a line or as bars on a grid.',
    words: 'plot graph skyline',
    params: { h: H, fill: bool('Fill underneath', false), lo: float('Lowest', 0, -128, 128, { more: true }), hi: float('Highest', 1, -128, 128, { more: true }) },
    inputs: { x: { type: 'numbers', label: 'Numbers' } },
    outputs: { out: out('grid', 'Grid') },
    run: ({ p, in: { x } }) => {
      const w = Math.min(256, x.length);
      const data = new Array(w * p.h).fill(0);
      for (let i = 0; i < w; i++) {
        const y = Math.round(clamp((x[i] - p.lo) / (p.hi - p.lo || 1), 0, 1) * (p.h - 1));
        for (let k = p.fill ? 0 : y; k <= y; k++) data[(p.h - 1 - k) * w + i] = 1;
      }
      return { out: { w, h: p.h, data } };
    },
  }),
);

export const cell = (g: Grid, x: number, y: number): number => g.data[mod(y, g.h) * g.w + mod(x, g.w)] ?? 0;

/** `n` rising pitches for a chord: mostly chord tones low down, filling in with scale notes. */
function rowsFor(c: Chord, lowest: number, n: number): number[] {
  const pcs = scalePcs(c).filter((x) => {
    // Leave out scale notes a semitone above a chord tone: those are the ones that clash.
    return c.tones.includes(x) || !c.tones.includes(mod(x - 1, 12));
  });
  const r: number[] = [];
  let q = snapPitch(lowest, pcs, true);
  while (r.length < n) {
    if (pcs.includes(mod(q, 12))) r.push(q);
    q++;
  }
  return r;
}
