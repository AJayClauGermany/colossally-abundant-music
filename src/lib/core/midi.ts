/** Standard MIDI files, written and read. */
import type { Clip, Note, Song, Voice } from './types';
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

/** `mix` lets the exporter write the same volumes and mutes the listener hears. */
export function songToMidi(song: Song, title = 'Colossally Abundant Music'): Uint8Array {
  const tick = (t: number) => Math.max(0, Math.round(t * PPQ));
  const end = tick(song.len);
  const conductor: Ev[] = [[0, 0, text(3, title)]];
  for (const { t, bpm } of song.timing.tempo) {
    const us = Math.round(60000000 / bpm);
    conductor.push([tick(t), 1, [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255]]);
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

/** Reads any ordinary MIDI file into notes with sounds. Also returns its first tempo. */
export function readMidi(bytes: Uint8Array): { clip: Clip; bpm: number } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 14 || dv.getUint32(0) !== 0x4d546864) throw new Error('That is not a MIDI file');
  const count = dv.getUint16(10);
  const div = dv.getUint16(12);
  if (div & 0x8000 || !div) throw new Error('This MIDI file counts in film frames, which is not supported');
  let pos = 8 + dv.getUint32(4);
  let bpm = 0;
  const voices: Voice[] = [];
  const notes: Note[] = [];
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
    const voiceOf = new Map<string, number>();
    const open = new Map<number, { t: number; v: number; i: number }[]>();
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
        if (type === 0x51 && !bpm) bpm = 60000000 / ((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]);
        if (type === 3 && !name) name = new TextDecoder().decode(bytes.subarray(i, i + n)).trim();
        i += n;
        if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) i += num();
      else {
        const ch = status & 15;
        const kind = status >> 4;
        const a = bytes[i++];
        const b = kind === 0xc || kind === 0xd ? 0 : bytes[i++];
        if (kind === 0xc) prog[ch] = a;
        else if (kind === 0xb && a === 7) vol[ch] = b;
        else if (kind === 0xb && a === 10) pan[ch] = b;
        else if (kind === 9 && b > 0) {
          const key = `${ch}.${prog[ch]}`;
          let vi = voiceOf.get(key);
          if (vi === undefined) {
            vi = voices.length;
            voiceOf.set(key, vi);
            const drums = ch === 9;
            voices.push({ name: name || (drums ? 'Drums' : GM[prog[ch]]), program: prog[ch], ...(drums ? { drums } : {}), vol: vol[ch] / 127, pan: pan[ch] / 127, reverb: 0.25, chorus: 0 });
          }
          const l = open.get(ch * 128 + a) ?? [];
          l.push({ t, v: b / 127, i: vi });
          open.set(ch * 128 + a, l);
        } else if (kind === 8 || kind === 9) {
          const on = open.get(ch * 128 + a)?.shift();
          if (on) notes.push({ t: on.t / div, d: Math.max(0.02, (t - on.t) / div), p: a, v: on.v, i: on.i });
        }
      }
    }
    len = Math.max(len, t / div);
  }
  if (!notes.length) throw new Error('That MIDI file has no notes in it');
  notes.sort((a, b) => a.t - b.t);
  const last = Math.max(...notes.map((n) => n.t + n.d));
  return { clip: { notes, voices, len: Math.max(1, Math.ceil(Math.max(last, Math.min(len, last + 4)) - 0.01)) }, bpm: bpm || 120 };
}
