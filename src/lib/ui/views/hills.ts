import { noteName } from '../../core/theory';
import { clock, sounding, type Painter, type Pen, type Scene } from './scene';

/** One ridge for every few bars. Low notes left, high notes right, taller where more is played. */
export function hills(s: Scene, seconds: (b: number) => number): Painter {
  let each = s.bar;
  while (s.song.len / each > 46) each += s.bar;
  while (s.song.len / each < 14 && each > 0.5) each /= 2;
  const rows = Math.max(1, Math.ceil(s.song.len / each - 1e-6));
  const lo = s.lo - 5;
  const hi = s.hi + 5;
  const fine = 3;
  const cols = (hi - lo) * fine + 1;
  const bump = Array.from({ length: 6 * fine + 1 }, (_, k) => Math.exp(-(((k - 3 * fine) / fine / 1.05) ** 2) / 2));
  const land = Array.from({ length: rows }, () => new Float32Array(cols));
  const pile = (row: Float32Array, p: number, much: number) => bump.forEach((b, k) => (row[Math.round((p - lo) * fine) + k - 3 * fine] += b * much));
  for (const d of s.notes) {
    if (s.song.tracks[d.i].drums) continue;
    for (let r = Math.floor(d.t / each); r < rows && r * each < d.t + d.d - 1e-6; r++) pile(land[r], d.p, d.v * (Math.min(d.t + d.d, (r + 1) * each) - Math.max(d.t, r * each)));
  }
  const top = Math.max(1e-6, ...land.map((r) => Math.max(...r)));
  const side = Math.max(6, s.w * 0.05);
  const w = s.w - 2 * side;
  const tall = Math.min(s.h * 0.17, 110);
  const gap = (s.h - tall - 14) / Math.max(1, rows - 1);
  const X = (c: number) => side + (c / (cols - 1)) * w;
  const Y = (r: number) => tall + r * gap;
  const kind = (r: number) => s.song.timing.sections.findLast((q) => q.t <= (r + 0.5) * each)?.kind ?? 0;
  const ridge = (x: Pen, r: number, alpha: number, row = land[r], fat = 1.5) => {
    x.beginPath();
    for (let c = 0; c < cols; c++) {
      const y = Y(r) - tall * (row[c] / top) ** 0.75;
      if (c) x.lineTo(X(c), y);
      else x.moveTo(X(c), y);
    }
    x.globalAlpha = 1;
    x.fillStyle = s.bg;
    x.fill();
    x.fillStyle = x.strokeStyle = s.color(kind(r));
    x.globalAlpha = 0.16 * alpha;
    x.fill();
    x.globalAlpha = alpha;
    x.lineWidth = fat;
    x.lineJoin = 'round';
    x.stroke();
    x.globalAlpha = 1;
  };
  return {
    live(x, beat, playing) {
      const still = !playing && beat < 0.01;
      const at = Math.min(rows - 1, Math.floor(beat / each));
      for (let r = 0; r < rows; r++) {
        if (still || r !== at) ridge(x, r, still || r < at ? 1 : 0.28);
        else {
          const row = Float32Array.from(land[r]);
          for (const [d, left] of sounding(s, beat)) if (!s.song.tracks[d.i].drums) pile(row, d.p, top * 0.5 * d.v * left);
          ridge(x, r, 1, row.map((v) => Math.min(v, top * 1.25)), 3);
        }
      }
    },
    find(mx, my) {
      if (mx < side || mx > s.w - side) return null;
      const c = Math.round(((mx - side) / w) * (cols - 1));
      // The ridge in front hides the ones behind it.
      for (let r = rows - 1; r >= 0; r--) {
        const y = Y(r) - tall * (land[r][c] / top) ** 0.75;
        if (my < y - 3 || my > Y(r) + 3) continue;
        const q = s.song.timing.sections.findLast((z) => z.t <= (r + 0.5) * each);
        return { t: r * each, x: mx, y, text: `Around ${noteName(lo + c / fine)}, from ${clock(seconds(r * each))}${q ? `, ${q.name}` : ''}` };
      }
      return null;
    },
  };
}
