/** Converts between beats and seconds through tempo changes. */
import type { Timing } from '../core/types';

export class Timeline {
  private seg: { t: number; s: number; bpm: number }[];
  constructor(tempo: Timing['tempo']) {
    const pts = tempo.length ? tempo.slice().sort((a, b) => a.t - b.t) : [{ t: 0, bpm: 100 }];
    let s = 0;
    this.seg = pts.map((p, i) => {
      const t = i === 0 ? 0 : p.t;
      if (i > 0) s += ((t - (i === 1 ? 0 : pts[i - 1].t)) * 60) / pts[i - 1].bpm;
      return { t, s, bpm: p.bpm };
    });
  }
  private find(x: number, key: 't' | 's') {
    let lo = 0;
    let hi = this.seg.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.seg[m][key] <= x) lo = m;
      else hi = m - 1;
    }
    return this.seg[lo];
  }
  toSeconds(beat: number): number {
    const g = this.find(beat, 't');
    return g.s + ((beat - g.t) * 60) / g.bpm;
  }
  toBeats(sec: number): number {
    const g = this.find(sec, 's');
    return g.t + ((sec - g.s) * g.bpm) / 60;
  }
  bpmAt(beat: number): number {
    return this.find(beat, 't').bpm;
  }
}
