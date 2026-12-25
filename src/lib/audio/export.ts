/** Renders songs to files: WAV, MP3 and separate stems. */
import type { Song, Track } from '../core/types';
import type { Bank } from './bank';
import { Rig, Sequencer } from './rig';
import { Timeline } from './timeline';

type Progress = (fraction: number) => void;
const RATE = 44100;
const TAIL = 3.2;

/** Applies mixer settings to a song: muted tracks go, volumes and pans are written in. */
export function withMix(song: Song, levels: (t: Track) => { vol: number; pan: number }): Song {
  return {
    ...song,
    tracks: song.tracks.flatMap((t) => {
      const { vol, pan } = levels(t);
      return vol <= 0 ? [] : [{ ...t, vol, pan }];
    }),
  };
}

export async function render(song: Song, bank: Bank, progress: Progress = () => {}, signal?: AbortSignal): Promise<AudioBuffer> {
  await bank.prepare(song, 0, Infinity, (d, n) => progress((d / n) * 0.2));
  const line = new Timeline(song.timing.tempo);
  const seconds = line.toSeconds(song.len) + TAIL;
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.ceil(seconds * RATE), sampleRate: RATE });
  const rig = new Rig(ctx, bank);
  rig.load(song);
  rig.seek(0, 0);
  const seq = new Sequencer(rig, line, 0);
  const origin = 0.02;
  const STEP = 2;
  if (typeof ctx.suspend === 'function') {
    // Scheduling in slices keeps memory flat on long songs and lets progress be shown.
    seq.run(line.toBeats(STEP * 1.5), origin);
    for (let t = STEP; t < seconds - 0.1; t += STEP) {
      void ctx.suspend(t).then(() => {
        if (signal?.aborted) return;
        seq.run(line.toBeats(t + STEP * 1.5), origin);
        progress(0.2 + (0.8 * t) / seconds);
        void ctx.resume();
      });
    }
  } else seq.run(Infinity, origin);
  const done = ctx.startRendering();
  const buffer = await (signal ? Promise.race([done, new Promise<never>((_, no) => signal.addEventListener('abort', () => no(new DOMException('Cancelled', 'AbortError'))))]) : done);
  progress(1);
  return finishLevel(buffer);
}

/** Raises quiet mixes and guards the loudest peak at -1 dB. */
function finishLevel(b: AudioBuffer, gain?: number): AudioBuffer {
  const g = gain ?? gainFor(b);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const x = b.getChannelData(c);
    for (let i = 0; i < x.length; i++) x[i] *= g;
  }
  return b;
}
function gainFor(b: AudioBuffer): number {
  let peak = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  return peak > 0 ? Math.min(4, 0.89 / peak) : 1;
}

export function toWav(b: AudioBuffer): Uint8Array<ArrayBuffer> {
  const n = b.length;
  const ch = [b.getChannelData(0), b.getChannelData(Math.min(1, b.numberOfChannels - 1))];
  const out = new Uint8Array(44 + n * 4);
  const dv = new DataView(out.buffer);
  const tag = (o: number, s: string) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  dv.setUint32(4, 36 + n * 4, true);
  tag(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 2, true);
  dv.setUint32(24, b.sampleRate, true);
  dv.setUint32(28, b.sampleRate * 4, true);
  dv.setUint16(32, 4, true);
  dv.setUint16(34, 16, true);
  tag(36, 'data');
  dv.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, ch[c][i]));
    dv.setInt16(44 + i * 4 + c * 2, Math.round(v * 32767), true);
  }
  return out;
}

export function toMp3(b: AudioBuffer, info: { title: string }, progress: Progress = () => {}): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ progress?: number; data?: Uint8Array<ArrayBuffer> }>) => {
      if (e.data.data) {
        resolve(e.data.data);
        w.terminate();
      } else progress(e.data.progress ?? 0);
    };
    w.onerror = () => {
      w.terminate();
      reject(new Error('The MP3 encoder could not start'));
    };
    const ch = [b.getChannelData(0).slice(), b.getChannelData(1).slice()];
    w.postMessage({ ch, rate: b.sampleRate, title: info.title }, ch.map((c) => c.buffer));
  });
}

/** One WAV per track, plus the full mix, in a zip. */
export async function toStems(song: Song, bank: Bank, midi: Uint8Array, name: string, progress: Progress = () => {}, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const files: Record<string, Uint8Array> = { [`${name}.mid`]: midi };
  const total = song.tracks.length;
  for (let i = 0; i < total; i++) {
    const t = song.tracks[i];
    const b = await render({ ...song, tracks: [t] }, bank, (p) => progress((i + p) / total), signal);
    files[`${String(i + 1).padStart(2, '0')} ${t.name.replace(/[^\p{L}\p{N} _-]/gu, '')}.wav`] = toWav(b);
  }
  const { zipSync } = await import('fflate');
  return zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>;
}
