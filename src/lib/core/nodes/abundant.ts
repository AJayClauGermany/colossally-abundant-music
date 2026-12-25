import { register } from '../graph';
import { composeAbundant, PART_NAMES } from '../abundant/engine';
import { amProps, curveSettings, drivable, harmonySettings, mergeSettings, seedProps, type AmProp } from '../abundant/settings';
import { mix } from '../rng';
import { clamp, lerp } from '../theory';
import type { Harmony, Settings } from '../types';
import { choice, float, node, out, seed } from './kit';

const settingsIn = { settings: { type: 'settings', label: 'Settings', multi: true, optional: true } } as const;
const nameOptions = (ps: AmProp[]) => ps.map((p) => [p.p, p.c] as const);

/** Top of the range a wire sweeps through when Abundant Music itself has no limit. */
export function driveMax(p: AmProp): number {
  if (p.max !== undefined) return p.max;
  if (/Biases$/.test(p.p)) return 100;
  if (/Fractions$/.test(p.p)) return 100;
  if (/Volume|Send/.test(p.p)) return 1;
  if (p.p === 'tempoAdaptBias' || p.p === 'tempoAdaptRandomMultiplier') return 20;
  return 5;
}

register(
  node({
    type: 'abundant',
    cat: 'abundant',
    name: 'Abundant Music',
    blurb: 'The whole original composer in one node. The same seed gives the same song as the original site.',
    help: 'Use it as it is, or take it apart. Plug in your own chords or a melody shape, send its melody through other nodes, or keep only the drums.',
    words: 'per nyblom composer song original full classic',
    params: { seed: seed('Seed', 12345), settings: { kind: 'json', label: 'Settings', def: {}, hint: 'Every setting the original site has.' } },
    inputs: { ...settingsIn, h: { type: 'harmony', label: 'Chords', optional: true }, mel: { type: 'numbers', label: 'Melody shape', optional: true }, low: { type: 'numbers', label: 'Bass shape', optional: true } },
    outputs: {
      all: out('notes', 'Everything'),
      melody: out('notes', 'Melody'),
      inner1: out('notes', 'Inner 1'),
      inner2: out('notes', 'Inner 2'),
      bass: out('notes', 'Bass'),
      percussion: out('notes', 'Drums'),
      h: out('harmony', 'Chords'),
      timing: out('timing', 'Tempo and sections'),
    },
    run: ({ p, all, in: { h, mel, low } }) => {
      const s = mergeSettings([p.settings, ...(all.settings ?? []), ...(h ? [harmonySettings(h as Harmony)] : [])]);
      let song = composeAbundant(p.seed, s);
      if (mel || low) {
        const parts = song.timing.sections.filter((x) => x.kind < PART_NAMES.length).map((x) => x.kind);
        song = composeAbundant(p.seed, mergeSettings([s, curveSettings(parts, mel, low)]));
      }
      const { melody, inner1, inner2, bass, percussion } = song.lines;
      const lines = [melody, inner1, inner2, bass, percussion];
      let base = 0;
      const notes = lines.flatMap((l) => {
        const o = base;
        base += l.voices!.length;
        return l.notes.map((n) => ({ ...n, i: o + n.i! }));
      });
      const everything = { len: melody.len, voices: lines.flatMap((l) => l.voices!), notes: notes.sort((a, b) => a.t - b.t) };
      return { all: everything, melody, inner1, inner2, bass, percussion, h: song.harmony, timing: song.timing };
    },
  }),
  node({
    type: 'am-setting',
    cat: 'abundant',
    name: 'One setting by number',
    blurb: 'Lets a number turn one of Abundant Music’s knobs.',
    words: 'parameter control likelihood probability modulate',
    params: { what: choice('Setting', 'minorScaleLikelihood', nameOptions(drivable)), value: float('Amount', 0.5, 0, 1) },
    inputs: { prev: { type: 'settings', label: 'Add to', optional: true } },
    outputs: { out: out('settings', 'Settings') },
    pass: ['prev', 'out'],
    run: ({ p, in: { prev } }) => {
      const def = amProps.get(p.what)!;
      const v = lerp(def.min ?? 0, driveMax(def), p.value);
      const x = def.t === 3 ? p.value >= 0.5 : def.t === 0 ? Math.round(v) : v;
      return { out: { ...prev, [p.what]: def.t === 9 ? [x] : x } };
    },
  }),
  node({
    type: 'am-seeds',
    cat: 'abundant',
    name: 'Reroll one part',
    blurb: 'Keeps the song but rolls new dice for just one side of it, such as the melody or the drums.',
    words: 'seed override melody harmony drums tempo instruments change only',
    params: { what: choice('Reroll', 'Melody', ['Melody', 'Harmony', 'Bass', 'Inner voices', 'Drums', 'Instruments', 'Structure', 'Key and scale', 'Tempo', 'Effects']), seed: seed() },
    inputs: { prev: { type: 'settings', label: 'Add to', optional: true } },
    outputs: { out: out('settings', 'Settings') },
    pass: ['prev', 'out'],
    run: ({ p, in: { prev } }) => ({ out: { ...prev, ...rerollSeeds(p.what, p.seed) } }),
  }),
  node({
    type: 'am-seed',
    cat: 'abundant',
    name: 'One seed by number',
    blurb: 'Sets a single one of the original’s 75 seeds.',
    words: 'seed override specific',
    params: { what: choice('Seed for', 'melodyMotifSeed', nameOptions(seedProps)), seed: seed('Number') },
    inputs: { prev: { type: 'settings', label: 'Add to', optional: true } },
    outputs: { out: out('settings', 'Settings') },
    pass: ['prev', 'out'],
    run: ({ p, in: { prev } }) => ({ out: { ...prev, [p.what]: String(p.seed) } }),
  }),
  node({
    type: 'am-basics',
    cat: 'abundant',
    name: 'Song basics',
    blurb: 'Sets the mood, tempo, time signature and kind of instruments the composer may use.',
    words: 'tempo major minor waltz electronic acoustic key time signature',
    params: {
      scale: choice('Scale', 'Either', ['Either', 'Major', 'Minor']),
      key: choice('Key', -1, [[-1, 'Any'], ...['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].map((n, i) => [i, n] as const)]),
      meter: choice('Beats per bar', 'Any', ['Any', '2', '3', '4']),
      lo: float('Slowest', 60, 20, 300, { step: 1 }),
      hi: float('Fastest', 140, 20, 300, { step: 1 }),
      band: choice('Instruments', 'Any', ['Any', 'Acoustic', 'Electric', 'Electronic']),
      drums: float('Drums', 1, 0, 1),
    },
    inputs: { prev: { type: 'settings', label: 'Add to', optional: true } },
    outputs: { out: out('settings', 'Settings') },
    pass: ['prev', 'out'],
    run: ({ p, in: { prev } }) => {
      const s: Settings = { ...prev };
      if (p.scale !== 'Either') Object.assign(s, { minorScaleLikelihood: +(p.scale === 'Minor'), majorScaleLikelihood: +(p.scale === 'Major') });
      if (p.key >= 0) Object.assign(s, { setScaleBaseNote: true, scaleBaseNote: 60 + p.key });
      if (p.meter !== 'Any') for (const k of [2, 3, 4]) s[`timeSignature${k}Likelihood`] = +(p.meter === String(k));
      if (p.lo !== 60 || p.hi !== 140) s.tempoRange = [Math.min(p.lo, p.hi), Math.max(p.lo, p.hi)];
      if (p.band !== 'Any') for (const k of ['acoustic', 'electric', 'electronic']) s[`${k}Likelihood`] = +(p.band.toLowerCase() === k);
      if (p.drums < 1) s.percussionVolumeMultiplier = clamp(p.drums, 0, 1);
      return { out: s };
    },
  }),
);

const REROLL: Record<string, RegExp> = {
  Melody: /^melody(?!Instrument|Channel)/,
  Harmony: /^(harmony|modulation|tonicization|suspend)/,
  Bass: /^bass(?!Instrument|Channel)/,
  'Inner voices': /^(inner[12]Motif|innerHarmony|harmonyMotif)/,
  Drums: /^percussion/,
  Instruments: /(InstrumentSeed|instrumentTypeSeed|hannelDistribution)/,
  Structure: /^(songStructure|phraseGroup|group|glue|intro|end|renderAmount)/,
  'Key and scale': /^(scale|ts)Seed/,
  Tempo: /^(tempo|sequentialTempo|parallelTempo)/,
  Effects: /EffectChange|^effectChange/,
};
export const REROLL_NAMES = Object.keys(REROLL);

/** New seeds for one aspect of the song, leaving every other seed to follow the main one. */
export function rerollSeeds(what: string, seedValue: number): Settings {
  const r: Settings = {};
  const re = REROLL[what];
  seedProps.forEach((p, i) => {
    if (re.test(p.p)) r[p.p] = String(mix(seedValue, i, 1101) >>> 1);
  });
  return r;
}
