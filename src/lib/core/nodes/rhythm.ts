import { register } from '../graph';
import { Rng } from '../rng';
import { clamp, mod } from '../theory';
import type { Hit, Rhythm } from '../types';
import { at, beatsPerBar, bool, choice, fitRhythm, float, int, node, out, pct, seed, text } from './kit';
import { stepParam } from './patterns';

export function euclid(k: number, n: number, rot = 0): boolean[] {
  const r = Array.from({ length: n }, (_, i) => mod(i * k, n) < k);
  return r.map((_, i) => r[mod(i + rot, n)]);
}

/** Loudness of a position in the bar: downbeat strongest, then the middle, then other beats. */
export function accent(t: number, bpb: number): number {
  const x = mod(t, bpb);
  const near = (a: number) => Math.abs(x - a) < 0.01;
  if (near(0) || near(bpb)) return 1;
  if (bpb % 2 === 0 && near(bpb / 2)) return 0.88;
  if (near(Math.round(x))) return 0.8;
  if (near(Math.round(x * 2) / 2)) return 0.68;
  return 0.58;
}

/** Splits a list of on/off steps into hits; each lasts until the next one, or one step. */
export function stepsToHits(on: (boolean | number)[], step: number, bpb: number, hold: boolean): Rhythm {
  const len = on.length * step;
  const hits: Hit[] = [];
  on.forEach((x, i) => {
    if (x) hits.push({ t: i * step, d: step, v: accent(i * step, bpb) * 0.85 });
  });
  if (hold) hits.forEach((h, i) => (h.d = (hits[i + 1]?.t ?? len) - h.t));
  return { hits, len };
}

/** Phrase-like rhythm: a bar is split again and again, and bars repeat by an A/B plan. */
export function phraseRhythm(r: Rng, bars: number, bpb: number, busy: number, swingy: number, rests: number, plan: string): Rhythm {
  const makeBar = (last: boolean): Hit[] => {
    const hits: Hit[] = [];
    const split = (t: number, d: number, depth: number) => {
      const want = busy * 1.25 - depth * 0.16 + (d >= 2 ? 0.45 : 0) - (last && t >= bpb / 2 ? 0.45 : 0);
      if (d > 0.25 + 1e-6 && d <= bpb && r.chance(clamp(want, 0, 0.97)) && (d > 0.5 + 1e-6 || busy > 0.45)) {
        const options: [number, number][] = [[d / 2, 3]];
        if (d === 1 || d === 2) options.push([d * 0.75, 1 + swingy * 4], [d * 0.25, swingy * 2.2]);
        if (d === 3) options.push([1, 4], [2, 5], [1.5, 1 + swingy * 5]);
        if (d === 4) options.push([1.5, swingy * 4], [3, 1.2], [2.5, swingy * 1.5]);
        if (d >= 5) options.splice(0, 1, [Math.floor(d / 2), 1], [Math.ceil(d / 2), 1]);
        let a = r.weighted(options);
        a = Math.round(a * 4) / 4;
        if (a > 0 && a < d) {
          split(t, a, depth + 1);
          split(t + a, d - a, depth + 1);
          return;
        }
      }
      if (t > 0 && r.chance(rests * (d <= 1 ? 1 : 0.4))) return;
      hits.push({ t, d, v: accent(t, bpb) * 0.85 });
    };
    split(0, bpb, 0);
    return hits;
  };
  const kinds = new Map<string, Hit[]>();
  const hits: Hit[] = [];
  for (let b = 0; b < bars; b++) {
    const isLast = b === bars - 1 && bars > 1;
    const k = isLast ? '$' : (plan[b % plan.length] ?? 'A');
    if (!kinds.has(k)) kinds.set(k, makeBar(isLast));
    for (const h of kinds.get(k)!) hits.push({ ...h, t: h.t + b * bpb });
  }
  return { hits, len: bars * bpb };
}

export const PLANS = ['AAAB', 'AABA', 'ABAB', 'ABAC', 'AABB', 'AAAA', 'ABCD'];

const CLAVES: Record<string, [string, number]> = {
  'Son clave 3-2': ['x..x..x...x.x...', 0.25],
  'Son clave 2-3': ['..x.x...x..x..x.', 0.25],
  'Rumba clave': ['x..x...x..x.x...', 0.25],
  'Bossa nova': ['x..x..x...x..x..', 0.25],
  Tresillo: ['x..x..x.', 0.25],
  Cinquillo: ['x.xx.xx.', 0.25],
  Habanera: ['x..xx.x.', 0.25],
  Gahu: ['x..x..x...x...x.', 0.25],
  Shiko: ['x...x.x...x.x...', 0.25],
  Soukous: ['x..x..x...xx....', 0.25],
  'West African bell': ['x.x.xx.x.x.x', 1 / 3],
  Bembé: ['x.x.xx.x.x.x', 0.5],
  Fandango: ['x.xx.xx.x.x.', 0.5],
  'Samba necklace': ['x.x.xx.x.x.xx.x.', 0.25],
  'Money beat': ['x...x...x...x...', 0.25],
  Gallop: ['x.xxx.xxx.xxx.xx', 0.25],
  Charleston: ['x..x....', 0.5],
  Waltz: ['x.x.x.', 0.5],
  Tala: ['x..x.xx..x.x..', 0.25],
  'Morse “music”': ['xxx.xxx...x.x.xxx...x.x.x...x.x...xxx.x.xxx.x...', 0.25],
};

register(
  node({
    type: 'phraserhythm',
    cat: 'rhythm',
    name: 'Rhythm maker',
    blurb: 'Invents a rhythm that repeats like a real phrase.',
    help: 'Bars are split into shorter and shorter notes at random, then repeated by the plan. In AABA the third bar is new and the others match. The last bar slows down to end the phrase.',
    words: 'random split phrase melody rhythm divide',
    params: { seed: seed(), bars: int('Bars', 4, 1, 32), busy: pct('Busy', 0.5), sync: pct('Off-beat', 0.3), rests: pct('Rests', 0.08), plan: choice('Bar plan', 'AABA', PLANS), beatsPerBar },
    inputs: {},
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p }) => ({ out: phraseRhythm(new Rng(p.seed, 301), p.bars, p.beatsPerBar, p.busy, p.sync, p.rests, p.plan) }),
  }),
  node({
    type: 'euclid',
    cat: 'rhythm',
    name: 'Even spread',
    blurb: 'Spreads hits as evenly as possible. Three over eight is a rhythm heard all over the world.',
    help: 'Also called a Euclidean rhythm.',
    words: 'euclidean bjorklund tresillo spread',
    params: { hits: int('Hits', 5, 0, 32), steps: int('Steps', 16, 1, 64), turn: int('Rotate', 0, 0, 63), step: stepParam(), hold: bool('Hold until next hit', false) },
    inputs: {},
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p }) => ({ out: stepsToHits(euclid(Math.min(p.hits, p.steps), p.steps, p.turn), p.step, 4, p.hold) }),
  }),
  node({
    type: 'pulse',
    cat: 'rhythm',
    name: 'Steady pulse',
    blurb: 'A hit every so many beats.',
    words: 'metronome four on the floor regular quarter eighth',
    params: { every: float('Every (beats)', 1, 0.125, 16, { step: 0.125 }), offset: float('Start at', 0, 0, 16, { step: 0.125 }), len: float('Length (beats)', 4, 0.5, 256, { step: 0.5 }), gate: pct('Note length', 1), accent: pct('Accent the beat', 0.5) },
    inputs: {},
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p }) => {
      const hits: Hit[] = [];
      for (let t = p.offset; t < p.len - 1e-6; t += p.every) hits.push({ t, d: Math.max(0.05, Math.min(p.every, p.len - t) * p.gate), v: 0.75 * (1 - p.accent + p.accent * accent(t, 4)) });
      return { out: { hits, len: p.len } };
    },
  }),
  node({
    type: 'numberrhythm',
    cat: 'rhythm',
    name: 'Numbers to rhythm',
    blurb: 'Lets numbers decide how long each note is, or which steps play.',
    words: 'durations convert morse binary threshold',
    params: {
      how: choice('How', 'Higher is longer', ['Higher is longer', 'Higher is shorter', 'Number is steps', 'Play if above half', 'Higher is louder']),
      step: stepParam(),
      longest: int('Longest (steps)', 4, 1, 32, { when: (p) => p.how === 'Higher is longer' || p.how === 'Higher is shorter' }),
      len: float('Total beats', 0, 0, 256, { hint: '0 lets the numbers decide. Otherwise it repeats or cuts to fit.' }),
    },
    inputs: { x: { type: 'numbers', label: 'Numbers' } },
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p, in: { x } }) => {
      const xs = x as number[];
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      const u = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
      let r: Rhythm;
      if (p.how === 'Play if above half') r = stepsToHits(xs.map((v) => u(v) > 0.5), p.step, 4, false);
      else if (p.how === 'Higher is louder') r = { hits: xs.map((v, i) => ({ t: i * p.step, d: p.step, v: 0.15 + 0.8 * u(v) })), len: xs.length * p.step };
      else {
        const hits: Hit[] = [];
        let t = 0;
        for (const v of xs) {
          const k = p.how === 'Number is steps' ? clamp(Math.abs(Math.round(v)), 0, 64) : 1 + Math.round((p.how === 'Higher is longer' ? u(v) : 1 - u(v)) * (p.longest - 1));
          if (!k) continue;
          hits.push({ t, d: k * p.step, v: accent(t, 4) * 0.85 });
          t += k * p.step;
        }
        r = { hits, len: Math.max(p.step, t) };
      }
      return { out: p.len > 0 ? fitRhythm(r, p.len) : r };
    },
  }),
  node({
    type: 'clave',
    cat: 'rhythm',
    name: 'Known rhythm',
    blurb: 'Clave, bossa nova, tresillo and other rhythms from around the world.',
    help: 'Pick “My own” to type a pattern: x plays, anything else is a rest.',
    words: 'clave bossa tresillo bell samba library preset',
    params: { which: choice('Rhythm', 'Son clave 3-2', [...Object.keys(CLAVES), 'My own']), own: text('Pattern', 'x..x..x.x.x.x.x.', { when: (p) => p.which === 'My own' }), turn: int('Rotate', 0, 0, 31), hold: bool('Hold until next hit', false) },
    inputs: {},
    outputs: { out: out('rhythm', 'Rhythm') },
    run: ({ p }) => {
      const [s, step] = p.which === 'My own' ? [String(p.own).replace(/\s/g, ''), 0.25] : CLAVES[p.which];
      if (!s) throw new Error('Type a pattern such as x..x..x.');
      const on = [...s].map((c) => /[xX1]/.test(c));
      return { out: stepsToHits(on.map((_, i) => at(on, i + p.turn)), step, 4, p.hold) };
    },
  }),
  node({
    type: 'rhythmchance',
    cat: 'rhythm',
    name: 'Change rhythm',
    blurb: 'Drop, add, split or nudge hits at random. Different every bar.',
    words: 'probability thin fill ratchet humanise variation',
    params: { seed: seed(), drop: pct('Drop hits', 0), split: pct('Split in two', 0), roll: pct('Split in three', 0), push: pct('Push early', 0), len: float('Total beats', 0, 0, 512, { hint: '0 keeps the length. Longer repeats it, with fresh changes each time.' }), keep: bool('Never drop the downbeat', true, { more: true }) },
    inputs: { r: { type: 'rhythm', label: 'Rhythm' } },
    outputs: { out: out('rhythm', 'Rhythm') },
    pass: ['r', 'out'],
    run: ({ p, in: { r } }) => {
      const src = p.len > 0 ? fitRhythm(r, p.len) : (r as Rhythm);
      const g = new Rng(p.seed, 302);
      const hits: Hit[] = [];
      for (const h of src.hits) {
        const [a, b, c, d] = [g.next(), g.next(), g.next(), g.next()];
        if (a < p.drop && !(p.keep && mod(h.t, 4) < 1e-6)) continue;
        const n = b < p.split ? 2 : c < p.roll ? 3 : 1;
        const early = d < p.push && h.t >= 0.25 ? 0.25 : 0;
        for (let k = 0; k < n; k++) hits.push({ t: h.t - early + (k * h.d) / n, d: h.d / n, v: h.v * (k ? 0.75 : 1) });
      }
      hits.sort((x, y) => x.t - y.t);
      return { out: { hits, len: src.len } };
    },
  }),
  node({
    type: 'rhythmops',
    cat: 'rhythm',
    name: 'Combine rhythms',
    blurb: 'Layer two rhythms, or play one only where the other rests.',
    words: 'merge answer call response and or invert gaps speed',
    params: { op: choice('How', 'Fill the gaps', ['Layer', 'Fill the gaps', 'Only together', 'One after the other', 'Hold notes', 'Twice as fast', 'Half as fast', 'Reverse']) },
    inputs: { a: { type: 'rhythm', label: 'A' }, b: { type: 'rhythm', label: 'B', optional: true } },
    outputs: { out: out('rhythm', 'Rhythm') },
    pass: ['a', 'out'],
    run: ({ p, in: { a, b } }) => {
      const A = a as Rhythm;
      const same = (h: Hit, hs: Hit[]) => hs.some((g) => Math.abs(g.t - h.t) < 0.01);
      const scale = (k: number) => ({ hits: A.hits.map((h) => ({ ...h, t: h.t * k, d: h.d * k })), len: A.len * k });
      switch (p.op) {
        case 'Hold notes':
          return { out: { len: A.len, hits: A.hits.map((h, i) => ({ ...h, d: Math.max(0.05, (A.hits[i + 1]?.t ?? A.len) - h.t) })) } };
        case 'Twice as fast':
          return { out: scale(0.5) };
        case 'Half as fast':
          return { out: scale(2) };
        case 'Reverse':
          return { out: { len: A.len, hits: A.hits.map((h) => ({ ...h, t: Math.max(0, A.len - h.t - h.d) })).reverse() } };
      }
      if (p.op === 'One after the other') return { out: { len: A.len + (b?.len ?? 0), hits: [...A.hits, ...(b?.hits ?? []).map((h: Hit) => ({ ...h, t: h.t + A.len }))] } };
      if (p.op === 'Fill the gaps') {
        // Without B, answer A on the empty half-beats.
        const B: Rhythm = b ? fitRhythm(b, A.len) : { len: A.len, hits: Array.from({ length: Math.floor(A.len * 2) }, (_, i) => ({ t: i / 2, d: 0.5, v: accent(i / 2, 4) * 0.8 })) };
        return { out: { len: A.len, hits: B.hits.filter((h) => !A.hits.some((g) => h.t > g.t - 0.01 && h.t < g.t + Math.min(g.d, 0.5) - 0.01)) } };
      }
      const B = b ? fitRhythm(b, A.len) : { hits: [] as Hit[], len: A.len };
      const hits = p.op === 'Only together' ? A.hits.filter((h) => same(h, B.hits)) : [...A.hits, ...B.hits.filter((h) => !same(h, A.hits))].sort((x, y) => x.t - y.t);
      return { out: { hits, len: A.len } };
    },
  }),
);
