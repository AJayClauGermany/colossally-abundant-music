/** The kinds of thing that travel along wires. */
export type PortType = 'number' | 'numbers' | 'grid' | 'rhythm' | 'notes' | 'harmony' | 'timing' | 'settings';

/** Time is measured in quarter-note beats everywhere. */
export interface Note {
  /** start, in beats */ t: number;
  /** length, in beats */ d: number;
  /** MIDI pitch */ p: number;
  /** loudness 0..1 */ v: number;
  /** index into Clip.voices, when the clip carries its own sounds */ i?: number;
}

export type ControlName = 'pan' | 'filter' | 'q';

/** A sound a clip asks to be played with. */
export interface Voice {
  name: string;
  /** General MIDI program 0..127; ignored for drums */
  program: number;
  drums?: boolean;
  vol: number;
  /** 0 left .. 1 right */
  pan: number;
  reverb: number;
  chorus: number;
  /** [beat, value] steps */
  auto?: Partial<Record<ControlName, [number, number][]>>;
}

export interface Clip {
  notes: Note[];
  /** length in beats */ len: number;
  voices?: Voice[];
}

export interface Hit {
  t: number;
  d: number;
  v: number;
}
export interface Rhythm {
  hits: Hit[];
  len: number;
}

export interface Chord {
  t: number;
  d: number;
  /** pitch class 0..11 of the key */ key: number;
  /** semitone offsets of the scale from the key */ scale: number[];
  /** pitch classes of the chord, root first */ tones: number[];
  /** pitch class in the bass */ bass: number;
  /** e.g. "vi7" */ label: string;
}
export interface Harmony {
  chords: Chord[];
  len: number;
}

export interface Grid {
  w: number;
  h: number;
  /** row-major, 0..1 */ data: number[];
}

export interface Section {
  t: number;
  d: number;
  name: string;
  /** groups equal parts together, for colour */ kind: number;
}
export interface Timing {
  tempo: { t: number; bpm: number }[];
  sections: Section[];
  beatsPerBar: number;
}

/** A partial Abundant Music GenInfo. */
export type Settings = Record<string, unknown>;

export interface PortValues {
  number: number;
  numbers: number[];
  grid: Grid;
  rhythm: Rhythm;
  notes: Clip;
  harmony: Harmony;
  timing: Timing;
  settings: Settings;
}
export type Value = PortValues[PortType];

/** A finished piece: what the player and the exporters work with. */
export interface Track extends Voice {
  id: string;
  /** Which wire into Listen it came along, counted from the top */ from?: number;
  notes: Note[];
}
export interface Song {
  tracks: Track[];
  len: number;
  timing: Timing;
  harmony?: Harmony;
  /** 0..1 */ reverbSize: number;
}
