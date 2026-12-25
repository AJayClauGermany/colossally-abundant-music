import { mod } from '../../core/theory';
import { about, sounding, type Dot, type Painter, type Pen, type Scene } from './scene';

/** Beats in one turn: the usual length of a section, so that what repeats lines up. */
export function turnOf(s: Scene): number {
  const count = new Map<number, number>();
  for (const x of s.song.timing.sections) count.set(x.d, (count.get(x.d) ?? 0) + x.d);
  let turn = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? s.bar * 8;
  while (turn < s.bar * 4) turn *= 2;
  while (s.song.len / turn > 11) turn *= 2;
  while (s.song.len / turn < 3 && turn >= s.bar * 4 && turn % (s.bar * 2) === 0) turn /= 2;
  return turn;
}
/** Like the groove of a record: time runs round and outwards, higher notes sit further out within the groove. */
export function spiral(s: Scene, seconds: (b: number) => number): Painter {
  const turn = turnOf(s);
  const cx = s.w / 2;
  const cy = s.h / 2;
  const R = Math.min(s.w, s.h) / 2 - 4;
  const r0 = R * 0.13;
  const wide = (R - r0) / (s.song.len / turn + 1);
  const radius = (t: number) => r0 + (wide * t) / turn;
  const angle = (t: number) => (t / turn) * 2 * Math.PI - Math.PI / 2;
  const point = (t: number, up: number) => [cx + (radius(t) + up) * Math.cos(angle(t)), cy + (radius(t) + up) * Math.sin(angle(t))] as const;
  const height = (d: Dot) => wide * (s.song.tracks[d.i].drums ? 0.05 : 0.14 + (0.76 * (d.p - s.lo)) / Math.max(12, s.hi - s.lo));
  const thick = Math.max(1.3, Math.min(5, wide * 0.055));
  /** Follows the groove from one beat to another. */
  const groove = (x: Pen, a: number, b: number, up: number, move = true) => {
    const n = Math.max(1, Math.ceil(((Math.abs(b - a) / turn) * 2 * Math.PI * radius(b)) / 7));
    for (let k = 0; k <= n; k++) {
      const p = point(a + ((b - a) * k) / n, up);
      if (!k && move) x.moveTo(...p);
      else x.lineTo(...p);
    }
  };
  const mark = (x: Pen, d: Dot, fat = 1) => {
    if (s.song.tracks[d.i].drums) {
      const [a, b] = point(d.t, height(d));
      x.moveTo(a + thick * 0.55 * fat, b);
      x.arc(a, b, thick * 0.55 * fat, 0, 7);
    } else groove(x, d.t, Math.min(s.song.len, d.t + Math.max(d.d * 0.92, (thick * turn) / (2 * Math.PI * radius(d.t)))), height(d));
  };
  return {
    paint(x) {
      x.strokeStyle = s.line;
      x.lineWidth = 1;
      x.beginPath();
      for (let b = 0; b < turn - 1e-6; b += s.bar) {
        x.moveTo(...point(b, 0));
        x.lineTo(cx + R * Math.cos(angle(b)), cy + R * Math.sin(angle(b)));
      }
      groove(x, 0, s.song.len, 0);
      x.stroke();
      x.lineCap = 'round';
      s.song.tracks.forEach((t, i) => {
        x.fillStyle = x.strokeStyle = s.color(i);
        x.lineWidth = thick;
        x.beginPath();
        for (const d of s.notes) if (d.i === i) mark(x, d);
        if (t.drums) x.fill();
        else x.stroke();
      });
    },
    cover(x, beat) {
      // Everything inside the outer edge of the last full turn has been played.
      const n = 180;
      for (let k = 0; k <= n; k++) {
        const t = beat - turn + (turn * k) / n;
        const r = Math.max(0, radius(t) + wide);
        const p = [cx + r * Math.cos(angle(t)), cy + r * Math.sin(angle(t))] as const;
        if (k) x.lineTo(...p);
        else x.moveTo(...p);
      }
      x.closePath();
    },
    live(x, beat) {
      x.lineCap = 'round';
      for (const [d, left] of sounding(s, beat)) {
        x.fillStyle = x.strokeStyle = s.color(d.i);
        for (const [fat, alpha] of [[2.4 + 1.4 * left, 0.25], [1.5, 1]]) {
          x.globalAlpha = alpha;
          x.lineWidth = thick * fat;
          x.beginPath();
          mark(x, d, fat);
          if (s.song.tracks[d.i].drums) x.fill();
          else x.stroke();
        }
      }
      x.globalAlpha = 1;
      x.strokeStyle = s.ink;
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(...point(beat, 0));
      x.lineTo(...point(beat, wide));
      x.stroke();
    },
    find(mx, my) {
      const r = Math.hypot(mx - cx, my - cy);
      const part = mod(Math.atan2(my - cy, mx - cx) + Math.PI / 2, 2 * Math.PI) / (2 * Math.PI);
      const t = turn * (Math.floor((r - r0) / wide - part) + part);
      if (t < 0 || t > s.song.len) return null;
      const up = r - radius(t);
      let best: Dot | null = null;
      let bd = 9;
      for (const d of s.notes) {
        if (d.t > t + 1) break;
        const px = 2 * Math.PI * r / turn;
        const off = Math.max(0, d.t - t, t - d.t - (s.song.tracks[d.i].drums ? 0 : d.d)) * px;
        const q = Math.hypot(off, height(d) - up);
        if (q < bd) ((bd = q), (best = d));
      }
      if (!best) return null;
      const [x, y] = point(best.t, height(best));
      return { t: best.t, x, y, text: about(s.song, best, seconds) };
    },
  };
}
