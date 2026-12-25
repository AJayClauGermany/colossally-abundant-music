import type { Preview } from '../../core/preview';

/** Lowest and highest pitch among some previews, so pictures shown side by side can share one scale. */
export function pitchRange(list: (Preview | null)[]): [number, number] | undefined {
  let lo = 127;
  let hi = 0;
  for (const p of list) if (p?.type === 'notes') for (let i = 2; i < p.notes.length; i += 3) ((lo = Math.min(lo, p.notes[i])), (hi = Math.max(hi, p.notes[i])));
  return hi >= lo ? [lo, hi] : undefined;
}

/** Fills a canvas with a small picture of what comes out of a node, in the canvas's own text colour. */
export function drawPreview(c: HTMLCanvasElement, p: Preview, pad: number, range = pitchRange([p])) {
  const { width: w, height: h } = c;
  const x = c.getContext('2d')!;
  x.fillStyle = getComputedStyle(c).color;
  if (p.type === 'numbers') {
    const lo = Math.min(0, ...p.xs);
    const hi = Math.max(...p.xs, lo + 1e-9);
    const bw = w / p.xs.length;
    p.xs.forEach((v, i) => {
      const y = ((v - lo) / (hi - lo)) * (h - 2 * pad);
      x.fillRect(i * bw + (bw > 5 ? 1 : 0), h - pad / 2 - Math.max(3, y), Math.max(1, bw - (bw > 5 ? 2 : 0)), Math.max(3, y));
    });
  } else if (p.type === 'grid') {
    const cw = w / p.w;
    const ch = h / p.h;
    for (let i = 0; i < p.data.length; i++) if (p.data[i]) x.fillRect((i % p.w) * cw, Math.floor(i / p.w) * ch, Math.max(1, cw - 0.8), Math.max(1, ch - 0.8));
  } else if (p.type === 'rhythm') {
    for (let i = 0; i < p.hits.length; i += 3) {
      const a = (p.hits[i] / p.len) * w;
      const d = (p.hits[i + 1] / p.len) * w;
      const v = p.hits[i + 2];
      x.globalAlpha = 0.28;
      x.fillRect(a, h * 0.55, Math.max(2, d - 2), h * 0.45 - pad / 2);
      x.globalAlpha = 1;
      x.fillRect(a, h - pad / 2 - (h - 1.5 * pad) * v, 4, (h - 1.5 * pad) * v);
    }
  } else if (p.type === 'notes' && range) {
    const n = Math.max(8, range[1] - range[0] + 1);
    const nh = Math.max(2.5, (h - 2 * pad) / n);
    for (let i = 0; i < p.notes.length; i += 3) x.fillRect((p.notes[i] / p.len) * w, pad + ((range[1] - p.notes[i + 2]) / n) * (h - 2 * pad), Math.max(2, (p.notes[i + 1] / p.len) * w - 1), nh);
  }
}
