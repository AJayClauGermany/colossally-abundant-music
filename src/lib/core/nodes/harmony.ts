import { register } from '../graph';
import { Rng } from '../rng';
import { buildChord, chordAt, clamp, degreeToPitch, fitScale, loopHarmony, mod, NOTE_NAMES, parseRoman, pc, SCALE_NAMES, SCALES, scalePcs, snapPitch, type ChordSpec } from '../theory';
import type { Chord, Clip, Harmony, Note, Rhythm } from '../types';
import { at, beatsPerBar, bool, choice, finish, fitRhythm, float, int, node, out, pct, pitch, seed, text } from './kit';

export const keyParam = (def = 0) => choice('Key', def, NOTE_NAMES.map((n, i) => [i, n] as const));
export const scaleParam = (def = 'Major') => choice('Scale', def, SCALE_NAMES);

const PROGRESSIONS: Record<string, string> = {
  'Four chords': 'I V vi IV',
  'Sad four chords': 'vi IV I V',
  'Doo-wop': 'I vi IV V',
  Pachelbel: 'I V vi iii IV I IV V',
  'Jazz turnaround': 'ii7 V7 Imaj7 vi7',
  'Circle of fifths': 'vi7 ii7 V7 Imaj7 IVmaj7 vii° III7 vi',
  'Royal road': 'IVmaj7 V7 iii7 vi',
  'Twelve-bar blues': 'I7 IV7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7',
  'Minor epic': 'i VI III VII',
  'Minor ballad': 'i iv VII III VI ii° V i',
  Andalusian: 'i VII VI V',
  'Dorian groove': 'i IV i IV',
  'Lydian float': 'I II I II',
  'Mixolydian rock': 'I bVII IV I',
  'Film wonder': 'I bVI bVII I',
  'Chromatic drama': 'i bVI III bII i iv V7 i',
  'Gospel climb': 'I I7 IV iv I V7 I V7',
  'Creeping line': 'I III7 IV iv',
  'Two chords': 'I IV',
  Drone: 'I',
};

const lay = (specs: ChordSpec[], key: number, scale: number[], each: number): Harmony => ({ chords: specs.map((s, i) => buildChord(s, key, scale, i * each, each)), len: specs.length * each });

/** How often one step of the scale leads to another in tonal music (I ii iii IV V vi vii). */
const NEXT: number[][] = [
  [0.4, 2, 0.8, 4, 4, 3, 0.4],
  [0.5, 0.2, 0.4, 0.6, 6, 0.6, 1],
  [0.3, 0.7, 0.1, 3, 0.4, 4, 0.1],
  [2.5, 1.8, 0.4, 0.3, 4.5, 0.7, 0.5],
  [5, 0.3, 0.4, 1, 0.4, 3, 0.1],
  [0.5, 3.5, 1, 4, 1.8, 0.2, 0.1],
  [5, 0.1, 1, 0.1, 0.5, 1, 0.05],
];

register(
  node({
    type: 'progression',
    cat: 'harmony',
    name: 'Chord progression',
    blurb: 'A list of chords. Pick a classic one or type your own.',
    help: 'Type Roman numerals: I V vi IV. Capitals are major, small letters are minor. You can add 7, maj7, sus4, ° and b, as in bVII or ii7. The same numerals work in any key.',
    words: 'roman numerals pop jazz blues chords preset',
    params: {
      preset: choice('Progression', 'Four chords', [...Object.keys(PROGRESSIONS), 'My own']),
      own: text('Chords', 'I V vi IV', { when: (p) => p.preset === 'My own' }),
      key: keyParam(),
      scale: scaleParam(),
      each: float('Beats per chord', 4, 0.5, 32, { step: 0.5 }),
      turn: int('Start from chord', 0, 0, 15, { more: true }),
    },
    inputs: {},
    outputs: { out: out('harmony', 'Chords') },
    run: ({ p }) => {
      const specs = parseRoman(p.preset === 'My own' ? p.own : PROGRESSIONS[p.preset]);
      if (!specs.length) throw new Error('Type chords as Roman numerals, for example: I V vi IV');
      return { out: lay(specs.map((_, i) => at(specs, i + p.turn)), p.key, SCALES[p.scale], p.each) };
    },
  }),
  node({
    type: 'chordwalk',
    cat: 'harmony',
    name: 'Chord maker',
    blurb: 'Invents a progression that leads somewhere and comes home.',
    help: 'It moves between chords as often as real songs do, then ends each phrase on a proper cadence. “Adventure” makes unusual moves likelier and “Colour” adds sevenths and borrowed chords.',
    words: 'random chords generate markov functional grammar cadence',
    params: {
      seed: seed(),
      key: keyParam(),
      scale: scaleParam(),
      bars: int('Bars', 8, 1, 64),
      perBar: choice('Changes', 1, [[0.5, 'Every 2 bars'], [1, 'Every bar'], [2, 'Twice a bar']]),
      adventure: pct('Adventure', 0.25),
      colour: pct('Colour', 0.2),
      end: choice('End on', 'Home', ['Home', 'Tension', 'Anything']),
      beatsPerBar,
    },
    inputs: { hints: { type: 'numbers', label: 'Steer with numbers', optional: true, hint: 'One number per chord. Replaces the dice.' } },
    outputs: { out: out('harmony', 'Chords') },
    run: ({ p, in: { hints } }) => {
      const r = new Rng(p.seed, 401);
      const scale = SCALES[p.scale];
      const seven = scale.length === 7;
      const steps = Math.min(7, scale.length);
      const each = p.beatsPerBar / p.perBar;
      const n = Math.max(1, Math.round(p.bars * p.perBar));
      const phrase = n >= 8 ? 4 * Math.max(1, Math.round(p.perBar)) : n;
      const u = (i: number) => {
        const d = r.next();
        if (!hints?.length) return d;
        const h = at(hints as number[], i);
        return h >= 0 && h < 1 ? h : mod(h * 0.6180339887, 1);
      };
      const degs: number[] = [];
      for (let i = 0; i < n; i++) {
        const phraseEnd = (i + 1) % phrase === 0;
        const last = i === n - 1;
        if (i === 0) {
          u(i);
          degs.push(r.chance(p.adventure * 0.7) ? r.pick([5, 3, 1]) % steps : 0);
          continue;
        }
        const prev = degs[i - 1];
        const w = Array.from({ length: steps }, (_, d) => {
          let x = (NEXT[prev]?.[d] ?? 1) ** (1 - 0.75 * p.adventure);
          if (last && p.end === 'Home') x *= d === 0 ? 40 : 0.02;
          else if (last && p.end === 'Tension') x *= d === 4 % steps ? 40 : 0.02;
          else if (phraseEnd) x *= d === 4 % steps ? 4 : d === 0 ? 2 : d === 3 ? 1.5 : 0.5;
          if (i === n - 2 && p.end === 'Home') x *= d === 4 % steps ? 6 : d === 3 % steps ? 2 : d === 0 ? 0.05 : 0.5;
          if (d === prev) x *= 0.3;
          return x;
        });
        let q = u(i) * w.reduce((a, b) => a + b, 0);
        let d = 0;
        while (d < steps - 1 && (q -= w[d]) >= 0) d++;
        degs.push(d);
      }
      // Bring back the opening in the third phrase, as songs do.
      if (phrase < n && r.chance(0.75)) for (let i = 0; i < phrase - 1; i++) if (phrase * 2 + i < n - 2) degs[phrase * 2 + i] = degs[i];
      const chords = degs.map((deg, i): Chord => {
        const spec: ChordSpec = { deg, acc: 0, quality: null, ext: '', inv: 0 };
        const [a, b, c] = [r.next(), r.next(), r.next()];
        const minorish = scale.includes(3) && !scale.includes(4);
        if (a < p.colour * 1.1) spec.ext = b < 0.25 && c < p.colour ? '9' : '7';
        else if (b < 0.12 + p.adventure * 0.2 && i > 0 && i < n - 1) spec.inv = 1;
        if (seven) {
          // The dominant of a minor key borrows its major third when it is heading home.
          if (minorish && deg === 4 && mod(degs[i + 1] ?? 0, steps) === 0) Object.assign(spec, { quality: 'maj', ext: spec.ext && '7' });
          else if (c < p.colour * 0.45 && i > 0 && i < n - 1) {
            const next = degs[i + 1];
            if (!minorish && deg === 3) Object.assign(spec, { quality: 'min', ext: '', inv: 0 });
            else if (!minorish && deg === 6) Object.assign(spec, { acc: -1, quality: 'maj', ext: '', inv: 0 });
            else if (next === 4 && deg === 1) Object.assign(spec, { quality: 'maj', ext: '7', inv: 0 });
          }
        }
        return buildChord(spec, p.key, scale, i * each, each);
      });
      return { out: { chords, len: n * each } };
    },
  }),
  node({
    type: 'numberchords',
    cat: 'harmony',
    name: 'Numbers to chords',
    blurb: 'Each number picks a chord from the key.',
    words: 'convert degrees',
    params: {
      key: keyParam(),
      scale: scaleParam(),
      each: float('Beats per chord', 4, 0.5, 32, { step: 0.5 }),
      kind: choice('Chord kind', 'Triads', ['Triads', 'Sevenths', 'Ninths', 'Stacked fourths', 'Power']),
      limit: int('At most', 16, 1, 128),
    },
    inputs: { x: { type: 'numbers', label: 'Numbers' }, r: { type: 'rhythm', label: 'Change when', optional: true } },
    outputs: { out: out('harmony', 'Chords') },
    run: ({ p, in: { x, r } }) => {
      const xs = x as number[];
      const scale = SCALES[p.scale];
      const unit = xs.every((v) => v >= 0 && v <= 1) && !xs.every(Number.isInteger);
      const n = r ? Math.min(p.limit, (r as Rhythm).hits.length) : Math.min(p.limit, xs.length);
      if (!n) throw new Error('The rhythm is empty');
      const chords: Chord[] = [];
      const hits = (r as Rhythm | undefined)?.hits;
      for (let i = 0; i < n; i++) {
        const v = at(xs, i);
        const deg = mod(unit ? Math.floor(v * scale.length * 0.9999) : Math.round(v), scale.length);
        const t = hits ? (i === 0 ? 0 : hits[i].t) : i * p.each;
        const d = hits ? (i + 1 < n ? hits[i + 1].t : r.len) - t : p.each;
        const c = buildChord({ deg, acc: 0, quality: null, ext: p.kind === 'Sevenths' ? '7' : p.kind === 'Ninths' ? '9' : '', inv: 0 }, p.key, scale, t, d);
        if (p.kind === 'Stacked fourths') c.tones = [0, 3, 6, 9].map((k) => pc(p.key + degreeToPitch(0, scale, deg + k)));
        if (p.kind === 'Power') {
          c.tones = [c.tones[0], pc(c.tones[0] + 7)];
          c.scale = fitScale(c.scale, c.tones.map((x) => mod(x - c.key, 12)));
        }
        chords.push(c);
      }
      return { out: { chords, len: hits ? r.len : n * p.each } };
    },
  }),
  node({
    type: 'reharm',
    cat: 'harmony',
    name: 'Recolour chords',
    blurb: 'Swaps some chords for close relatives and adds richer notes.',
    words: 'reharmonise substitute jazz tritone relative sevenths borrow',
    params: { seed: seed(), swap: pct('Swap for a relative', 0.25), sevenths: pct('Add sevenths', 0.4), sus: pct('Suspend', 0.1), approach: pct('Add approach chords', 0.15, { hint: 'Splits a chord so its second half leads into the next one.' }) },
    inputs: { h: { type: 'harmony', label: 'Chords' } },
    outputs: { out: out('harmony', 'Chords') },
    pass: ['h', 'out'],
    run: ({ p, in: { h } }) => {
      const H = h as Harmony;
      const r = new Rng(p.seed, 402);
      const res: Chord[] = [];
      H.chords.forEach((c, i) => {
        const [a, b, s, q, dir] = [r.next(), r.next(), r.next(), r.next(), r.next()];
        const pcs = scalePcs(c);
        const root0 = pcs.indexOf(c.tones[0]);
        let tones = c.tones.slice();
        const stack = (idx: number, n: number) => Array.from({ length: n }, (_, k) => pcs[mod(idx + 2 * k, pcs.length)]);
        let root = root0;
        if (a < p.swap && root0 >= 0 && i > 0 && pcs.length === 7) {
          root = mod(root0 + (dir < 0.6 ? -2 : 2), 7);
          tones = stack(root, 3);
        }
        if (b < p.sevenths && root >= 0 && tones.length < 4 && pcs.length === 7) tones = [...tones, pcs[mod(root + 6, 7)]];
        if (s < p.sus && root >= 0 && pcs.length === 7) tones[1] = pcs[mod(root + (dir < 0.5 ? 3 : 1), 7)];
        const changed = tones.join() !== c.tones.join();
        const main: Chord = { ...c, tones: [...new Set(tones)], bass: changed ? tones[0] : c.bass, label: changed ? c.label + '*' : c.label };
        const next = H.chords[(i + 1) % H.chords.length];
        if (q < p.approach && c.d >= 2) {
          const target = next.tones[0];
          const five = pc(target + 7);
          const dom = [five, pc(five + 4), pc(five + 7), pc(five + 10)];
          res.push({ ...main, d: c.d / 2 });
          const off = dom.map((x) => mod(x - c.key, 12));
          res.push({ t: c.t + c.d / 2, d: c.d / 2, key: c.key, scale: [...new Set([...c.scale.filter((x) => !off.some((o) => mod(o - x, 12) === 1 || mod(x - o, 12) === 1)), ...off])].sort((x, y) => x - y), tones: dom, bass: five, label: 'V7→' });
        } else res.push(main);
      });
      return { out: { chords: res, len: H.len } };
    },
  }),
  node({
    type: 'harmonise',
    cat: 'harmony',
    name: 'Find chords for a melody',
    blurb: 'Listens to notes and works out chords that fit under them.',
    words: 'harmonise accompany detect',
    params: { each: float('Beats per chord', 4, 1, 16, { step: 1 }), key: choice('Key', 'Guess', ['Guess', ...NOTE_NAMES]), scale: scaleParam(), sevenths: bool('Use sevenths', false) },
    inputs: { notes: { type: 'notes', label: 'Notes' } },
    outputs: { out: out('harmony', 'Chords') },
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const scale = SCALES[p.scale];
      const weight = new Array(12).fill(0);
      for (const n of c.notes) weight[pc(n.p)] += n.d;
      let key = NOTE_NAMES.indexOf(p.key);
      if (key < 0) {
        let best = -Infinity;
        for (let k = 0; k < 12; k++) {
          const s = scale.reduce((a, x, i) => a + weight[mod(x + k, 12)] * (i === 0 ? 1.4 : x === 7 ? 1.2 : 1), 0);
          if (s > best) [best, key] = [s, k];
        }
      }
      const count = clamp(Math.ceil(c.len / p.each - 1e-6), 1, 512);
      const steps = Math.min(7, scale.length);
      const options = Array.from({ length: steps }, (_, deg) => buildChord({ deg, acc: 0, quality: null, ext: p.sevenths ? '7' : '', inv: 0 }, key, scale, 0, p.each));
      // Viterbi: best path balancing "fits the notes" with "moves the way chords like to move".
      const score: number[][] = [];
      const back: number[][] = [];
      for (let i = 0; i < count; i++) {
        const a = i * p.each;
        const local = new Array(12).fill(0);
        for (const n of c.notes) {
          const o = Math.min(n.t + n.d, a + p.each) - Math.max(n.t, a);
          if (o > 0) local[pc(n.p)] += o * (n.t <= a + 0.01 ? 1.5 : 1);
        }
        const total = local.reduce((x, y) => x + y, 0) || 1;
        score.push([]);
        back.push([]);
        options.forEach((o, d) => {
          const fit = (o.tones.reduce((s, t, k) => s + local[t] * (k === 0 ? 1.15 : 1), 0) / total) * 4;
          let best = i === 0 ? (d === 0 ? 1 : 0) : -Infinity;
          let from = 0;
          if (i) for (let q = 0; q < steps; q++) {
            const s = score[i - 1][q] + Math.log((NEXT[q]?.[d] ?? 1) + 0.2) * 0.35;
            if (s > best) [best, from] = [s, q];
          }
          score[i][d] = best + fit + (i === count - 1 && d === 0 ? 0.8 : 0);
          back[i][d] = from;
        });
      }
      let d = score[count - 1].indexOf(Math.max(...score[count - 1]));
      const path = new Array(count);
      for (let i = count - 1; i >= 0; i--) {
        path[i] = d;
        d = back[i][d];
      }
      return { out: { chords: path.map((k, i) => ({ ...options[k], t: i * p.each, d: p.each })), len: count * p.each } };
    },
  }),
  node({
    type: 'chordops',
    cat: 'harmony',
    name: 'Shape chords',
    blurb: 'Change key, speed, order or length of a progression.',
    words: 'modulate key change rotate stretch reverse loop repeat transpose',
    params: {
      up: int('Move key by', 0, -12, 12, { unit: 'semitones' }),
      each: int('Shift key each repeat', 0, -6, 6, { unit: 'semitones' }),
      repeat: int('Repeat', 1, 1, 32),
      speed: choice('Speed', 1, [[0.25, 'Quarter'], [0.5, 'Half'], [1, 'Normal'], [2, 'Double']]),
      reverse: bool('Backwards', false),
    },
    inputs: { h: { type: 'harmony', label: 'Chords' } },
    outputs: { out: out('harmony', 'Chords') },
    pass: ['h', 'out'],
    run: ({ p, in: { h } }) => {
      const H = h as Harmony;
      const base = p.reverse ? H.chords.map((c) => ({ ...c, t: H.len - c.t - c.d })).reverse() : H.chords;
      const chords: Chord[] = [];
      const len = H.len / p.speed;
      for (let i = 0; i < p.repeat; i++) {
        const s = p.up + i * p.each;
        for (const c of base) chords.push({ ...c, t: i * len + c.t / p.speed, d: c.d / p.speed, key: pc(c.key + s), tones: c.tones.map((x) => pc(x + s)), bass: pc(c.bass + s) });
      }
      return { out: { chords, len: len * p.repeat } };
    },
  }),
  node({
    type: 'chain-chords',
    cat: 'harmony',
    name: 'Join chords',
    blurb: 'Plays chord progressions one after another, in any order you type.',
    words: 'sequence sections verse chorus chain',
    params: { plan: text('Order', 'AABA', { hint: 'Letters are the inputs. AABA plays A twice, then B, then A.' }) },
    inputs: { a: { type: 'harmony', label: 'A' }, b: { type: 'harmony', label: 'B', optional: true }, c: { type: 'harmony', label: 'C', optional: true }, d: { type: 'harmony', label: 'D', optional: true } },
    outputs: { out: out('harmony', 'Chords') },
    pass: ['a', 'out'],
    run: ({ p, in: i }) => {
      const chords: Chord[] = [];
      let t = 0;
      for (const ch of String(p.plan).toLowerCase().replace(/[^a-d]/g, '') || 'a') {
        const h = (i[ch] ?? i.a) as Harmony;
        for (const c of h.chords) chords.push({ ...c, t: t + c.t });
        t += h.len;
      }
      return { out: { chords, len: t } };
    },
  }),
  node({
    type: 'playchords',
    cat: 'harmony',
    name: 'Play chords',
    blurb: 'Turns chords into notes, moving each finger as little as possible.',
    words: 'voicing pad strum comp block voice leading accompaniment',
    params: {
      style: choice('Style', 'Held', ['Held', 'Strummed', 'Open and wide', 'Pulse', 'Off-beat', 'Broken']),
      seed: seed('Seed', 1, { more: true }),
      centre: pitch('Around', 60),
      size: int('Notes', 4, 2, 7),
      loud: pct('Loudness', 0.6),
      gate: pct('Note length', 0.95),
      len: float('Total beats', 0, 0, 1024, { more: true, hint: '0 uses the length of the chords.' }),
    },
    inputs: { h: { type: 'harmony', label: 'Chords' }, r: { type: 'rhythm', label: 'Rhythm', optional: true } },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { h, r } }) => {
      const len = p.len || h.len;
      const H = loopHarmony(h, len);
      const g = new Rng(p.seed, 403);
      const rhythm: Rhythm | undefined = r
        ? fitRhythm(r, len)
        : p.style === 'Pulse' || p.style === 'Off-beat'
          ? { len, hits: Array.from({ length: Math.floor(len) }, (_, i) => ({ t: i + (p.style === 'Off-beat' ? 0.5 : 0), d: p.style === 'Off-beat' ? 0.5 : 1, v: 0.8 })) }
          : undefined;
      const notes: Note[] = [];
      let prev: number[] | null = null;
      for (const c of H.chords) {
        const v = voicing(c, p.centre, p.size, prev, p.style === 'Open and wide');
        prev = v;
        const emit = (t: number, d: number, vel: number) =>
          v.forEach((q, i) => {
            const lag = p.style === 'Strummed' ? i * 0.035 : 0;
            notes.push({ t: t + lag, d: Math.max(0.05, d * p.gate - lag), p: q, v: clamp(vel * (i === v.length - 1 ? 1 : 0.86) * g.range(0.95, 1.04), 0.02, 1) });
          });
        if (rhythm) {
          for (const x of rhythm.hits) if (x.t >= c.t - 1e-6 && x.t < c.t + c.d - 1e-6) emit(x.t, Math.min(x.d, c.t + c.d - x.t), p.loud * (0.35 + 0.8 * x.v));
        } else if (p.style === 'Broken') {
          const order = [0, 2, 1, 3, 2, 1, 3, 2];
          for (let t = 0, k = 0; t < c.d - 1e-6; t += 0.5, k++) notes.push({ t: c.t + t, d: Math.min(0.5 + p.gate, c.d - t), p: v[order[k % 8] % v.length], v: p.loud * (k % 4 === 0 ? 1 : 0.8) });
        } else emit(c.t, c.d, p.loud);
      }
      return { out: finish(notes, len) };
    },
  }),
  node({
    type: 'fitchords',
    cat: 'harmony',
    name: 'Fit notes to chords',
    blurb: 'Nudges notes so they agree with the chords underneath.',
    words: 'snap scale quantize quantise pitch correct harmony',
    params: { to: choice('Allow', 'Scale notes', ['Scale notes', 'Chord notes', 'Chord on the beat, scale between']), amount: pct('Strength', 1), seed: seed('Seed', 1, { more: true }) },
    inputs: { notes: { type: 'notes', label: 'Notes' }, h: { type: 'harmony', label: 'Chords' } },
    outputs: { out: out('notes', 'Notes') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 404);
      return {
        out: {
          ...c,
          notes: c.notes.map((n) => {
            if (!r.chance(p.amount) || (n.i !== undefined && c.voices?.[n.i]?.drums)) return n;
            const ch = chordAt(h, n.t);
            const strong = Math.abs(n.t - Math.round(n.t)) < 0.02;
            const pcs = p.to === 'Chord notes' || (p.to !== 'Scale notes' && strong) ? ch.tones : scalePcs(ch);
            return { ...n, p: snapPitch(n.p, pcs) };
          }),
        },
      };
    },
  }),
);

/** Picks the voicing nearest the previous one, close to `centre`, with `size` notes. */
export function voicing(c: Chord, centre: number, size: number, prev: number[] | null, open = false): number[] {
  const tones = c.tones;
  let best: number[] = [];
  let cost = Infinity;
  for (let s = 0; s < tones.length; s++) {
    for (const shift of [-12, 0, 12]) {
      const v: number[] = [];
      let q = snapPitch(centre - size * 1.6 + shift, [tones[s]], true);
      v.push(q);
      for (let k = 1; v.length < size; k++) {
        const t = tones[mod(s + (open ? k * 2 : k), tones.length)];
        let nx = q + mod(t - q, 12);
        if (nx === q) nx += 12;
        q = nx;
        v.push(q);
      }
      // Muddy low clusters are avoided by lifting the second note.
      if (v[0] < 48 && v[1] - v[0] < 5) v[1] += 12;
      v.sort((a, b) => a - b);
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      let k = Math.abs(mean - centre) * 0.8;
      if (prev) k += v.reduce((a, x) => a + Math.min(...prev.map((y) => Math.abs(x - y))), 0);
      if (k < cost) [cost, best] = [k, v];
    }
  }
  return [...new Set(best)];
}
