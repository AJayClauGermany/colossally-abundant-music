/** What the Song page pictures have in common. */
import { DRUMS, GM } from '../../core/gm';
import { noteName } from '../../core/theory';
import type { Note, Song } from '../../core/types';
import { trackColor } from '../colors';

export type Pen = CanvasRenderingContext2D;
export interface Dot extends Note {
  /** Which track it belongs to */ i: number;
}
export interface Scene {
  song: Song;
  /** Every note of the song in the order they start */ notes: Dot[];
  w: number;
  h: number;
  dark: boolean;
  ink: string;
  dim: string;
  line: string;
  bg: string;
  sun: string;
  leaf: string;
  /** Lowest and highest pitch that is not a drum */ lo: number;
  hi: number;
  bar: number;
  color: (track: number) => string;
  font: (size: number, weight?: number) => string;
}
export interface Hit {
  /** Where to play from when clicked */ t: number;
  x: number;
  y: number;
  text: string;
  /** Draws attention to it */ mark?: (x: Pen) => void;
}
/** A way of drawing a song. */
export interface Painter {
  /** The whole picture. Drawn once and kept. */ paint?: (x: Pen) => void;
  /** Outlines the part that has been played. The rest is shown faintly. */ cover?: (x: Pen, beat: number) => void;
  /** Keeps the whole picture at full strength while playing */ steady?: boolean;
  /** Drawn on top, at every moment */ live?: (x: Pen, beat: number, playing: boolean) => void;
  find?: (x: number, y: number, beat: number) => Hit | null;
}

const kept = new WeakMap<Song, { notes: Dot[]; lo: number; hi: number }>();
export function sceneOf(song: Song, w: number, h: number, dark: boolean, css: CSSStyleDeclaration): Scene {
  let k = kept.get(song);
  if (!k) {
    const notes = song.tracks.flatMap((t, i) => t.notes.map((n) => ({ ...n, i })));
    notes.sort((a, b) => a.t - b.t || a.p - b.p);
    let lo = 127;
    let hi = 0;
    for (const n of notes) if (!song.tracks[n.i].drums) ((lo = Math.min(lo, n.p)), (hi = Math.max(hi, n.p)));
    if (hi < lo) ((lo = 48), (hi = 72));
    kept.set(song, (k = { notes, lo, hi }));
  }
  const v = (n: string) => css.getPropertyValue(`--${n}`).trim();
  const body = v('body');
  return { song, ...k, w, h, dark, ink: v('ink'), dim: v('dim'), line: v('line'), bg: v('bg'), sun: v('sun'), leaf: v('leaf'), bar: song.timing.beatsPerBar || 4, color: (i) => trackColor(i, dark), font: (s, weight = 500) => `${weight} ${s}px ${body}` };
}

/** Index of the first note that starts after this beat. */
export function after(notes: Dot[], beat: number): number {
  let a = 0;
  let b = notes.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (notes[m].t <= beat) a = m + 1;
    else b = m;
  }
  return a;
}
const DRUM = 0.18;
/** Notes that sound at this beat, each with how much of it is left, from 1 to 0. Drums ring for a moment. */
export function sounding(s: Scene, beat: number, look = 220): [Dot, number, number][] {
  const out: [Dot, number, number][] = [];
  const n = after(s.notes, beat);
  for (let k = n - 1; k >= 0 && k > n - look; k--) {
    const d = s.notes[k];
    const len = s.song.tracks[d.i].drums ? DRUM * 2 : Math.max(0.25, d.d);
    const left = (d.t + len - beat) / len;
    if (left > 0) out.push([d, left, k]);
  }
  return out;
}
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/** “C4 piano, 1:04, Chorus 1” */
export function about(song: Song, d: Dot, seconds: (beat: number) => number): string {
  const t = song.tracks[d.i];
  const sec = song.timing.sections.findLast((x) => x.t <= d.t + 1e-6);
  return `${t.drums ? (DRUMS[d.p] ?? 'Drum') : `${noteName(d.p)} ${t.name === GM[t.program] ? t.name : t.name.toLowerCase()}`}, ${clock(seconds(d.t))}${sec ? `, ${sec.name}` : ''}`;
}
