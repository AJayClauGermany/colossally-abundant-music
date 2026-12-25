/** Everything about Abundant Music's own settings: their descriptions, and ways for the graph to drive them. */
import type { Harmony, Settings } from '../types';
import { mod, SCALES } from '../theory';
import { DRUMS, GM } from '../gm';
import schemaJson from './schema.json';
import defaultsJson from './defaults.json';

export interface AmProp {
  /** property name */ p: string;
  /** caption */ c: string;
  /** 0 int, 1 float, 2 text, 3 yes/no, 6 list of ints, 8 lists of ints, 9 list of floats, 11 lists of floats, 17 list of objects */ t: number;
  /** choices */ e?: string;
  min?: number;
  max?: number;
  /** kinds of object the list may hold */ i?: string[];
  h?: string;
}
export interface AmItem {
  text: string;
  def: Record<string, unknown>;
  props: AmProp[];
}
interface Schema {
  tabs: { id: string; name: string; props: AmProp[] }[];
  enums: Record<string, [number, string][]>;
  items: Record<string, AmItem>;
}
export const amSchema = schemaJson as unknown as Schema;
export const amDefaults = defaultsJson as unknown as Settings;
amSchema.enums.program = GM.map((n, i) => [i, n]);
amSchema.enums.drum = Object.entries(DRUMS).map(([n, name]) => [+n, name]);
export const amProps = new Map(amSchema.tabs.flatMap((t) => t.props.map((p) => [p.p, p] as const)));
export const amDefault = (name: string): unknown => (name in amDefaults ? amDefaults[name] : '');

/** Settings a single number can control. */
export const drivable = amSchema.tabs
  .filter((t) => t.id === 'params' || t.id === 'export')
  .flatMap((t) => t.props)
  .filter((p) => p.t === 0 || p.t === 1 || p.t === 3 || p.t === 9);
export const seedProps = amSchema.tabs.filter((t) => ['s', 'c', 'i'].includes(t.id)).flatMap((t) => t.props);

/** Later settings win, except lists of curves and chords, which add up. */
export function mergeSettings(list: Settings[]): Settings {
  const r: Settings = {};
  for (const s of list) Object.assign(r, s);
  return r;
}

const SEVENS = [SCALES.Major, SCALES.Minor, SCALES.Dorian, SCALES.Mixolydian, SCALES.Phrygian, SCALES.Lydian, SCALES['Harmonic minor'], SCALES['Melodic minor'], SCALES.Locrian];
/** The engine's motifs assume seven-note scales, so smaller ones borrow the missing notes from a parent scale. */
function sevenNotes(scale: number[], tones: number[]): number[] {
  const need = [...new Set([...scale, ...tones])];
  if (need.length === 7) return need.sort((a, b) => a - b);
  const parent = SEVENS.find((s) => need.every((x) => s.includes(x)));
  if (parent) return parent;
  const r = need.slice(0, 0).concat(tones, scale.filter((x) => !tones.includes(x)));
  const base = SEVENS.slice().sort((a, b) => need.filter((x) => b.includes(x)).length - need.filter((x) => a.includes(x)).length)[0];
  for (const x of base) if (r.length < 7 && !r.includes(x)) r.push(x);
  return [...new Set(r)].slice(0, 7).sort((a, b) => a - b);
}

/** Settings that make the engine use these chords instead of inventing its own. */
export function harmonySettings(h: Harmony): Settings {
  const template = amSchema.items.SimpleSequenceHarmonyElement.def;
  const parts: Harmony['chords'][] = [[]];
  let from = 0;
  for (const c of h.chords) {
    if (h.len > 48 && c.t - from >= 31.99 && parts.length < 8) {
      parts.push([]);
      from = c.t;
    }
    if (c.t - from < 64) parts[parts.length - 1].push(c);
  }
  const harmonyElements = parts.map((chords, k) => {
    const n = chords.length;
    const idx = chords.map((_, i) => i);
    const scales = chords.map((c) => sevenNotes(c.scale, c.tones.map((t) => mod(t - c.key, 12))));
    const roots = chords.map((c, i) => Math.max(0, scales[i].indexOf(mod(c.tones[0] - c.key, 12))));
    return {
      ...structuredClone(template),
      id: `graph${k}`,
      harmonyLengthMode: 0,
      count: n,
      lengthPattern: chords.map((c) => c.d),
      lengthPatternUnit: 1,
      scaleBaseNotes: chords.map((c) => 60 + (c.key > 6 ? c.key - 12 : c.key)),
      scaleBaseNoteIndices: idx,
      scaleTypes: [0],
      scaleTypeIndices: [0],
      customScales: scales,
      customScaleIndices: idx,
      chordRoots: roots,
      chordTypes: [0],
      chordTypeIndices: [0],
      customChords: chords.map((c, i) => c.tones.slice(0, 4).map((t) => mod(Math.max(0, scales[i].indexOf(mod(t - c.key, 12))) - roots[i], 7)).sort((a, b) => a - b)),
      customChordIndices: idx,
      chordInversions: chords.map((c) => Math.max(0, c.tones.indexOf(c.bass))),
    };
  });
  return {
    harmonyElements,
    // An intro or ending would wander off into chords of its own.
    songIntroProbability: 0,
    songEndProbability: 0,
    songPartTypeOverrideInfos: perPart((partType) => ({ overridePhraseGroupType: true, phraseGroupType: 32, harmonyElementIndices: [(partType % parts.length) + 1] })),
  };
}

function perPart(f: (partType: number) => Settings): Settings[] {
  return Array.from({ length: 8 }, (_, partType) => ({ ...structuredClone(amSchema.items.SongPartTypeOverrideInfo.def), partType, ...f(partType) }));
}

/** A melody or bass shape for the engine to follow, drawn by numbers. */
function curveInfo(which: string, ys: number[], lo: number, hi: number): Settings {
  const unit = ys.every((y) => y >= 0 && y <= 1);
  const a = Math.min(...ys);
  const b = Math.max(...ys);
  const pitch = ys.slice(0, 64).map((y) => lo + (hi - lo) * (unit ? y : b > a ? (y - a) / (b - a) : 0.5));
  if (pitch.length === 1) pitch.push(pitch[0]);
  return { ...structuredClone(amSchema.items.LinearInterpolatedCustomVoiceLineCurveInfo.def), curveId: `graph${which}`, xValues: pitch.map((_, i) => i / (pitch.length - 1)), yValues: pitch };
}

/**
 * Settings that make the melody or bass follow a shape. The engine only accepts shapes on a fixed list of parts,
 * so `parts` (the song's parts in order, by type) must come from an earlier run.
 */
export function curveSettings(parts: number[], melody?: number[], bass?: number[]): Settings {
  const def = amSchema.items.SongPartStructureInfo.def;
  return {
    overwriteSongPartStructure: true,
    songPartStructure: parts.map((partType) => ({ ...structuredClone(def), partType, ...(melody ? { customMelodyCurveIndices: [1] } : {}), ...(bass ? { customBassCurveIndices: [1] } : {}) })),
    ...(melody ? { customMelodyCurveInfos: [curveInfo('Melody', melody, 58, 86)] } : {}),
    ...(bass ? { customBassCurveInfos: [curveInfo('Bass', bass, 31, 50)] } : {}),
  };
}
