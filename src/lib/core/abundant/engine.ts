/**
 * Runs the original Abundant Music composer and translates its output into this app's types.
 * The vendored source is executed unmodified, so songs match the original site note for note.
 */
import source from './vendor/abundant-engine.js?raw';
import defaultsJson from './defaults.json';
import type { Chord, Clip, Harmony, Section, Settings, Timing, Voice } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

interface Engine {
  createTestModule(seed: number, genInfo: Settings, result: Any): Any;
  MersenneTwister: new (seed: number) => { genrand_int31(): number };
  GenInfo: new () => Any;
  RenderData: new () => Any;
  RenderState: new (module: Any, data: Any) => Any;
  validateValueWithSafeValue(v: Any, safe: Any, a: null, types: Any, correct: boolean): boolean;
}

let engine: Engine | null = null;
export const engineLog: string[] = [];

function getEngine(): Engine {
  if (!engine) {
    // The engine is a sloppy-mode script full of globals and direct evals, so it gets its own function scope.
    // Passing JSON in keeps the native implementation instead of the script's 2010-era fallback.
    const boot = new Function(
      'logit',
      'self',
      'JSON',
      source +
        '\n;return {createTestModule:createTestModule,MersenneTwister:MersenneTwister,GenInfo:GenInfo,RenderData:RenderData,RenderState:RenderState,validateValueWithSafeValue:validateValueWithSafeValue};',
    );
    engine = boot((s: unknown) => engineLog.length < 100 && engineLog.push(String(s)), {}, JSON) as Engine;
  }
  return engine;
}

/** The settings the original web page sends when nobody has touched anything. */
export const abundantDefaults: Readonly<Settings> = defaultsJson as Settings;

export interface AbundantRaw {
  module: Any;
  data: Any;
  info: Any;
  settings: Settings;
  sectionStarts: number[];
  length: number;
  harmony: Harmony;
}

const MAX_SECTIONS = 40;

export function runAbundant(seed: number, overrides: Settings = {}): AbundantRaw {
  const E = getEngine();
  const settings: Settings = structuredClone({ ...abundantDefaults, ...overrides });
  if (!E.validateValueWithSafeValue(settings, new E.GenInfo(), null, { array: 1, number: 1 }, true)) {
    throw new Error('Abundant Music rejected these settings');
  }
  const result: Any = {};
  const module = E.createTestModule(new E.MersenneTwister(seed).genrand_int31(), settings, result);
  const data = new E.RenderData();
  const state = new E.RenderState(module, data);
  const structure = module.structures[0];
  if (structure.references.length > MAX_SECTIONS) structure.references.length = MAX_SECTIONS;
  const sectionStarts = [0];
  const chords: Chord[] = [];
  structure.renderBatch(state, () => {
    let t = sectionStarts[sectionStarts.length - 1];
    if (state.sectionTime > t) {
      for (const el of state.constantHarmony.harmonyElements ?? []) {
        const chord = toChord(el, t);
        if (chord.d > 0) chords.push(chord);
        t += chord.d;
      }
    }
    sectionStarts.push(state.sectionTime);
  });
  data.sort();
  return {
    module,
    data,
    info: result.songStructureInfo,
    settings,
    sectionStarts,
    length: state.sectionTime,
    harmony: { chords, len: state.sectionTime },
  };
}

const pc = (n: number) => ((Math.round(n) % 12) + 12) % 12;

function toChord(el: Any, t: number): Chord {
  const base = el.getBaseNote();
  const scaleNotes: number[] = el.getScaleAbsoluteNotes();
  const tones: number[] = el.getChordAbsoluteNotes();
  const root = el.getAbsoluteNoteFromChordRootIndex(0);
  const bass = el.getAbsoluteNoteFromChordBassIndex(0);
  let label = '';
  try {
    label = String(el.toRomanString()).replace(/<[^>]*>/g, '');
  } catch {
    /* labels are cosmetic */
  }
  const pcs = [pc(root), ...tones.map(pc).filter((x) => x !== pc(root))];
  return {
    t,
    d: el.getBeatLength(),
    key: pc(base),
    scale: [...new Set(scaleNotes.map((n) => pc(n - base)))].sort((a, b) => a - b),
    tones: [...new Set(pcs)],
    bass: pc(bass),
    label,
  };
}

export const PART_NAMES = ['Verse 1', 'Verse 2', 'Chorus 1', 'Chorus 2', 'Bridge 1', 'Bridge 2', 'Misc 1', 'Misc 2'];
export const VOICE_LINES = ['melody', 'inner1', 'inner2', 'bass', 'percussion'] as const;
export type VoiceLine = (typeof VOICE_LINES)[number];

export interface AbundantSong {
  lines: Record<VoiceLine, Clip>;
  harmony: Harmony;
  timing: Timing;
  key: string;
}

/**
 * Listening balance. The original leaves every part at full volume and pans the bass hard to one side, relying on
 * the listener's synth to sort it out. Its own MIDI export is untouched by this.
 */
const BALANCE: Record<VoiceLine, { vol: number; width: number }> = {
  melody: { vol: 0.95, width: 0.35 },
  inner1: { vol: 0.74, width: 1.3 },
  inner2: { vol: 0.7, width: 1.6 },
  bass: { vol: 0.88, width: 0.1 },
  percussion: { vol: 0.82, width: 0 },
};

const LINE_LABEL: Record<VoiceLine, string> = {
  melody: 'Melody',
  inner1: 'Inner 1',
  inner2: 'Inner 2',
  bass: 'Bass',
  percussion: 'Percussion',
};

export function composeAbundant(seed: number, overrides: Settings = {}): AbundantSong {
  return translate(runAbundant(seed, overrides));
}

const spread = (line: VoiceLine, pan: number) => 0.5 + (pan - 0.5) * BALANCE[line].width;

function translate(raw: AbundantRaw): AbundantSong {
  const { module, data, info, length } = raw;
  const maps: Any[] = module.getSynthRenderer('midiRenderer').channelMaps;
  const lines = {} as Record<VoiceLine, Clip>;
  const lookup = new Map<string, { line: VoiceLine; voice: number }>();
  const multi = (name: string, i: number, fallback: number) => {
    const v = raw.settings[name];
    if (typeof v === 'number') return v;
    return Array.isArray(v) && v.length ? Number(v[i % v.length]) : fallback;
  };
  for (const line of VOICE_LINES) {
    const count = line === 'percussion' ? 1 : 3;
    const voices: Voice[] = [];
    for (let i = 0; i < count; i++) {
      const id = `${line}RenderChannel${i + 1}`;
      const map = maps.find((m) => m.renderChannel === id);
      const one = line === 'percussion';
      voices.push({
        name: one ? 'Percussion' : `${LINE_LABEL[line]} ${'ABC'[i]}`,
        program: map?.program ?? 0,
        ...(one ? { drums: true } : {}),
        vol: Math.min(1, BALANCE[line].vol * multi(one ? 'percussionVolumeMultiplier' : `${line}VolumeMultipliers`, i, 1)),
        pan: spread(line, { melody: 20, inner1: 80, inner2: 60, bass: 110, percussion: 64 }[line] / 127),
        reverb: multi(one ? 'percussionReverbSend' : `${line}ReverbSends`, i, 0.1),
        chorus: multi(one ? 'percussionChorusSend' : `${line}ChorusSends`, i, 0.1),
        auto: {},
      });
      lookup.set(id, { line, voice: i });
    }
    lines[line] = { notes: [], len: length, voices };
  }

  const tempo: Timing['tempo'] = [];
  const open = new Map<string, { t: number; v: number }[]>();
  for (const e of data.events as Any[]) {
    if (e.type === 'noteOn') {
      const key = `${e.renderChannel.id}:${e.note}`;
      const stack = open.get(key);
      const on = { t: e.time, v: e.onVelocity };
      if (stack) stack.push(on);
      else open.set(key, [on]);
    } else if (e.type === 'noteOff') {
      const where = lookup.get(e.renderChannel.id);
      const on = open.get(`${e.renderChannel.id}:${e.note}`)?.shift();
      if (where && on) {
        const v = Math.min(1, Math.max(0, on.v));
        lines[where.line].notes.push({ t: on.t, d: Math.max(0.01, e.time - on.t), p: e.note, v, i: where.voice });
      }
    } else if (e.type === 'setTempo') {
      const last = tempo[tempo.length - 1];
      if (last && last.t === e.time) last.bpm = e.bpm;
      else if (!last || last.bpm !== e.bpm) tempo.push({ t: e.time, bpm: e.bpm });
    } else if (e.type === 'setControl') {
      const m = /^(\w+?)ControlChannel(FilterF|FilterQ|Pan)(\d)$/.exec(e.controlChannel.id);
      const line = m && (m[1] as VoiceLine);
      const voice = line && lines[line]?.voices?.[Number(m[3]) - 1];
      if (voice) {
        const name = m[2] === 'Pan' ? 'pan' : m[2] === 'FilterF' ? 'filter' : 'q';
        const list = (voice.auto![name] ??= []);
        // The engine's Q control rests at 1 and gets sharper downwards.
        const v = name === 'q' ? 1 - e.value : name === 'pan' ? spread(line, e.value) : e.value;
        if (!list.length || Math.abs(list[list.length - 1][1] - v) > 0.004) list.push([e.time, v]);
      }
    }
  }
  for (const line of VOICE_LINES) for (const v of lines[line].voices!) {
    // Controls that never move add nothing.
    for (const [k, rest] of [['pan', v.pan], ['filter', 1], ['q', 0]] as const) if (v.auto![k]?.every(([, x]) => Math.abs(x - rest) < 0.02)) delete v.auto![k];
  }
  for (const line of VOICE_LINES) lines[line].notes.sort((a, b) => a.t - b.t || a.p - b.p);

  const sections: Section[] = [];
  const starts = raw.sectionStarts;
  for (let i = 0; i + 1 < starts.length; i++) {
    const d = starts[i + 1] - starts[i];
    if (d <= 0) continue;
    const ii = info.indexInfos?.[i] ?? {};
    const kind = info.songPartTypes?.[i] ?? 0;
    const name = ii.isIntro ? 'Intro' : ii.isEnd ? 'Ending' : ii.isPrefixGroup || ii.isPostfixGroup ? 'Link' : (PART_NAMES[kind] ?? `Part ${kind}`);
    const colour = ii.isIntro ? 8 : ii.isEnd ? 9 : ii.isPrefixGroup || ii.isPostfixGroup ? 10 : kind;
    const prev = sections[sections.length - 1];
    if (prev && prev.name === name && (ii.phraseGroupIndex ?? 0) > 0) prev.d += d;
    else sections.push({ t: starts[i], d, name, kind: colour });
  }
  const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  return {
    lines,
    harmony: raw.harmony,
    timing: { tempo: tempo.length ? tempo : [{ t: 0, bpm: info.baseTempo }], sections, beatsPerBar: info.numerators?.[0] ?? 4 },
    key: `${NAMES[pc(info.scaleBaseNotes?.[0] ?? 0)]} ${info.scaleTypes?.[0] === 2 ? 'minor' : 'major'}`,
  };
}

/** The MIDI file the original site would export for this seed and these settings, byte for byte. */
export function abundantMidi(seed: number, overrides: Settings = {}): Uint8Array {
  const raw = runAbundant(seed, overrides);
  const midi = raw.module.getSynthRenderer('midiRenderer').getMidiData(raw.data, raw.module, raw.settings);
  const track: number[] = [];
  const vlq = (value: number) => {
    // The original encoder drops zero groups; reproduced here so files stay identical.
    const bytes: number[] = [];
    let n = value;
    for (let i = 0; i < 4; i++) {
      if (n & 0xffffff7f) bytes.push(n & 0x7f);
      n >>= 7;
    }
    if (!bytes.length) bytes.push(0);
    for (let i = bytes.length - 1; i >= 0; i--) track.push(i ? bytes[i] | 0x80 : bytes[i]);
  };
  for (const { eventTime, eventMessage: m } of midi.midiTracks[0].trackEvents) {
    vlq(eventTime);
    switch (m.messageClass) {
      case 'ProgramChangeMessage':
        track.push(0xc0 | m.channel, m.program);
        break;
      case 'ChannelMessage':
        track.push(0xb0 | m.channel, Math.round(m.data1), Math.round(m.data2));
        break;
      case 'VoiceMessage':
        track.push((m.status === 'NOTE_ON' ? 0x90 : 0x80) | m.channel, Math.round(m.data1), Math.round(m.data2));
        break;
      case 'SetTempoMessage': {
        const u = m.microsPerQuarter;
        track.push(0xff, 0x51, 3, (u >> 16) & 255, (u >> 8) & 255, u & 255);
        break;
      }
      case 'EndTrackMessage':
        track.push(0xff, 0x2f, 0);
        break;
    }
  }
  const n = track.length;
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, midi.midiDivisions];
  return Uint8Array.from([...head, 0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...track]);
}
