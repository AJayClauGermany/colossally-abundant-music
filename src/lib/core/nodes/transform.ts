import { register } from '../graph';
import { Rng } from '../rng';
import { chordAt, clamp, mod, snapPitch, scalePcs, stepInScale } from '../theory';
import type { Clip, Harmony, Note } from '../types';
import { at, bool, choice, finish, fitClip, float, int, mergeClips, node, out, pct, seed } from './kit';

const notesIn = { notes: { type: 'notes', label: 'Notes' } } as const;
const notesOut = { out: out('notes', 'Notes') };
const pass: [string, string] = ['notes', 'out'];
const keep = (c: Clip, notes: Note[], len = c.len): Clip => finish(notes, len, c.voices);
const isDrum = (c: Clip, n: Note) => !!c.voices?.[n.i ?? 0]?.drums;
/** Transposes everything except drums. */
const move = (c: Clip, n: Note, by: number): Note => (isDrum(c, n) ? n : { ...n, p: clamp(Math.round(n.p + by), 0, 127) });

register(
  node({
    type: 'transpose',
    cat: 'transform',
    name: 'Move up or down',
    blurb: 'Shifts notes by semitones, octaves or scale steps.',
    words: 'transpose octave pitch shift',
    params: { semis: int('Semitones', 0, -24, 24), oct: int('Octaves', 0, -4, 4), steps: int('Scale steps', 0, -14, 14, { hint: 'Needs chords plugged in to know the scale. Without them C major is used.' }) },
    inputs: { ...notesIn, h: { type: 'harmony', label: 'Chords', optional: true } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      return {
        out: keep(
          c,
          c.notes.map((n) => {
            const m = move(c, n, p.semis + 12 * p.oct);
            return p.steps && !isDrum(c, n) ? { ...m, p: clamp(stepInScale(m.p, chordAt((h as Harmony) ?? { chords: [], len: 0 }, n.t), p.steps), 0, 127) } : m;
          }),
        ),
      };
    },
  }),
  node({
    type: 'flip',
    cat: 'transform',
    name: 'Flip and stretch',
    blurb: 'Play it backwards, upside down, faster or slower.',
    words: 'reverse retrograde invert inversion augment diminish time stretch speed',
    params: { back: bool('Backwards', false), upside: bool('Upside down', false), speed: choice('Speed', 1, [[0.25, '¼×'], [0.5, '½×'], [2 / 3, '⅔×'], [0.75, '¾×'], [1, '1×'], [1.5, '1½×'], [2, '2×'], [3, '3×'], [4, '4×']]), fill: bool('Repeat to keep the length', true) },
    inputs: notesIn,
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const ps = c.notes.filter((n) => !isDrum(c, n)).map((n) => n.p);
      const axis = ps.length ? Math.min(...ps) + Math.max(...ps) : 120;
      const len = c.len / p.speed;
      const r = keep(
        c,
        c.notes.map((n) => {
          const t = p.back ? Math.max(0, c.len - n.t - n.d) : n.t;
          return { ...n, t: t / p.speed, d: n.d / p.speed, p: p.upside && !isDrum(c, n) ? clamp(axis - n.p, 0, 127) : n.p };
        }),
        len,
      );
      return { out: p.fill ? fitClip(r, c.len) : r };
    },
  }),
  node({
    type: 'echo',
    cat: 'transform',
    name: 'Echo',
    blurb: 'Repeats notes later, quieter, and shifted if you like. A long echo becomes a round.',
    words: 'delay canon round repeat imitate',
    params: { after: float('After (beats)', 0.75, 0.125, 32, { step: 0.125 }), times: int('Repeats', 3, 1, 8), fade: pct('Fade', 0.4), shift: int('Shift each time', 0, -24, 24, { unit: 'semitones' }), wrap: bool('Wrap round the end', false, { more: true }) },
    inputs: { ...notesIn, h: { type: 'harmony', label: 'Fit to chords', optional: true } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const res = c.notes.slice();
      for (let k = 1; k <= p.times; k++)
        for (const n of c.notes) {
          let t = n.t + k * p.after;
          if (t >= c.len - 1e-6) {
            if (!p.wrap) continue;
            t = mod(t, c.len);
          }
          const m = move(c, n, k * p.shift);
          if (h && !isDrum(c, n)) m.p = snapPitch(m.p, scalePcs(chordAt(h, t)));
          res.push({ ...m, t, d: Math.min(n.d, c.len - t), v: n.v * (1 - p.fade) ** k });
        }
      return { out: keep(c, res.filter((n) => n.v > 0.015)) };
    },
  }),
  node({
    type: 'mutate',
    cat: 'transform',
    name: 'Mutate',
    blurb: 'Randomly changes some notes and leaves the rest alone. Good for “the same, but different”.',
    words: 'random variation evolve change genetic',
    params: { seed: seed(), amount: pct('How many notes', 0.2), pitch: pct('Change pitch', 0.7), time: pct('Change timing', 0.2), swap: pct('Swap neighbours', 0.2), size: int('Biggest pitch step', 2, 1, 7) },
    inputs: { ...notesIn, h: { type: 'harmony', label: 'Chords', optional: true } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 801);
      const res = c.notes.map((n) => ({ ...n }));
      res.forEach((n, i) => {
        const [a, b, d, e, f] = [r.next(), r.next(), r.next(), r.next(), r.next()];
        if (a >= p.amount) return;
        if (b < p.pitch && !isDrum(c, n)) {
          const s = (f < 0.5 ? -1 : 1) * (1 + Math.floor(e * p.size));
          n.p = clamp(h ? stepInScale(n.p, chordAt(h, n.t), s) : nearestUsed(c, n.p, s), 0, 127);
        }
        if (d < p.time) {
          const s = (f < 0.5 ? -1 : 1) * 0.5;
          if (n.t + s >= 0 && n.t + s + n.d <= c.len) n.t += s;
        }
        if (e < p.swap && res[i + 1] && !isDrum(c, n) && !isDrum(c, res[i + 1])) [n.p, res[i + 1].p] = [res[i + 1].p, n.p];
      });
      return { out: keep(c, res) };
    },
  }),
  node({
    type: 'human',
    cat: 'transform',
    name: 'Humanise',
    blurb: 'Loosens timing and loudness so it sounds played, and adds swing.',
    words: 'groove swing shuffle feel humanize random timing velocity',
    params: { seed: seed('Seed', 1, { more: true }), time: pct('Loose timing', 0.25), loud: pct('Loose loudness', 0.3), swing: pct('Swing', 0), grid: choice('Swing on', 0.5, [[0.5, 'Eighths'], [0.25, 'Sixteenths']]), late: float('Lay back', 0, -1, 1, { more: true, hint: 'Above 0 plays behind the beat, below 0 pushes ahead.' }) },
    inputs: notesIn,
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 802);
      return {
        out: keep(
          c,
          c.notes.map((n) => {
            const pair = 2 * p.grid;
            const x = mod(n.t, pair) / pair;
            // Bends time so the off-beat lands on the last triplet at full swing.
            const mid = 0.5 + p.swing / 6;
            const bent = x < 0.5 ? (x / 0.5) * mid : mid + ((x - 0.5) / 0.5) * (1 - mid);
            const t = n.t - x * pair + bent * pair + r.gauss() * p.time * 0.035 + p.late * 0.06;
            return { ...n, t: clamp(t, 0, Math.max(0, c.len - 0.02)), v: clamp(n.v * (1 + r.gauss() * p.loud * 0.18), 0.02, 1) };
          }),
        ),
      };
    },
  }),
  node({
    type: 'loudness',
    cat: 'transform',
    name: 'Shape loudness',
    blurb: 'Get louder, get softer, add accents, or let numbers draw the volume.',
    words: 'velocity volume fade crescendo dynamics accent compress',
    params: { level: float('Overall', 1, 0, 2), from: float('At the start', 1, 0, 2), to: float('At the end', 1, 0, 2), even: pct('Even out', 0), accent: pct('Accent the bar', 0), beats: int('Beats per bar', 4, 2, 12, { more: true }) },
    inputs: { ...notesIn, curve: { type: 'numbers', label: 'Shape', optional: true } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, curve } }) => {
      const c = notes as Clip;
      return {
        out: keep(
          c,
          c.notes.map((n) => {
            const u = c.len ? n.t / c.len : 0;
            let v = n.v + (0.65 - n.v) * p.even;
            v *= p.level * (p.from + (p.to - p.from) * u);
            if (curve?.length) v *= clamp(curve[Math.min(curve.length - 1, Math.floor(u * curve.length))], 0, 2);
            const b = mod(n.t, p.beats);
            v *= 1 + p.accent * (b < 0.02 ? 0.4 : Math.abs(b - Math.round(b)) < 0.02 ? 0 : -0.3);
            return { ...n, v: clamp(v, 0, 1) };
          }).filter((n) => n.v > 0.005),
        ),
      };
    },
  }),
  node({
    type: 'thin',
    cat: 'transform',
    name: 'Thin out',
    blurb: 'Removes some notes: at random, or by loudness, pitch or length.',
    words: 'filter drop sparse probability remove keep highest lowest skyline',
    params: { seed: seed(), chance: pct('Keep', 0.7), only: choice('Only keep', 'Any note', ['Any note', 'Top line', 'Bottom line', 'On the beat', 'Off the beat', 'Long notes', 'Short notes']), downbeat: bool('Always keep the first beat', true, { more: true }) },
    inputs: notesIn,
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 803);
      const on = (n: Note) => Math.abs(n.t - Math.round(n.t)) < 0.02;
      const med = c.notes.map((n) => n.d).sort((a, b) => a - b)[c.notes.length >> 1] ?? 0;
      const extreme = (n: Note, s: number) => !c.notes.some((m) => m !== n && m.t < n.t + 0.02 && m.t + m.d > n.t + 0.02 && s * m.p > s * n.p);
      const ok: Record<string, (n: Note) => boolean> = {
        'Any note': () => true,
        'Top line': (n) => extreme(n, 1),
        'Bottom line': (n) => extreme(n, -1),
        'On the beat': on,
        'Off the beat': (n) => !on(n),
        'Long notes': (n) => n.d >= med,
        'Short notes': (n) => n.d <= med,
      };
      return { out: keep(c, c.notes.filter((n) => r.chance(p.chance) || (p.downbeat && mod(n.t, 4) < 0.02)).filter(ok[p.only])) };
    },
  }),
  node({
    type: 'snap',
    cat: 'transform',
    name: 'Snap to time',
    blurb: 'Pulls notes onto the beat and sets how long they last.',
    words: 'quantize grid legato staccato length gate',
    params: { grid: choice('Snap to', 0.25, [[0, 'Leave alone'], [0.125, '1/32'], [0.25, '1/16'], [1 / 3, '1/8 triplet'], [0.5, '1/8'], [1, '1/4']]), amount: pct('Strength', 1), length: choice('Note length', 'As is', ['As is', 'Short', 'Half', 'Until the next note', 'Very long']), mult: float('Length ×', 1, 0.1, 8, { more: true }) },
    inputs: notesIn,
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const r = c.notes.map((n) => ({ ...n, t: p.grid ? n.t + (Math.min(Math.round(n.t / p.grid) * p.grid, Math.max(0, c.len - p.grid)) - n.t) * p.amount : n.t })).sort((a, b) => a.t - b.t);
      r.forEach((n, i) => {
        if (p.length === 'Short') n.d = Math.min(n.d, 0.12);
        if (p.length === 'Half') n.d *= 0.5;
        if (p.length === 'Very long') n.d = Math.min(n.d * 3 + 1, c.len - n.t);
        if (p.length === 'Until the next note') {
          let j = i + 1;
          while (j < r.length && (r[j].t < n.t + 0.02 || (r[j].i ?? 0) !== (n.i ?? 0))) j++;
          n.d = Math.max(0.05, (r[j]?.t ?? c.len) - n.t);
        }
        n.d = Math.max(0.03, n.d * p.mult);
      });
      return { out: keep(c, r) };
    },
  }),
  node({
    type: 'ornament',
    cat: 'transform',
    name: 'Decorate',
    blurb: 'Adds trills, grace notes, passing notes and octaves.',
    words: 'ornament trill mordent grace turn embellish passing double octave harmony',
    params: { seed: seed(), amount: pct('How often', 0.25), kind: choice('Kind', 'Mixture', ['Mixture', 'Grace notes', 'Trills', 'Turns', 'Passing notes', 'Octaves', 'Thirds']) },
    inputs: { ...notesIn, h: { type: 'harmony', label: 'Chords', optional: true } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 804);
      const H = (h as Harmony) ?? { chords: [], len: 0 };
      const res: Note[] = [];
      c.notes.forEach((n, i) => {
        const hit = r.chance(p.amount);
        const kind = p.kind === 'Mixture' ? r.pick(['Grace notes', 'Trills', 'Turns', 'Passing notes', 'Octaves']) : p.kind;
        if (!hit || isDrum(c, n)) return void res.push(n);
        const step = (k: number) => clamp(h ? stepInScale(n.p, chordAt(H, n.t), k) : nearestUsed(c, n.p, k), 0, 127);
        const split = (ps: number[], each: number) => {
          ps.forEach((q, k) => res.push({ ...n, t: n.t + k * each, d: k === ps.length - 1 ? Math.max(0.05, n.d - k * each) : each, p: q, v: n.v * (k ? 0.85 : 1) }));
        };
        const next = c.notes[i + 1];
        if (kind === 'Trills' && n.d >= 0.9) split(Array.from({ length: 2 * Math.floor(Math.min(n.d, 2) / 0.25) - 1 }, (_, k) => (k % 2 ? step(1) : n.p)), 0.125);
        else if (kind === 'Turns' && n.d >= 0.75) split([n.p, step(1), n.p, step(-1), n.p], 0.125);
        else if (kind === 'Octaves') res.push(n, { ...n, p: clamp(n.p + (n.p > 72 ? -12 : 12), 0, 127), v: n.v * 0.7 });
        else if (kind === 'Thirds') res.push(n, { ...n, p: step(-2), v: n.v * 0.75 });
        else if (kind === 'Passing notes' && next && n.d >= 0.45 && Math.abs(next.p - n.p) >= 3) {
          res.push({ ...n, d: n.d / 2 }, { ...n, t: n.t + n.d / 2, d: n.d / 2, p: step(Math.sign(next.p - n.p)), v: n.v * 0.75 });
        } else if (n.t >= 0.12) res.push({ ...n, t: n.t - 0.12, d: 0.12, p: step(r.chance(0.6) ? 1 : -1), v: n.v * 0.6 }, n);
        else res.push(n);
      });
      return { out: keep(c, res) };
    },
  }),
  node({
    type: 'breed',
    cat: 'transform',
    name: 'Breed',
    blurb: 'Mixes two parts into a child that has some of each.',
    words: 'crossover genetic morph blend interpolate combine evolve',
    params: { seed: seed(), mix: pct('More like B', 0.5), how: choice('How', 'Bar by bar', ['Bar by bar', 'Pitches of one, rhythm of the other', 'Note by note', 'Gradually']), bar: int('Beats per bar', 4, 1, 16, { more: true }) },
    inputs: { a: { type: 'notes', label: 'A' }, b: { type: 'notes', label: 'B' } },
    outputs: notesOut,
    pass: ['a', 'out'],
    run: ({ p, in: { a, b } }) => {
      const A = a as Clip;
      const B = fitClip(b as Clip, A.len);
      const r = new Rng(p.seed, 805);
      if (p.how === 'Pitches of one, rhythm of the other') {
        if (!B.notes.length) return { out: A };
        // "More like B" past the middle keeps B's rhythm and borrows A's pitches.
        const [rh, ps] = p.mix < 0.5 ? [A, B] : [B, A];
        return { out: keep(rh, rh.notes.map((n, i) => (isDrum(rh, n) || !ps.notes.length ? n : { ...n, p: at(ps.notes, i).p }))) };
      }
      const bars = Math.ceil(A.len / p.bar);
      const pick = Array.from({ length: bars }, (_, i) => (p.how === 'Gradually' ? r.next() < clamp((i + 0.5) / bars + (p.mix - 0.5) * 2, 0, 1) : r.next() < p.mix));
      const useB = (n: Note) => (p.how === 'Note by note' ? r.next() < p.mix : pick[Math.min(bars - 1, Math.floor(n.t / p.bar))]);
      const na = A.notes.filter((n) => !useB(n));
      const nb = B.notes.filter((n) => useB(n));
      if (!A.voices && !B.voices) return { out: finish([...na, ...nb], A.len) };
      return { out: mergeClips([{ ...A, notes: na }, { ...B, notes: nb }], A.len) };
    },
  }),
  node({
    type: 'gate',
    cat: 'transform',
    name: 'Gate',
    blurb: 'Lets notes through only while a rhythm is playing, or chops long notes with it.',
    words: 'chop trance gate stutter mask rhythm filter sidechain',
    params: { how: choice('How', 'Chop with the rhythm', ['Chop with the rhythm', 'Only notes that start on it', 'Only notes that miss it']) },
    inputs: { ...notesIn, r: { type: 'rhythm', label: 'Rhythm' } },
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes, r } }) => {
      const c = notes as Clip;
      if (!r.hits.length) return { out: { ...c, notes: [] } };
      const len = r.len || 1;
      const hits: [number, number, number][] = [];
      for (let o = 0; o < c.len; o += len) for (const h of r.hits) hits.push([o + h.t, h.d, h.v]);
      const onHit = (n: Note) => hits.some(([t]) => Math.abs(t - n.t) < 0.03);
      if (p.how !== 'Chop with the rhythm') return { out: keep(c, c.notes.filter((n) => onHit(n) === (p.how === 'Only notes that start on it'))) };
      const res: Note[] = [];
      for (const n of c.notes) for (const [t, d, v] of hits) {
        const a = Math.max(t, n.t);
        const b = Math.min(t + d, n.t + n.d);
        if (b - a > 0.03) res.push({ ...n, t: a, d: b - a, v: clamp(n.v * (0.4 + 0.7 * v), 0, 1) });
      }
      return { out: keep(c, res) };
    },
  }),
  node({
    type: 'phase',
    cat: 'transform',
    name: 'Drift apart',
    blurb: 'Two copies start together and one slowly pulls ahead, as in Steve Reich’s music.',
    words: 'phasing reich minimalism shift process',
    params: { times: int('Repeats', 16, 2, 64), shift: float('Shift each repeat', 0.25, 0.03125, 4, { step: 0.03125, unit: 'beats' }), each: int('Shift every', 2, 1, 8, { unit: 'repeats' }), copies: int('Copies', 2, 2, 4), apart: int('Pitch between copies', 0, -24, 24, { unit: 'semitones' }) },
    inputs: notesIn,
    outputs: notesOut,
    pass,
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const res: Note[] = [];
      for (let k = 0; k < p.copies; k++)
        for (let i = 0; i < p.times; i++) {
          const s = Math.floor(i / p.each) * p.shift * k;
          for (const n of c.notes) res.push({ ...move(c, n, k * p.apart), t: i * c.len + mod(n.t - s, c.len), v: n.v * (k ? 0.85 : 1) });
        }
      return { out: keep(c, res, c.len * p.times) };
    },
  }),
  node({
    type: 'notenumbers',
    cat: 'transform',
    name: 'Notes to numbers',
    blurb: 'Pulls numbers back out of music, so one part can steer another.',
    words: 'extract analyse pitch duration velocity feedback',
    params: {},
    inputs: notesIn,
    outputs: { pitch: out('numbers', 'Pitch (0–1)', true), steps: out('numbers', 'Jumps'), dur: out('numbers', 'Lengths'), loud: out('numbers', 'Loudness', true), count: out('number', 'How many') },
    run: ({ in: { notes } }) => {
      const ns = (notes as Clip).notes;
      if (!ns.length) throw new Error('There are no notes to read');
      const lo = Math.min(...ns.map((n) => n.p));
      const hi = Math.max(...ns.map((n) => n.p));
      return { pitch: ns.map((n) => (hi > lo ? (n.p - lo) / (hi - lo) : 0.5)), steps: ns.map((n, i) => (i ? n.p - ns[i - 1].p : 0)), dur: ns.map((n) => n.d), loud: ns.map((n) => n.v), count: ns.length };
    },
  }),
);

/** Moves by `k` places among the pitch classes the clip already uses, so it stays in key without being told the key. */
function nearestUsed(c: Clip, p: number, k: number): number {
  const used = new Set(c.notes.filter((n) => !isDrum(c, n)).map((n) => mod(n.p, 12)));
  if (used.size < 3) return p + k;
  let q = p;
  const dir = Math.sign(k);
  for (let i = 0; i < Math.abs(k); i++) {
    do q += dir;
    while (!used.has(mod(q, 12)));
  }
  return q;
}
