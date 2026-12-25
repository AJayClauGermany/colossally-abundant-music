import { noteName, pc } from '../../core/theory';
import { DRUMS } from '../../core/gm';
import { about, after, sounding, type Dot, type Painter, type Scene } from './scene';

const BLACK = [1, 3, 6, 8, 10];
const white = (p: number) => !BLACK.includes(pc(p));
/** Notes fall onto a piano keyboard and light the key they land on. Drums fall onto pads of their own. */
export function rain(s: Scene, seconds: (b: number) => number): Painter {
  let lo = s.lo;
  let hi = s.hi;
  while (pc(lo) !== 0) lo--;
  while (pc(hi) !== 11) hi++;
  const pads = [...new Set(s.notes.filter((d) => s.song.tracks[d.i].drums).map((d) => d.p))].sort((a, b) => a - b);
  const drumW = pads.length ? Math.min(s.w * 0.17, pads.length * 26) : 0;
  const left = drumW ? drumW + 12 : 0;
  const whites = Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).filter(white);
  const kw = (s.w - left) / whites.length;
  const keyH = Math.max(46, Math.min(96, kw * 4.4, s.h * 0.2));
  const floor = s.h - keyH;
  const key = (p: number) => {
    const n = whites.indexOf(white(p) ? p : p - 1);
    return white(p) ? { x: left + n * kw, w: kw } : { x: left + (n + 1) * kw - kw * 0.31, w: kw * 0.62 };
  };
  const place = (d: Dot) => {
    if (!s.song.tracks[d.i].drums) return key(d.p);
    const w = drumW / pads.length;
    return { x: pads.indexOf(d.p) * w + 1.5, w: w - 3 };
  };
  const speed = floor / Math.max(6, s.bar * 2.5);
  const longest = Math.max(1, ...s.notes.map((d) => d.d));
  const box = (d: Dot, beat: number) => {
    const { x, w } = place(d);
    const h = s.song.tracks[d.i].drums ? 7 : Math.max(5, d.d * speed - 2);
    return { x: x + 0.5, w: Math.max(2, w - 1), y: floor - (d.t - beat) * speed - h, h };
  };
  return {
    live(x, beat, playing) {
      x.save();
      x.beginPath();
      x.rect(0, 0, s.w, floor);
      x.clip();
      x.fillStyle = s.line;
      for (let b = Math.ceil(beat / s.bar) * s.bar; b < beat + floor / speed; b += s.bar) x.fillRect(0, floor - (b - beat) * speed, s.w, 1);
      x.globalAlpha = 0.5;
      for (let p = lo; p <= hi; p += 12) x.fillRect(key(p).x, 0, 1, floor);
      const end = after(s.notes, beat + floor / speed);
      for (let k = after(s.notes, beat - longest); k < end; k++) {
        const d = s.notes[k];
        const r = box(d, beat);
        if (r.y > floor) continue;
        x.fillStyle = s.color(d.i);
        x.globalAlpha = 0.45 + 0.55 * d.v;
        x.beginPath();
        x.roundRect(r.x, r.y, r.w, r.h, Math.min(4, r.w / 2.5));
        x.fill();
      }
      x.restore();
      const lit = new Map<string, [string, number]>();
      if (playing || beat > 0) for (const [d, l] of sounding(s, beat)) lit.set(`${s.song.tracks[d.i].drums ? 'd' : 'k'}${d.p}`, [s.color(d.i), l]);
      const paper = s.dark ? '#dfe7df' : '#ffffff';
      for (const flat of [false, true]) {
        for (let p = lo; p <= hi; p++) {
          if (white(p) === flat) continue;
          const { x: a, w } = key(p);
          const h = flat ? keyH * 0.6 : keyH;
          x.globalAlpha = 1;
          x.fillStyle = flat ? '#1c2621' : paper;
          x.beginPath();
          x.roundRect(a + 0.5, floor, w - 1, h - 1, [0, 0, 3, 3]);
          x.fill();
          const on = lit.get(`k${p}`);
          if (on) {
            x.fillStyle = on[0];
            x.globalAlpha = 0.55 + 0.45 * on[1];
            x.fill();
            x.globalAlpha = 0.25 * on[1];
            x.fillRect(a - w * 0.2, floor - 26, w * 1.4, 26);
          }
          if (!flat && pc(p) === 0 && kw > 13) {
            x.globalAlpha = 1;
            x.fillStyle = '#5b6a61';
            x.font = s.font(Math.min(11, kw * 0.62));
            x.textAlign = 'center';
            x.fillText(noteName(p), a + w / 2, s.h - 8);
            x.textAlign = 'left';
          }
        }
      }
      pads.forEach((p, k) => {
        const w = drumW / pads.length;
        const on = lit.get(`d${p}`);
        x.globalAlpha = 1;
        x.fillStyle = s.line;
        x.beginPath();
        x.roundRect(k * w + 1.5, floor + 3, w - 3, keyH - 8, 5);
        x.fill();
        if (!on) return;
        x.globalAlpha = 0.4 + 0.6 * on[1];
        x.fillStyle = on[0];
        x.fill();
      });
      x.globalAlpha = 1;
    },
    find(mx, my, beat) {
      if (my > floor) {
        const pad = mx < drumW ? pads[Math.floor((mx / drumW) * pads.length)] : undefined;
        return pad === undefined ? null : { t: beat, x: mx, y: floor, text: DRUMS[pad] ?? 'Drum' };
      }
      const end = after(s.notes, beat + floor / speed);
      for (let k = end - 1; k >= 0 && s.notes[k].t > beat - longest; k--) {
        const r = box(s.notes[k], beat);
        if (mx >= r.x - 1 && mx <= r.x + r.w + 1 && my >= r.y - 1 && my <= r.y + r.h + 1) return { t: s.notes[k].t, x: r.x + r.w / 2, y: Math.max(12, r.y), text: about(s.song, s.notes[k], seconds) };
      }
      return null;
    },
  };
}
