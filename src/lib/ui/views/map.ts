import { likeness } from '../../core/insights';
import { chordAt, chordName } from '../../core/theory';
import { clock, type Painter, type Scene } from './scene';

/** Every bar against every other. Passages that return show up as slanted lines, and sections as squares. */
export function map(s: Scene, seconds: (b: number) => number): Painter {
  const m = likeness(s.song);
  const h = s.song.harmony?.chords.length ? s.song.harmony : null;
  const top = 22;
  const side = Math.max(80, Math.min(s.w - 16, s.h - top - 6));
  const x0 = (s.w - side) / 2;
  const y0 = top + (s.h - top - 6 - side) / 2;
  const u = side / m.n;
  const names = s.song.timing.sections;
  const at = (beat: number) => (beat / m.size) * u;
  const word = (beat: number) => {
    const q = names.findLast((z) => z.t <= beat + 1e-6);
    return `${clock(seconds(beat))}${q ? ` (${q.name})` : ''}`;
  };
  return {
    steady: true,
    paint(x) {
      x.fillStyle = s.line;
      x.globalAlpha = 0.35;
      x.fillRect(x0, y0, side, side);
      const gap = u > 5 ? 0.6 : 0;
      for (let a = 0; a < m.n; a++)
        for (let b = 0; b < m.n; b++) {
          // Right of the diagonal the notes, left of it the chords.
          const v = a === b ? 0 : b > a || !h ? m.notes[a * m.n + b] : m.chords[a * m.n + b] ** 2;
          if (v < 0.02) continue;
          x.fillStyle = b > a || !h ? s.leaf : s.sun;
          x.globalAlpha = Math.min(1, b > a || !h ? 0.05 + 0.95 * v ** 1.25 : 0.85 * v);
          x.fillRect(x0 + b * u, y0 + a * u, u - gap, u - gap);
        }
      x.globalAlpha = 1;
      x.fillStyle = s.ink;
      for (let a = 0; a < m.n; a++) x.fillRect(x0 + a * u, y0 + a * u, u - gap, u - gap);
      let free = -Infinity;
      for (const q of names) {
        const p = at(q.t);
        x.fillStyle = s.dim;
        x.globalAlpha = 0.45;
        if (q.t > 0) {
          x.fillRect(x0 + p - 0.5, y0, 1, side);
          x.fillRect(x0, y0 + p - 0.5, side, 1);
        }
        x.globalAlpha = 1;
        x.font = s.font(11);
        const w = x.measureText(q.name).width;
        if (w < at(q.d) + 14 && x0 + p > free) {
          x.fillText(q.name, x0 + p + 2, y0 - 7);
          free = x0 + p + w + 8;
        }
      }
      if (x0 > 120) {
        x.fillStyle = s.dim;
        x.font = s.font(12.5);
        x.textAlign = 'left';
        x.fillText('Same notes', x0 + side + 14, y0 + 12);
        x.fillStyle = s.leaf;
        x.fillRect(x0 + side + 14, y0 + 20, 26, 4);
        if (h) {
          x.textAlign = 'right';
          x.fillStyle = s.dim;
          x.fillText('Same chords', x0 - 14, y0 + side - 12);
          x.fillStyle = s.sun;
          x.fillRect(x0 - 40, y0 + side - 6, 26, 4);
        }
        x.textAlign = 'left';
      }
    },
    live(x, beat, playing) {
      if (!playing && beat < 0.01) return;
      const c = Math.min(m.n - 1, Math.floor(beat / m.size));
      const p = at(Math.min(beat, s.song.len));
      x.fillStyle = s.ink;
      x.globalAlpha = 0.1;
      x.fillRect(x0, y0 + c * u, side, u);
      x.fillRect(x0 + c * u, y0, u, side);
      x.globalAlpha = 1;
      // Where else in the song this very bar is played.
      x.strokeStyle = s.ink;
      x.lineWidth = Math.max(1.5, u * 0.16);
      for (let b = 0; b < m.n; b++) {
        if (b === c || m.notes[c * m.n + b] < 0.6) continue;
        const [a, z] = b > c ? [c, b] : [b, c];
        x.strokeRect(x0 + z * u - 1, y0 + a * u - 1, u + 2, u + 2);
      }
      x.fillStyle = s.sun;
      x.beginPath();
      x.arc(x0 + p, y0 + p, Math.max(5, u * 0.55), 0, 7);
      x.fill();
      x.strokeStyle = s.ink;
      x.lineWidth = 2;
      x.stroke();
    },
    find(mx, my) {
      const b = Math.floor((mx - x0) / u);
      const a = Math.floor((my - y0) / u);
      if (a < 0 || b < 0 || a >= m.n || b >= m.n) return null;
      const box = (k: number, l: number) => [x0 + l * u - 1, y0 + k * u - 1, u + 2, u + 2] as const;
      const [first, later] = [Math.min(a, b), Math.max(a, b)];
      const v = m.notes[a * m.n + b];
      const w = m.chords[a * m.n + b];
      const what = m.size > s.bar ? 'stretch' : 'bar';
      const say = v > 0.97 ? 'exactly the same notes' : v > 0.03 ? `${Math.round(v * 100)}% the same notes` : 'no notes in common';
      const chord = h ? (w === 1 ? `, same chords (${chordName(chordAt(h, first * m.size))} …)` : w > 0 ? ', some of the same chords' : ', other chords') : '';
      return {
        t: later * m.size, x: x0 + (b + 0.5) * u, y: y0 + a * u,
        text: a === b ? `The ${what} at ${word(a * m.size)}, against itself` : `The ${what} at ${word(first * m.size)} and the one at ${word(later * m.size)}: ${say}${chord}`,
        mark: (x) => {
          x.strokeStyle = s.ink;
          x.lineWidth = 2;
          x.strokeRect(...box(a, b));
          x.globalAlpha = 0.5;
          x.lineWidth = 1;
          for (const k of [first, later]) {
            x.beginPath();
            x.moveTo(x0 + (b + 0.5) * u, y0 + (a + 0.5) * u);
            x.lineTo(x0 + (k + 0.5) * u, y0 + (k + 0.5) * u);
            x.stroke();
          }
          x.globalAlpha = 1;
        },
      };
    },
  };
}
