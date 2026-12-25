import { echoes, type Echo } from '../../core/echoes';
import { clock, type Painter, type Pen, type Scene } from './scene';

/** Arcs that join each passage to the next time it comes back. */
export function arcs(s: Scene, seconds: (b: number) => number): Painter {
  const all = echoes(s.song);
  const pad = 10;
  const px = (s.w - 2 * pad) / s.song.len;
  const X = (bar: number) => pad + Math.min(s.song.len, bar * s.bar) * px;
  const strip = Math.max(26, Math.min(54, s.h * 0.09));
  const down = all.some((e) => !e.same) ? 0.36 : 0.08;
  const mid = Math.round((s.h - strip) * (1 - down));
  const widest = Math.max(1, ...all.map((e) => X(e.to + e.bars) - X(e.from))) / 2;
  const under = mid + strip + 20;
  // Taller than a true circle when there is room, but never by much.
  const squash = { up: Math.min(1.3, (mid - 8) / widest), down: Math.min(1, (s.h - under - 4) / widest) };
  const band = (x: Pen, e: Echo) => {
    const [a, b, c, d] = [X(e.from), X(e.from + e.bars), X(e.to), X(e.to + e.bars)];
    const k = e.same ? squash.up : squash.down;
    const y = e.same ? mid : under;
    x.beginPath();
    x.ellipse((a + d) / 2, y, (d - a) / 2, ((d - a) / 2) * k, 0, Math.PI, 0, !e.same);
    x.ellipse((b + c) / 2, y, Math.max(0, (c - b) / 2), Math.max(0, ((c - b) / 2) * k), 0, 0, Math.PI, e.same);
    x.closePath();
  };
  const name = (e: Echo) => `${s.song.tracks[e.i].name}: ${e.bars === 1 ? 'one bar' : `${e.bars} bars`} from ${clock(seconds(e.from * s.bar))} ${e.same ? 'come back' : 'come back with new notes'}${e.bars === 1 ? '' : ''} at ${clock(seconds(e.to * s.bar))}`.replace('one bar', 'a bar').replace(/(a bar from .*?) come back/, '$1 comes back');
  return {
    paint(x) {
      for (const e of all) {
        x.fillStyle = s.color(e.i);
        x.globalAlpha = e.same ? 0.2 : 0.15;
        band(x, e);
        x.fill();
      }
      x.globalAlpha = 1;
      s.song.timing.sections.forEach((q) => {
        x.fillStyle = s.line;
        x.fillRect(pad + q.t * px, mid, 1, strip + 16);
        x.fillStyle = s.dim;
        x.font = s.font(11);
        if (x.measureText(q.name).width < q.d * px - 8) x.fillText(q.name, pad + q.t * px + 5, mid + strip + 13);
      });
      for (const d of s.notes) {
        const drums = s.song.tracks[d.i].drums;
        x.fillStyle = s.color(d.i);
        x.globalAlpha = drums ? 0.35 : 0.9;
        x.fillRect(pad + d.t * px, drums ? mid + strip - 5 : mid + 3 + ((s.hi - d.p) / (s.hi - s.lo + 1)) * (strip - 11), Math.max(1, (drums ? 0.1 : d.d) * px - 0.4), 2);
      }
      x.globalAlpha = 1;
    },
    steady: true,
    live(x, beat, playing) {
      if (!playing && beat < 0.01) return;
      const b = beat / s.bar;
      for (const e of all) {
        const first = b >= e.from && b < e.from + e.bars;
        const again = b >= e.to && b < e.to + e.bars;
        if (!first && !again) continue;
        x.fillStyle = s.color(e.i);
        x.globalAlpha = again ? 0.75 : 0.42;
        band(x, e);
        x.fill();
      }
      x.globalAlpha = 1;
      x.fillStyle = s.ink;
      x.fillRect(pad + beat * px - 1, mid - 4, 2, strip + 8);
    },
    find(mx, my) {
      const up = my < mid;
      if (my >= mid && my <= under) {
        const t = Math.max(0, Math.min(s.song.len - 0.01, (mx - pad) / px));
        const q = s.song.timing.sections.findLast((z) => z.t <= t);
        return { t: Math.floor(t / s.bar) * s.bar, x: mx, y: mid, text: `${clock(seconds(t))}${q ? `, ${q.name}` : ''}` };
      }
      // The smallest arc under the pointer is the one that is hardest to hit, so it wins.
      let best: Echo | null = null;
      let size = Infinity;
      for (const e of all) {
        if (e.same !== up) continue;
        const [a, b, c, d] = [X(e.from), X(e.from + e.bars), X(e.to), X(e.to + e.bars)];
        const k = up ? squash.up : squash.down;
        const dy = Math.abs(my - (up ? mid : under)) / k;
        const out = Math.hypot(mx - (a + d) / 2, dy) - (d - a) / 2;
        const inn = Math.hypot(mx - (b + c) / 2, dy) - (c - b) / 2;
        if (out > 1.5 || inn < -1.5 || d - a >= size) continue;
        ((best = e), (size = d - a));
      }
      if (!best) return null;
      const e = best;
      return {
        t: e.from * s.bar, x: mx, y: my, text: name(e),
        mark: (x) => {
          x.fillStyle = x.strokeStyle = s.color(e.i);
          x.globalAlpha = 0.8;
          band(x, e);
          x.fill();
          x.globalAlpha = 1;
          for (const f of [e.from, e.to]) x.strokeRect(X(f), mid + 0.5, X(f + e.bars) - X(f), strip - 1);
        },
      };
    },
  };
}
