/** Standard MIDI files, written and read. */
import type { Clip, Note, Section, Song, Timing, Voice } from './types';
import { GM } from './gm';
import { clamp, NOTE_NAMES } from './theory';

const PPQ = 480;
type Ev = [tick: number, order: number, bytes: number[]];

const vlq = (n: number): number[] => {
  const r = [n & 0x7f];
  for (n >>= 7; n > 0; n >>= 7) r.unshift((n & 0x7f) | 0x80);
  return r;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (type: number, s: string) => {
  const b = [...new TextEncoder().encode(s)];
  return [0xff, type, ...vlq(b.length), ...b];
};
const seven = (x: number) => clamp(Math.round(x * 127), 0, 127);

function chunk(events: Ev[], end: number): number[] {
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const data: number[] = [];
  let at = 0;
  for (const [tick, , bytes] of events) {
    for (const x of vlq(tick - at)) data.push(x);
    for (const x of bytes) data.push(x);
    at = tick;
  }
  for (const x of vlq(Math.max(0, end - at))) data.push(x);
  data.push(0xff, 0x2f, 0);
  return [0x4d, 0x54, 0x72, 0x6b, ...u32(data.length)].concat(data);
}

/** Marks the one event in our files that other programs skip: the numbers the song was grown from. 7D is the maker number for private use. */
const MARK = 'CAM1 ';

/** `recipe` is a line of text to carry along, out of the way of the music. */
export function songToMidi(song: Song, title = 'Colossally Abundant Music', recipe = ''): Uint8Array {
  const tick = (t: number) => Math.max(0, Math.round(t * PPQ));
  const end = tick(song.len);
  const conductor: Ev[] = [[0, 0, text(3, title)]];
  for (const { t, bpm } of song.timing.tempo) {
    const us = Math.round(60000000 / bpm);
    conductor.push([tick(t), 1, [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255]]);
  }
  if (recipe) {
    const b = [0x7d, ...new TextEncoder().encode(MARK + recipe)];
    conductor.push([0, 0, [0xff, 0x7f, ...vlq(b.length), ...b]]);
  }
  conductor.push([0, 1, [0xff, 0x58, 4, clamp(song.timing.beatsPerBar, 1, 255), 2, 24, 8]]);
  const key = song.harmony?.chords[0];
  if (key) conductor.push([0, 1, text(1, `Starts in ${NOTE_NAMES[key.key]}`)]);
  for (const s of song.timing.sections) conductor.push([tick(s.t), 2, text(6, s.name)]);
  const chunks = [chunk(conductor, end)];

  // Fifteen channels are free for instruments. Past that, tracks with the same sound share, then channels repeat.
  const free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  const bySound = new Map<number, number>();
  let used = 0;
  const crowded = song.tracks.filter((t) => !t.drums).length > free.length;
  for (const tr of song.tracks) {
    let ch = 9;
    if (!tr.drums) {
      const share = crowded ? bySound.get(tr.program) : undefined;
      ch = share ?? free[used++ % free.length];
      bySound.set(tr.program, ch);
    }
    const ev: Ev[] = [[0, 0, text(3, tr.name)]];
    if (!tr.drums) ev.push([0, 1, [0xc0 | ch, tr.program]]);
    ev.push([0, 2, [0xb0 | ch, 7, seven(Math.min(1, tr.vol))]], [0, 2, [0xb0 | ch, 10, seven(tr.pan)]], [0, 2, [0xb0 | ch, 91, seven(tr.reverb)]], [0, 2, [0xb0 | ch, 93, seven(tr.chorus)]]);
    for (const [name, cc] of [['pan', 10], ['filter', 74], ['q', 71]] as const) {
      let last = -1;
      for (const [t, v] of tr.auto?.[name] ?? []) {
        const x = seven(v);
        if (x !== last) ev.push([tick(t), 3, [0xb0 | ch, cc, x]]);
        last = x;
      }
    }
    for (const n of tr.notes) {
      const a = tick(n.t);
      const b = Math.max(a + 1, tick(n.t + n.d));
      ev.push([a, 5, [0x90 | ch, clamp(n.p, 0, 127), Math.max(1, seven(n.v))]], [b, 4, [0x80 | ch, clamp(n.p, 0, 127), 64]]);
    }
    chunks.push(chunk(ev, end));
  }
  const out = new Uint8Array(14 + chunks.reduce((a, c) => a + c.length, 0));
  out.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (chunks.length >> 8) & 255, chunks.length & 255, PPQ >> 8, PPQ & 255]);
  let o = 14;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

export interface MidiFile {
  clip: Clip;
  timing: Timing;
  /** Its first tempo */ bpm: number;
  /** What songToMidi was asked to carry along */ recipe?: string;
}
const MOST = 60000;

/** Reads any ordinary MIDI file into notes with sounds, its tempo and its sections. */
export function readMidi(bytes: Uint8Array): MidiFile {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 14 || dv.getUint32(0) !== 0x4d546864) throw new Error('That is not a MIDI file');
  const count = dv.getUint16(10);
  const div = dv.getUint16(12);
  if (div & 0x8000 || !div) throw new Error('This MIDI file counts in film frames, which is not supported');
  let pos = 8 + dv.getUint32(4);
  const voices: Voice[] = [];
  const notes: Note[] = [];
  const tempo: Timing['tempo'] = [];
  const marks: { t: number; name: string }[] = [];
  let beatsPerBar = 0;
  let recipe: string | undefined;
  let len = 0;
  for (let tr = 0; tr < count && pos + 8 <= bytes.length; tr++) {
    const size = dv.getUint32(pos + 4);
    const isTrack = dv.getUint32(pos) === 0x4d54726b;
    let i = pos + 8;
    const end = Math.min(bytes.length, i + size);
    pos = i + size;
    if (!isTrack) continue;
    let t = 0;
    let status = 0;
    let name = '';
    const prog = new Array(16).fill(0);
    const vol = new Array(16).fill(100);
    const pan = new Array(16).fill(64);
    const reverb = new Array(16).fill(32);
    const chorus = new Array(16).fill(0);
    const pedal = new Array(16).fill(false);
    const voiceOf = new Map<string, number>();
    type On = { t: number; v: number; i: number };
    const open = new Map<number, On[]>();
    /** Let go of, but kept ringing by the pedal */
    const held = new Map<number, On>();
    const add = (on: On, p: number) => notes.push({ t: on.t / div, d: Math.max(0.02, (t - on.t) / div), p, v: on.v, i: on.i });
    const lift = (k: number) => {
      const on = held.get(k);
      if (on) add(on, k & 127);
      held.delete(k);
    };
    const num = () => {
      let v = 0;
      let b = 0;
      do {
        b = bytes[i++];
        v = (v << 7) | (b & 0x7f);
      } while (b & 0x80 && i < end);
      return v;
    };
    while (i < end) {
      t += num();
      if (bytes[i] & 0x80) status = bytes[i++];
      if (status === 0xff) {
        const type = bytes[i++];
        const n = num();
        const words = () => new TextDecoder().decode(bytes.subarray(i, i + n)).trim();
        if (type === 0x51 && n >= 3) {
          const us = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
          if (us && tempo.length < 8000) tempo.push({ t: t / div, bpm: 60000000 / us });
        } else if (type === 0x58 && n >= 2 && !beatsPerBar) beatsPerBar = Math.max(1, Math.round((bytes[i] * 4) / 2 ** bytes[i + 1]));
        else if (type === 6 && marks.length < 500) marks.push({ t: t / div, name: words() });
        else if (type === 3 && !name) name = words();
        else if (type === 0x7f && bytes[i] === 0x7d) {
          const x = new TextDecoder().decode(bytes.subarray(i + 1, i + n));
          if (x.startsWith(MARK)) recipe = x.slice(MARK.length);
        }
        i += n;
        if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) i += num();
      else {
        const ch = status & 15;
        const kind = status >> 4;
        const a = bytes[i++];
        const b = kind === 0xc || kind === 0xd ? 0 : bytes[i++];
        const k = ch * 128 + a;
        if (kind === 0xc) prog[ch] = a;
        else if (kind === 0xb && a === 7) vol[ch] = b;
        else if (kind === 0xb && a === 10) pan[ch] = b;
        else if (kind === 0xb && a === 91) reverb[ch] = b;
        else if (kind === 0xb && a === 93) chorus[ch] = b;
        else if (kind === 0xb && a === 64) {
          pedal[ch] = b >= 64;
          if (!pedal[ch]) for (const h of [...held.keys()]) if (h >> 7 === ch) lift(h);
        } else if (kind === 9 && b > 0) {
          lift(k);
          const key = `${ch}.${prog[ch]}`;
          let vi = voiceOf.get(key);
          if (vi === undefined) {
            vi = voices.length;
            voiceOf.set(key, vi);
            const drums = ch === 9;
            voices.push({ name: name || (drums ? 'Drums' : GM[prog[ch]]), program: prog[ch], ...(drums ? { drums } : {}), vol: vol[ch] / 127, pan: pan[ch] / 127, reverb: reverb[ch] / 127, chorus: chorus[ch] / 127 });
          }
          const l = open.get(k) ?? [];
          l.push({ t, v: b / 127, i: vi });
          open.set(k, l);
        } else if (kind === 8 || kind === 9) {
          const on = open.get(k)?.shift();
          if (on && pedal[ch] && ch !== 9) {
            lift(k);
            held.set(k, on);
          } else if (on) add(on, a);
        }
      }
    }
    for (const k of [...held.keys()]) lift(k);
    if (notes.length > MOST) throw new Error(`That MIDI file has more than ${MOST.toLocaleString('en')} notes, which is more than this app can play`);
    len = Math.max(len, t / div);
  }
  if (!notes.length) throw new Error('That MIDI file has no notes in it');
  notes.sort((a, b) => a.t - b.t);
  const last = notes.reduce((a, n) => Math.max(a, n.t + n.d), 0);
  len = Math.max(1, Math.ceil(Math.max(last, Math.min(len, last + 4)) - 0.01));
  tempo.sort((a, b) => a.t - b.t);
  marks.sort((a, b) => a.t - b.t);
  const kinds = new Map<string, number>();
  const sections = marks.filter((m) => m.t < len).map((m, i, all): Section => {
    // “Verse 1” and “Verse 2” are the same kind of thing.
    const k = m.name.replace(/[\s\d]+$/, '').toLowerCase();
    if (!kinds.has(k)) kinds.set(k, kinds.size);
    return { t: m.t, d: (all[i + 1]?.t ?? len) - m.t, name: m.name, kind: kinds.get(k)! };
  });
  return { clip: { notes, voices, len }, timing: { tempo: tempo.length ? tempo : [{ t: 0, bpm: 120 }], sections: sections.filter((s) => s.d > 0), beatsPerBar: beatsPerBar || 4 }, bpm: tempo[0]?.bpm ?? 120, ...(recipe ? { recipe } : {}) };
}
