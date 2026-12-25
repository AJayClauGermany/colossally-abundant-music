import { about, after, sounding, type Dot, type Painter, type Pen, type Scene } from './scene';

const ANGLE = Math.PI * (3 - Math.sqrt(5));
/** A sunflower head: one floret per note, growing outwards in the order they are played. */
export function petals(s: Scene, seconds: (b: number) => number, max = 2600): Painter {
  const step = Math.max(1, s.notes.length / max);
  const dots = step === 1 ? s.notes : Array.from({ length: Math.floor(s.notes.length / step) }, (_, k) => s.notes[Math.floor(k * step)]);
  const cx = s.w / 2;
  const cy = s.h / 2;
  const gap = Math.min(s.w, s.h) / 2 / Math.sqrt(Math.max(dots.length, 30) + 6) / 1.02;
  const at = (i: number) => [cx + gap * Math.sqrt(i + 0.5) * Math.cos(i * ANGLE), cy + gap * Math.sqrt(i + 0.5) * Math.sin(i * ANGLE)] as const;
  const size = (d: Dot) => gap * (s.song.tracks[d.i].drums ? 0.42 : 0.5 + 0.3 * Math.min(1, d.d / 2)) * (0.72 + 0.4 * d.v);
  const disc = (x: Pen, i: number, r: number) => {
    x.beginPath();
    x.arc(...at(i), r, 0, 7);
    x.fill();
  };
  const rim = (n: number) => Math.max(0, Math.sqrt(n) - 1.6);
  const few = { ...s, notes: dots };
  return {
    paint(x) {
      s.song.tracks.forEach((_, i) => {
        x.fillStyle = s.color(i);
        x.beginPath();
        dots.forEach((d, n) => {
          if (d.i !== i) return;
          const [a, b] = at(n);
          const r = size(d);
          x.moveTo(a + r, b);
          x.arc(a, b, r, 0, 7);
        });
        x.fill();
      });
    },
    cover: (x, beat) => x.arc(cx, cy, gap * rim(after(dots, beat)), 0, 7),
    live(x, beat) {
      const n = after(dots, beat);
      const r = rim(n);
      // Florets on the rim are drawn one by one, so none is cut in half.
      for (let i = Math.max(0, Math.floor((r - 0.9) ** 2 * +(r > 0.9))); i < n; i++) {
        x.fillStyle = s.color(dots[i].i);
        disc(x, i, size(dots[i]));
      }
      for (const [d, left, i] of sounding(few, beat)) {
        x.fillStyle = s.color(d.i);
        x.globalAlpha = 0.25 * left + 0.08;
        disc(x, i, size(d) * (2.2 + 2.2 * left));
        x.globalAlpha = 1;
        disc(x, i, size(d) * (1 + 0.7 * left));
      }
    },
    find(mx, my) {
      const i0 = (Math.hypot(mx - cx, my - cy) / gap) ** 2;
      const span = 40 + 4 * Math.sqrt(i0);
      let best = -1;
      let bd = (gap * 1.6) ** 2;
      for (let i = Math.max(0, Math.floor(i0 - span)); i < Math.min(dots.length, i0 + span); i++) {
        const [a, b] = at(i);
        const q = (a - mx) ** 2 + (b - my) ** 2;
        if (q < bd) ((bd = q), (best = i));
      }
      return best < 0 ? null : { t: dots[best].t, x: at(best)[0], y: at(best)[1], text: about(s.song, dots[best], seconds) };
    },
  };
}
