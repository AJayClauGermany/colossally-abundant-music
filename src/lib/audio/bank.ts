/** Makes instrument samples in background workers and keeps them for reuse. */
import type { Song, Track } from '../core/types';
import { rootFor, type Sample } from './synth';

export interface Tone {
  buffer: AudioBuffer;
  root: number;
  loop: boolean;
}
const keyOf = (drum: boolean, program: number, root: number) => (drum ? `d${root}` : `${program}.${root}`);
const drumNote = (p: number) => Math.min(81, Math.max(35, p));

export class Bank {
  private tones = new Map<string, Tone>();
  private waiting = new Map<string, { promise: Promise<void>; done: () => void }>();
  private workers: Worker[] = [];
  private next = 0;

  private worker(): Worker {
    const want = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    if (this.workers.length < want) {
      const w = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ key: string; s: Sample }>) => {
        const { key, s } = e.data;
        const buffer = new AudioBuffer({ length: s.ch[0].length, numberOfChannels: s.ch.length, sampleRate: s.rate });
        s.ch.forEach((c, i) => buffer.copyToChannel(c, i));
        this.tones.set(key, { buffer, root: s.root, loop: s.loop });
        this.waiting.get(key)?.done();
        this.waiting.delete(key);
      };
      this.workers.push(w);
      return w;
    }
    return this.workers[this.next++ % this.workers.length];
  }

  private request(drum: boolean, program: number, root: number): Promise<void> | null {
    const key = keyOf(drum, program, root);
    if (this.tones.has(key)) return null;
    let w = this.waiting.get(key);
    if (!w) {
      let done = () => {};
      const promise = new Promise<void>((r) => (done = r));
      w = { promise, done };
      this.waiting.set(key, w);
      this.worker().postMessage({ key, drum, program, root });
    }
    return w.promise;
  }

  /** Starts making everything a song needs. Resolves once notes in [from, to) beats can play. */
  async prepare(song: Song, from = 0, to = Infinity, progress?: (done: number, total: number) => void): Promise<void> {
    const seen = new Set<string>();
    const need: Promise<void>[] = [];
    const later: [boolean, number, number][] = [];
    let ready = 0;
    let total = 0;
    for (const tr of song.tracks) for (const n of tr.notes) {
      const root = tr.drums ? drumNote(n.p) : rootFor(n.p);
      const k = keyOf(!!tr.drums, tr.program, root);
      const soon = n.t + n.d >= from && n.t < to;
      if (seen.has(k) || (!soon && later.length > 400)) continue;
      if (!soon) {
        later.push([!!tr.drums, tr.program, root]);
        continue;
      }
      seen.add(k);
      total++;
      const p = this.request(!!tr.drums, tr.program, root);
      if (p) need.push(p.then(() => progress?.(++ready, total)));
      else ready++;
    }
    for (const l of later) this.request(...l);
    await Promise.all(need);
  }

  /** The tone for a note, or the nearest one that is ready. */
  get(track: Pick<Track, 'drums' | 'program'>, p: number): Tone | null {
    if (track.drums) return this.tones.get(keyOf(true, 0, drumNote(p))) ?? null;
    const root = rootFor(p);
    for (const d of [0, -5, 5, -10, 10, -15, 15]) {
      const t = this.tones.get(keyOf(false, track.program, root + d));
      if (t) return t;
    }
    this.request(false, track.program, root);
    return null;
  }
}
