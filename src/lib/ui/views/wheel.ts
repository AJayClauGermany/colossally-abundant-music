import { chordName, mod, NOTE_NAMES } from '../../core/theory';
import type { Chord } from '../../core/types';
import { clock, sounding, type Painter, type Pen, type Scene } from './scene';

/** The twelve notes in a ring, neighbours in harmony side by side. Every chord is a shape inside it. */
export function wheel(s: Scene, seconds: (b: number) => number): Painter {
  const chords = s.song.harmony?.chords ?? [];
  // The home note of the longest stretch stands at the top.
  const homes = new Map<number, number>();
  for (const c of chords) homes.set(c.key, (homes.get(c.key) ?? 0) + c.d);
  const total = Array<number>(12).fill(0);
  for (const d of s.notes) if (!s.song.tracks[d.i].drums) total[mod(d.p, 12)] += d.d * d.v;
  const home = [...homes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? total.indexOf(Math.max(...total));
  const most = Math.max(1e-6, ...total);
  const cx = s.w / 2;
  const cy = s.h / 2;
  const R = Math.min(s.w, s.h) / 2 - 6;
  const label = Math.max(12, R * 0.085);
  const ring = R * 0.62;
  const angle = (p: number) => (mod((p - home) * 7, 12) / 12) * 2 * Math.PI - Math.PI / 2;
  const at = (p: number, r: number) => [cx + r * Math.cos(angle(p)), cy + r * Math.sin(angle(p))] as const;
  /** Chords that sit close together on the wheel get similar colours. */
  const hue = (c: Chord) => `oklch(${s.dark ? 0.8 : 0.62} 0.15 ${85 + mod((c.tones[0] - home) * 7, 12) * 30})`;
  const shape = (x: Pen, tones: readonly number[], r = ring) => {
    const list = [...new Set(tones.map((t) => mod(t, 12)))].sort((a, b) => angle(a) - angle(b));
    x.beginPath();
    list.forEach((t, k) => (k ? x.lineTo(...at(t, r)) : x.moveTo(...at(t, r))));
    x.closePath();
  };
  const seen = new Map<string, { c: Chord; d: number }>();
  for (const c of chords) {
    const k = [...c.tones].sort((a, b) => a - b).join();
    const was = seen.get(k);
    if (was) was.d += c.d;
    else seen.set(k, { c, d: c.d });
  }
  const chordTotal = chords.reduce((a, c) => a + c.d, 0) || 1;
  const now = (beat: number) => chords.findLast((c) => c.t <= beat + 1e-6);
  const same = (a: Chord, b: Chord) => chordName(a) === chordName(b);
  const middle = (x: Pen, big: string, small: string) => {
    x.textAlign = 'center';
    x.fillStyle = s.ink;
    x.font = s.font(R * 0.16, 700);
    x.fillText(big, cx, cy + R * 0.045);
    x.fillStyle = s.dim;
    x.font = s.font(Math.max(11.5, R * 0.048));
    x.fillText(small, cx, cy + R * 0.125);
    x.textAlign = 'left';
  };
  return {
    steady: true,
    paint(x) {
      const half = Math.PI / 12 - 0.025;
      for (let p = 0; p < 12; p++) {
        const a = angle(p);
        x.fillStyle = s.line;
        x.globalAlpha = 0.55;
        x.beginPath();
        x.arc(cx, cy, R - label * 1.9, a - half, a + half);
        x.arc(cx, cy, ring + 6, a + half, a - half, true);
        x.fill();
        x.globalAlpha = 1;
        x.fillStyle = `oklch(${s.dark ? 0.8 : 0.62} 0.13 ${85 + mod((p - home) * 7, 12) * 30})`;
        x.beginPath();
        x.arc(cx, cy, ring + 6 + (R - label * 1.9 - ring - 6) * Math.sqrt(total[p] / most), a - half, a + half);
        x.arc(cx, cy, ring + 6, a + half, a - half, true);
        x.fill();
        x.fillStyle = p === home ? s.ink : s.dim;
        x.font = s.font(label, p === home ? 700 : 500);
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(NOTE_NAMES[p], ...at(p, R - label * 0.8));
      }
      x.textAlign = 'left';
      x.textBaseline = 'alphabetic';
      x.lineJoin = 'round';
      for (const { c, d } of [...seen.values()].sort((a, b) => a.d - b.d)) {
        shape(x, c.tones);
        x.strokeStyle = hue(c);
        x.globalAlpha = 0.25 + 0.6 * Math.sqrt(d / chordTotal);
        x.lineWidth = 1 + 9 * (d / chordTotal);
        x.stroke();
      }
      x.globalAlpha = 1;
    },
    live(x, beat, playing) {
      if (!playing && beat < 0.01) {
        if (chords.length) {
          x.fillStyle = s.bg;
          x.globalAlpha = 0.8;
          x.beginPath();
          x.arc(cx, cy, R * 0.21, 0, 7);
          x.fill();
          x.globalAlpha = 1;
          middle(x, NOTE_NAMES[home], 'is home');
        }
        return;
      }
      const notes = sounding(s, beat).filter(([d]) => !s.song.tracks[d.i].drums);
      const c = now(beat);
      x.fillStyle = s.bg;
      x.globalAlpha = 0.72;
      x.beginPath();
      x.arc(cx, cy, ring + 3, 0, 7);
      x.fill();
      const color = c ? hue(c) : s.sun;
      shape(x, c ? c.tones : notes.map(([d]) => d.p));
      x.fillStyle = x.strokeStyle = color;
      const fresh = c ? Math.max(0, 1 - (beat - c.t) / 0.8) : 0;
      x.globalAlpha = 0.3 + 0.35 * fresh;
      x.fill();
      x.globalAlpha = 1;
      x.lineJoin = 'round';
      x.lineWidth = 3 + 4 * fresh;
      x.stroke();
      for (const [d, left] of notes) {
        const [a, b] = at(mod(d.p, 12), ring - 9 - ((d.p - s.lo) / Math.max(12, s.hi - s.lo)) * -5);
        x.fillStyle = s.color(d.i);
        x.globalAlpha = 0.3;
        x.beginPath();
        x.arc(a, b, 9 + 11 * left, 0, 7);
        x.fill();
        x.globalAlpha = 1;
        x.beginPath();
        x.arc(a, b, 4 + 4 * left, 0, 7);
        x.fill();
      }
      if (c) {
        const next = chords.find((q) => q.t > beat + 1e-6 && !same(q, c));
        x.fillStyle = s.bg;
        x.globalAlpha = 0.8;
        x.beginPath();
        x.arc(cx, cy, R * 0.21, 0, 7);
        x.fill();
        x.globalAlpha = 1;
        middle(x, chordName(c), next ? `then ${chordName(next)}` : 'the last chord');
      }
    },
    find(mx, my) {
      const r = Math.hypot(mx - cx, my - cy);
      if (r < ring || r > R) return null;
      const p = Array.from({ length: 12 }, (_, k) => k).sort((a, b) => Math.hypot(at(a, r)[0] - mx, at(a, r)[1] - my) - Math.hypot(at(b, r)[0] - mx, at(b, r)[1] - my))[0];
      const first = chords.find((c) => mod(c.tones[0], 12) === p);
      const sum = total.reduce((a, b) => a + b, 0) || 1;
      const [x, y] = at(p, R - label * 1.9);
      const share = Math.round((100 * total[p]) / sum);
      return { t: first?.t ?? -1, x, y, text: `${NOTE_NAMES[p]} is ${share < 1 ? 'hardly heard' : `${share}% of the song`}${first ? `. First ${chordName(first)} chord at ${clock(seconds(first.t))}` : ''}` };
    },
  };
}
