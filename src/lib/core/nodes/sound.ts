import { register } from '../graph';
import { GM, GM_GROUPS } from '../gm';
import { Rng } from '../rng';
import { clamp, lerp, mod, SCALE_NAMES } from '../theory';
import type { Clip, Harmony, Song, Timing, Track, Voice } from '../types';
import { bool, choice, float, int, node, out, pct, seed, sound, text, voice } from './kit';

register(
  node({
    type: 'instrument',
    cat: 'sound',
    name: 'Instrument',
    blurb: 'Chooses the sound notes are played with.',
    words: 'piano synth volume pan reverb program timbre voice preset',
    params: {
      program: sound(0),
      vol: pct('Volume', 0.8),
      pan: float('Left – right', 0.5, 0, 1),
      reverb: pct('Reverb', 0.25),
      chorus: pct('Chorus', 0, { more: true }),
      bright: pct('Brightness', 1, { more: true }),
      oct: int('Octave', 0, -3, 3, { more: true }),
      name: text('Track name', '', { more: true }),
    },
    inputs: { notes: { type: 'notes', label: 'Notes' } },
    outputs: { out: out('notes', 'Track') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const drums = !!c.voices?.length && c.voices.every((v) => v.drums);
      const v = voice(p.name || (drums ? 'Drums' : GM[p.program]), p.program, { vol: p.vol, pan: p.pan, reverb: p.reverb, chorus: p.chorus, ...(drums ? { drums: true } : {}) });
      const old = c.voices?.length === 1 ? c.voices[0].auto : undefined;
      if (p.bright < 1) v.auto = { ...old, filter: [[0, 0.3 + 0.7 * p.bright]] };
      else if (old) v.auto = old;
      return { out: { len: c.len, voices: [v], notes: c.notes.map((n) => ({ ...n, i: 0, p: drums ? n.p : clamp(n.p + 12 * p.oct, 0, 127) })) } };
    },
  }),
  node({
    type: 'randomsound',
    cat: 'sound',
    name: 'Pick a sound',
    blurb: 'Rolls dice for an instrument. Wire it into “Sound” on an Instrument.',
    words: 'random instrument program timbre choose',
    params: { seed: seed(), from: choice('From', 'Anything musical', ['Anything musical', 'Acoustic', 'Electronic', 'Soft', ...GM_GROUPS]) },
    inputs: {},
    outputs: { out: out('number', 'Sound') },
    run: ({ p }) => {
      const g = GM_GROUPS.indexOf(p.from);
      const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
      const pool =
        g >= 0
          ? range(g * 8, g * 8 + 8)
          : p.from === 'Acoustic'
            ? [0, 1, 6, 8, 9, 11, 12, 13, 21, 22, 24, 25, 32, 40, 41, 42, 45, 46, 48, 56, 60, 68, 71, 73, 74, 75, 107, 108]
            : p.from === 'Electronic'
              ? [2, 4, 5, 16, 38, 39, 50, 51, 62, 63, 80, 81, 82, 84, 86, 87, 88, 89, 90, 92, 94, 95, 99, 100]
              : p.from === 'Soft'
                ? [4, 8, 10, 11, 19, 24, 46, 48, 49, 52, 53, 73, 79, 88, 89, 91, 92, 94, 95, 98, 99, 108]
                : range(0, 119).filter((x) => x !== 55 && x !== 47 && (x < 112 || x === 114));
      return { out: new Rng(p.seed, 1001).pick(pool) };
    },
  }),
  node({
    type: 'motion',
    cat: 'sound',
    name: 'Move the sound',
    blurb: 'Lets numbers sweep the filter or drift the sound from side to side.',
    words: 'automation filter sweep pan modulation wah tremolo effect',
    params: { what: choice('Moves', 'Filter', ['Filter', 'Left and right', 'Filter sharpness']), lo: float('Lowest', 0.35, 0, 1), hi: float('Highest', 0.95, 0, 1), over: float('Over (beats)', 0, 0, 256, { step: 1, hint: '0 stretches the numbers over the whole part.' }) },
    inputs: { notes: { type: 'notes', label: 'Track' }, x: { type: 'numbers', label: 'Numbers' } },
    outputs: { out: out('notes', 'Track') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes, x } }) => {
      const c = notes as Clip;
      const xs = x as number[];
      const a = Math.min(...xs);
      const b = Math.max(...xs);
      const unit = a >= 0 && b <= 1;
      const over = p.over || c.len;
      const pts: [number, number][] = [];
      const step = Math.max(over / xs.length, 0.125);
      for (let t = 0; t < c.len && pts.length < 4000; t += step) {
        const v = xs[Math.floor(mod(t / over, 1) * xs.length)];
        pts.push([t, lerp(p.lo, p.hi, unit ? v : b > a ? (v - a) / (b - a) : 0.5)]);
      }
      const name = p.what === 'Filter' ? 'filter' : p.what === 'Filter sharpness' ? 'q' : 'pan';
      const voices: Voice[] = c.voices ?? [voice('Part', 0)];
      return { out: { ...c, voices: voices.map((v) => ({ ...v, auto: { ...v.auto, [name]: pts } })) } };
    },
  }),
  node({
    type: 'tempo',
    cat: 'sound',
    name: 'Tempo',
    blurb: 'How fast it goes, with optional changes along the way.',
    words: 'bpm speed ritardando accelerando time rubato',
    params: { bpm: float('Beats per minute', 100, 30, 240, { step: 1 }), end: float('Ends at', 0, 0, 240, { step: 1, hint: '0 stays the same all through.' }), len: float('Over (beats)', 64, 1, 4096, { step: 1, when: (p) => !!p.end }), slow: pct('Slow down at the end', 0, { hint: 'Needs “Over” set to the length of the piece.' }), beatsPerBar: int('Beats per bar', 4, 2, 12) },
    inputs: { curve: { type: 'numbers', label: 'Tempo shape', optional: true } },
    outputs: { out: out('timing', 'Tempo') },
    run: ({ p, in: { curve } }) => {
      const tempo: Timing['tempo'] = [];
      const push = (t: number, bpm: number) => tempo.push({ t, bpm: clamp(bpm, 10, 400) });
      if (curve?.length) (curve as number[]).slice(0, 512).forEach((v, i, a) => push((i / a.length) * p.len, v > 10 ? v : p.bpm * (0.6 + 0.8 * clamp(v, 0, 1))));
      else if (p.end) for (let i = 0; i <= 32; i++) push((i / 32) * p.len, lerp(p.bpm, p.end, i / 32));
      else push(0, p.bpm);
      if (p.slow) {
        const base = tempo[tempo.length - 1].bpm;
        for (let i = 1; i <= 8; i++) if (p.len - 4 + i / 2 > tempo[tempo.length - 1].t) push(p.len - 4 + i / 2, base * (1 - (p.slow * 0.6 * i) / 8));
      }
      return { out: { tempo, sections: [], beatsPerBar: p.beatsPerBar } };
    },
  }),
  node({
    type: 'mood',
    cat: 'sound',
    name: 'Mood',
    blurb: 'Two sliders, happy and lively, that steer everything you wire them to.',
    help: 'Wire “Scale” into a chord node, “Tempo” into Tempo, and “Busy” and “Loudness” wherever they fit. Then the whole piece changes mood with two sliders.',
    words: 'emotion valence arousal energy happy sad calm feeling',
    params: { happy: pct('Happy', 0.6), lively: pct('Lively', 0.5) },
    inputs: {},
    outputs: { scale: out('number', 'Scale'), bpm: out('number', 'Tempo'), busy: out('number', 'Busy', true), loud: out('number', 'Loudness', true), high: out('number', 'Height', true), key: out('number', 'Key') },
    run: ({ p }) => {
      const modes = ['Phrygian', 'Harmonic minor', 'Minor', 'Dorian', 'Mixolydian', 'Major', 'Lydian'];
      const i = Math.min(6, Math.floor(p.happy * 7));
      return { scale: SCALE_NAMES.indexOf(modes[i]), bpm: Math.round(62 + 88 * p.lively), busy: 0.2 + 0.65 * p.lively, loud: 0.45 + 0.45 * p.lively, high: clamp(0.25 + 0.35 * p.happy + 0.25 * p.lively, 0, 1), key: [1, 0, 9, 2, 7, 0, 5][i] };
    },
  }),
  node({
    type: 'output',
    cat: 'sound',
    name: 'Listen',
    blurb: 'The end of the line: whatever arrives here is what you hear and export.',
    words: 'master speaker play export final mix out',
    params: { bpm: float('Tempo', 100, 30, 240, { step: 1, hint: 'Used unless a Tempo is plugged in.' }), room: pct('Room size', 0.45), swing: pct('Swing', 0, { more: true }), length: choice('Length', 'Longest part', ['Longest part', 'Chords'], { more: true }), loop: bool('Loop short parts', true, { more: true, hint: 'Repeats shorter parts until the piece ends.' }) },
    inputs: { tracks: { type: 'notes', label: 'Tracks', multi: true }, timing: { type: 'timing', label: 'Tempo and sections', multi: true, optional: true }, h: { type: 'harmony', label: 'Chords to show', optional: true } },
    outputs: {},
    run: ({ p, all, in: { h } }) => ({ song: buildSong(all.tracks as Clip[], (all.timing as Timing[]) ?? [], h as Harmony | undefined, p) as never }),
  }),
);

export function buildSong(clips: Clip[], timings: Timing[], harmony: Harmony | undefined, p: Record<string, any>): Song {
  const longest = Math.max(1, ...clips.map((c) => c.len));
  const len = p.length === 'Chords' && harmony ? harmony.len : longest;
  const tracks: Track[] = [];
  const names = new Map<string, number>();
  for (const [from, c] of clips.entries()) {
    const voices = c.voices?.length ? c.voices : [voice('Piano', 0)];
    const lists = voices.map((): Track['notes'] => []);
    // Only loop when it fits a whole number of times or is clearly shorter, so a hair's difference does not add a stray repeat.
    const times = p.loop !== false && c.len > 0 && len / c.len > 1.2 ? Math.ceil(len / c.len - 1e-6) : 1;
    for (let k = 0; k < times; k++)
      for (const n of c.notes) {
        let t = n.t + k * c.len;
        if (t >= len - 1e-6) continue;
        if (p.swing) {
          const x = mod(t, 1);
          const m = 0.5 + p.swing / 6;
          t += (x < 0.5 ? x * 2 * m : m + (x - 0.5) * 2 * (1 - m)) - x;
        }
        lists[n.i ?? 0]?.push({ ...n, t, d: Math.min(n.d, len - t + 2) });
      }
    voices.forEach((v, i) => {
      if (!lists[i].length) return;
      const k = (names.get(v.name) ?? 0) + 1;
      names.set(v.name, k);
      const name = k > 1 ? `${v.name} ${k}` : v.name;
      lists[i].sort((a, b) => a.t - b.t);
      tracks.push({ ...v, ...(times > 1 && v.auto ? { auto: loopAuto(v, c.len, times) } : {}), name, id: name, from, notes: lists[i] });
    });
  }
  const tempo = timings.find((t) => t.tempo.length);
  const sections = timings.find((t) => t.sections.length);
  return {
    tracks,
    len,
    harmony,
    timing: { tempo: tempo?.tempo ?? [{ t: 0, bpm: p.bpm }], sections: sections?.sections.filter((s) => s.t < len) ?? [], beatsPerBar: (sections ?? tempo)?.beatsPerBar ?? 4 },
    reverbSize: p.room,
  };
}

function loopAuto(v: Voice, len: number, times: number): Voice['auto'] {
  return Object.fromEntries(Object.entries(v.auto!).map(([k, pts]) => [k, pts.length < 2 ? pts : Array.from({ length: times }, (_, i) => pts.map(([t, x]) => [t + i * len, x] as [number, number])).flat()]));
}
