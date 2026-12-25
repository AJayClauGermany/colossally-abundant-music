import { register } from '../graph';
import { DRUMS } from '../gm';
import { Rng } from '../rng';
import { clamp, mod } from '../theory';
import type { Clip, Grid, Note, Rhythm, Voice } from '../types';
import { beatsPerBar, choice, finish, fitClip, float, int, node, out, pct, seed, voice } from './kit';
import { stepParam } from './patterns';
import { euclid } from './rhythm';

export const drumVoice = (name = 'Drums'): Voice[] => [voice(name, 0, { drums: true, vol: 0.85, reverb: 0.12 })];
const drumParam = (def = 36) => ({ kind: 'drum' as const, label: 'Drum', def, min: 35, max: 81 });

/** One bar of sixteenths per lane. Capital X is an accent, o a ghost note, ? an option. */
const STYLES: Record<string, Record<number, string>> = {
  Rock: { 36: 'X.....?.X.?.....', 38: '....X..o....X..?', 42: 'x.x.x.x.x.x.x.x.' },
  Pop: { 36: 'X......xX.?.....', 38: '....X.......X...', 39: '............?...', 42: 'xoxoxoxoxoxoxoxo' },
  'Four on the floor': { 36: 'X...X...X...X...', 39: '....X.......X...', 42: 'o.o.o.o.o.o.o.o.', 46: '..x...x...x...x.' },
  'Hip-hop': { 36: 'X.....?x..x..?..', 38: '....X..o.o..X...', 42: 'x.x.x.xxx.x.x?x.' },
  Trap: { 36: 'X.....x...?x....', 39: '........X.......', 42: 'xxx?xxxxxx?xxxxx', 46: '..............?.' },
  Funk: { 36: 'X..x..x...x..x..', 38: '....X..o.o.oX..o', 42: 'xxxxxxxxxxxxxxxx', 46: '..............x.' },
  'Bossa nova': { 36: 'X..xx..xX..xx..x', 37: 'x..x..x...x..x..', 42: 'xoxoxoxoxoxoxoxo' },
  Reggae: { 36: '........X.......', 37: '........x.....?.', 42: '..x...x...x...xo' },
  'Jazz swing': { 51: 'x...x..xx...x..x', 44: '....x.......x...', 36: 'o.......o.......', 38: '.......?..?.....' },
  'Drum and bass': { 36: 'X.........x..?..', 38: '....X..o.o..X..o', 42: 'x.x.x.x.x.x.x.x.' },
  Waltz: { 36: 'X...........', 38: '....x...x...', 42: 'x...x...x...' },
  Samba: { 36: 'x..xX..xx..xX..x', 38: 'x.ox.o.xo.x.ox.o', 70: 'xoxxxoxxxoxxxoxx', 56: '?...?..?.?...?..' },
  March: { 36: 'X...x...X...x...', 38: 'x.xxx.x.x.xxxxxx', 49: '?...............' },
  Tribal: { 41: 'X..x..x.X..x..x.', 45: '..x..x....x..x.x', 60: 'x.xx.xx.x.xx.xx.', 70: 'x.x.x.x.x.x.x.x.' },
  Ambient: { 51: '?.......x.....?.', 81: '....?...........', 70: 'o...o...o...o...' },
  Breakbeat: { 36: 'X.x.......xx....', 38: '....X..o.o..X..o', 51: 'x.x.x.x.x.x.x.x.' },
};

const LANES: Record<string, number[]> = {
  'Drum kit': [36, 38, 42, 46, 45, 48, 39, 51, 49, 41, 50, 56],
  'Hand drums': [64, 63, 62, 61, 60, 70, 75, 69, 77, 76, 67, 81],
  'Clicks and bells': [77, 76, 75, 37, 56, 68, 67, 80, 81, 53, 54, 51],
};

register(
  node({
    type: 'drumbeat',
    cat: 'drums',
    name: 'Drum beat',
    blurb: 'A full drum part in a style, with changes and fills from the seed.',
    words: 'drum kit pattern groove rock jazz techno house trap percussion',
    params: {
      style: choice('Style', 'Rock', Object.keys(STYLES)),
      seed: seed(),
      bars: int('Bars', 8, 1, 256),
      energy: pct('Energy', 0.6),
      vary: pct('Variation', 0.3),
      fills: choice('Fill every', 4, [[0, 'Never'], [2, '2 bars'], [4, '4 bars'], [8, '8 bars']]),
      crash: pct('Crash after a fill', 0.6, { more: true }),
      swing: pct('Swing', 0, { more: true }),
    },
    inputs: {},
    outputs: { out: out('notes', 'Drums') },
    run: ({ p }) => {
      const g = new Rng(p.seed, 701);
      const lanes = Object.entries(STYLES[p.style]).map(([d, s]) => [+d, s] as const);
      const steps = lanes[0][1].length;
      const bpb = steps / 4;
      const options = new Map<string, boolean>();
      const notes: Note[] = [];
      let crashNext = false;
      for (let b = 0; b < p.bars; b++) {
        const fill = p.fills > 0 && (b + 1) % p.fills === 0 && p.bars > 1;
        const fillFrom = fill ? steps - g.pick([4, 4, 6, 8]) : steps;
        for (const [d, s] of lanes) {
          for (let i = 0; i < steps; i++) {
            const c = s[i];
            const roll = g.next();
            const soft = g.range(0.93, 1.05);
            if (i >= fillFrom && d !== 36) continue;
            let v = c === 'X' ? 0.95 : c === 'x' ? 0.72 : c === 'o' ? 0.34 : 0;
            if (c === '?') {
              // Optional hits stay the same from bar to bar unless variation says otherwise.
              const k = `${d}.${i}`;
              if (!options.has(k)) options.set(k, roll < 0.25 + p.energy * 0.5);
              if (options.get(k) !== roll < p.vary * 0.5) v = 0.6;
            } else if (c === '.' && roll < p.vary * p.energy * 0.09 && i % 2 === 0) v = 0.42;
            else if (v && c !== 'X' && roll > 1 - p.vary * 0.18) v = 0;
            if (c === 'o' && p.energy < 0.35) v = 0;
            if (d === 42 && v && i % 4 === 0) v *= 1.12;
            if (v) push(d, b, i, v * soft);
          }
        }
        if (crashNext) push(49, b, 0, 0.8);
        crashNext = false;
        if (fill) {
          const kind = g.int(0, 3);
          for (let i = fillFrom; i < steps; i++) {
            if (!g.chance(0.55 + p.energy * 0.45) && i !== steps - 2) continue;
            const u = (i - fillFrom) / (steps - fillFrom);
            const d = kind === 0 ? 38 : kind === 1 ? [50, 48, 45, 41][Math.floor(u * 4)] : kind === 2 ? g.pick([38, 48, 45, 41]) : i % 2 ? 36 : 38;
            push(d, b, i, 0.55 + 0.4 * u);
          }
          crashNext = g.chance(p.crash);
        }
      }
      function push(d: number, b: number, i: number, v: number) {
        const sw = i % 4 === 2 ? p.swing * 0.33 * 0.5 : i % 2 ? p.swing * 0.08 : 0;
        notes.push({ t: b * bpb + i / 4 + sw, d: 0.2, p: d, v: clamp(v * (0.5 + 0.55 * p.energy), 0.03, 1), i: 0 });
      }
      return { out: finish(notes, p.bars * bpb, drumVoice()) };
    },
  }),
  node({
    type: 'drumhit',
    cat: 'drums',
    name: 'Play a drum',
    blurb: 'Plays one drum with any rhythm.',
    words: 'kick snare hat rhythm to notes single',
    params: { drum: drumParam(), loud: pct('Loudness', 0.85) },
    inputs: { r: { type: 'rhythm', label: 'Rhythm' } },
    outputs: { out: out('notes', 'Drum') },
    run: ({ p, in: { r } }) => {
      const R = r as Rhythm;
      return { out: finish(R.hits.map((h) => ({ t: h.t, d: Math.min(0.25, h.d), p: p.drum, v: clamp(p.loud * (0.2 + 0.95 * h.v), 0.02, 1), i: 0 })), R.len, drumVoice(DRUMS[p.drum] ?? 'Drum')) };
    },
  }),
  node({
    type: 'drumgrid',
    cat: 'drums',
    name: 'Grid to drums',
    blurb: 'Each row of a grid plays a different drum. Cellular automata make great drummers.',
    words: 'step sequencer pattern wolfram beat',
    params: { kit: choice('Drums', 'Drum kit', Object.keys(LANES)), step: stepParam(), rows: int('Rows to use', 6, 1, 12), only: choice('Play', 'When a cell turns on', ['When a cell turns on', 'Every filled cell']), loud: pct('Loudness', 0.75) },
    inputs: { grid: { type: 'grid', label: 'Grid' } },
    outputs: { out: out('notes', 'Drums') },
    run: ({ p, in: { grid } }) => {
      const g = grid as Grid;
      const kit = LANES[p.kit];
      const notes: Note[] = [];
      const n = Math.min(p.rows, g.h);
      for (let y = 0; y < n; y++) {
        const row = g.h - 1 - Math.floor((y * g.h) / n);
        for (let x = 0; x < g.w; x++) {
          const on = g.data[row * g.w + x] > 0.5;
          const was = x > 0 && g.data[row * g.w + x - 1] > 0.5;
          if (on && (p.only === 'Every filled cell' || !was)) notes.push({ t: x * p.step, d: Math.min(0.25, p.step), p: kit[y], v: clamp(p.loud * (x % 4 === 0 ? 1.1 : 0.8), 0.02, 1), i: 0 });
        }
      }
      return { out: finish(notes, g.w * p.step, drumVoice()) };
    },
  }),
  node({
    type: 'polyrhythm',
    cat: 'drums',
    name: 'Hand percussion',
    blurb: 'Several small drums, each with its own even rhythm. They lock together or drift apart.',
    words: 'polyrhythm euclidean conga african ensemble minimal',
    params: { seed: seed(), parts: int('Players', 4, 1, 10), kit: choice('Drums', 'Hand drums', Object.keys(LANES)), density: pct('Busy', 0.45), odd: pct('Odd lengths', 0.2, { hint: 'How likely a player loops over an uneven number of steps.' }), bars: int('Bars', 8, 1, 128), loud: pct('Loudness', 0.7), beatsPerBar },
    inputs: {},
    outputs: { out: out('notes', 'Drums') },
    run: ({ p }) => {
      const g = new Rng(p.seed, 702);
      const bar = p.beatsPerBar * 4;
      const total = p.bars * bar;
      const notes: Note[] = [];
      const kit = g.shuffle(LANES[p.kit]);
      for (let k = 0; k < p.parts; k++) {
        const steps = g.chance(p.odd) ? g.pick([5, 7, 9, 10, 11, 13]) : g.pick([bar, bar, bar / 2]);
        const hits = clamp(Math.round(steps * clamp(p.density * g.range(0.5, 1.4), 0.05, 0.8)), 1, steps);
        const pat = euclid(hits, steps, g.int(0, steps - 1));
        const level = g.range(0.55, 1);
        for (let i = 0; i < total; i++) if (pat[i % steps]) notes.push({ t: i / 4, d: 0.2, p: kit[k % kit.length], v: clamp(p.loud * level * (mod(i, 4) === 0 ? 1.05 : 0.8), 0.02, 1), i: 0 });
      }
      return { out: finish(notes, total / 4, drumVoice('Percussion')) };
    },
  }),
  node({
    type: 'drumswap',
    cat: 'drums',
    name: 'Notes to drums',
    blurb: 'Plays any melody on drums: low notes hit the kick, high notes the cymbals.',
    words: 'convert percussion map pitch',
    params: { kit: choice('Drums', 'Drum kit', Object.keys(LANES)), pieces: int('Drums to use', 5, 1, 12), loud: float('Loudness', 1, 0, 1.5) },
    inputs: { notes: { type: 'notes', label: 'Notes' } },
    outputs: { out: out('notes', 'Drums') },
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const ps = [...new Set(c.notes.map((n) => n.p))].sort((a, b) => a - b);
      const kit = LANES[p.kit].slice(0, p.pieces);
      return { out: fitClip(finish(c.notes.map((n) => ({ t: n.t, d: 0.2, p: kit[Math.floor((ps.indexOf(n.p) / ps.length) * kit.length)], v: clamp(n.v * p.loud, 0.02, 1), i: 0 })), c.len, drumVoice()), c.len) };
    },
  }),
);
