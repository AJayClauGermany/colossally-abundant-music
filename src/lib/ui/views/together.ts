import { family } from '../../core/compare';
import { pairs, players, type Pair } from '../../core/insights';
import { after, clock, sounding, type Painter, type Pen, type Scene } from './scene';

/** Everyone in the band in a circle, tied to the ones they play with. */
export function together(s: Scene, seconds: (b: number) => number): Painter {
  const ps = players(s.song);
  const all = pairs(s.song, ps).filter((p) => p.together > 0.04).sort((a, b) => a.together - b.together);
  const cx = s.w / 2;
  const cy = s.h / 2;
  const small = Math.min(s.w, s.h);
  // Names go under each circle, or over the ones at the top, so nothing needs room at the sides.
  const most = Math.max(14, small * 0.075);
  const rx = Math.max(60, Math.min(s.w / 2 - Math.max(58, most + 8), s.h * 0.72));
  const ry = Math.max(50, (s.h - 2 * most - 88) / 2);
  const big = Math.max(...ps.map((p) => p.share));
  const spot = ps.map((p, i) => {
    const a = (i / ps.length) * 2 * Math.PI - Math.PI / 2 + (ps.length === 2 ? -Math.PI / 2 : 0);
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), r: Math.max(11, most * Math.sqrt(p.share / big)), color: s.color(p.track) };
  });
  const wide = (p: Pair) => 1 + small * 0.05 * p.together ** 1.6;
  // Bent towards the middle, so ties between neighbours do not hide behind the rim.
  const bend = (p: Pair) => {
    const [a, b] = [spot[p.a], spot[p.b]];
    return { x: (a.x + b.x) / 2 + (cx - (a.x + b.x) / 2) * 0.55, y: (a.y + b.y) / 2 + (cy - (a.y + b.y) / 2) * 0.55 };
  };
  const tie = (x: Pen, p: Pair) => {
    const [a, b, m] = [spot[p.a], spot[p.b], bend(p)];
    x.beginPath();
    x.moveTo(a.x, a.y);
    x.quadraticCurveTo(m.x, m.y, b.x, b.y);
  };
  const ink = (x: Pen, p: Pair) => {
    const [a, b] = [spot[p.a], spot[p.b]];
    const g = x.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, a.color);
    g.addColorStop(1, b.color);
    return g;
  };
  /** Every moment each one starts a note, in twelfths of a beat */
  const starts = ps.map((p) => [...new Set(p.notes.map((n) => Math.round(n.t * 12)))].sort((a, b) => a - b));
  const last = (i: number, beat: number) => {
    const l = starts[i];
    let a = 0;
    let b = l.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (l[m] <= beat * 12 + 0.01) a = m + 1;
      else b = m;
    }
    return a ? l[a - 1] : -1;
  };
  const who = new Map<number, number>();
  s.song.tracks.forEach((t, i) => who.set(i, ps.findIndex((p) => p.name === family(t))));
  const pct = (x: number) => `${Math.round(100 * x)}%`;
  const say = (p: Pair) => {
    const [few, many] = ps[p.a].notes.length <= ps[p.b].notes.length ? [p.a, p.b] : [p.b, p.a];
    return `${ps[few].name} starts together with ${ps[many].name} ${pct(p.together)} of the time.${p.same + p.apart ? (p.apart > 0.55 ? ' Then they mostly move apart.' : p.same > 0.55 ? ' Then they mostly move the same way.' : ' Then they move apart as often as together.') : ''}${p.turns > 0.5 ? ' They mostly take turns.' : ''}`;
  };
  return {
    steady: true,
    paint(x) {
      x.lineCap = 'round';
      for (const p of all) {
        x.strokeStyle = ink(x, p);
        x.lineWidth = wide(p);
        x.globalAlpha = 0.16 + 0.42 * p.together;
        tie(x, p);
        x.stroke();
      }
      x.globalAlpha = 1;
      spot.forEach((q, i) => {
        x.fillStyle = s.bg;
        x.beginPath();
        x.arc(q.x, q.y, q.r + 4, 0, 7);
        x.fill();
        x.fillStyle = q.color;
        x.beginPath();
        x.arc(q.x, q.y, q.r, 0, 7);
        x.fill();
        const y = q.y < cy - ry * 0.5 ? q.y - q.r - 24 : q.y + q.r + 20;
        const at = Math.max(54, Math.min(s.w - 54, q.x));
        x.textAlign = 'center';
        x.fillStyle = s.ink;
        x.font = s.font(13.5, 650);
        x.fillText(ps[i].name.length > 14 && s.w < 700 ? `${ps[i].name.slice(0, 13)}…` : ps[i].name, at, y);
        x.fillStyle = s.dim;
        x.font = s.font(12);
        x.fillText(`${pct(ps[i].share)} of the notes`, at, y + 16);
      });
      x.textAlign = 'left';
      if (ps.length < 2) {
        x.fillStyle = s.dim;
        x.textAlign = 'center';
        x.font = s.font(14);
        x.fillText('Only one part plays, so there is nobody to play with.', cx, cy);
        x.textAlign = 'left';
      }
    },
    live(x, beat, playing) {
      if (!playing && beat < 0.01) return;
      const now = ps.map((_, i) => last(i, beat));
      x.lineCap = 'round';
      for (const p of all) {
        const age = beat - now[p.a] / 12;
        if (now[p.a] < 0 || now[p.a] !== now[p.b] || age > 0.9) continue;
        const k = (1 - age / 0.9) ** 1.5;
        x.strokeStyle = ink(x, p);
        x.lineWidth = wide(p) + 3 * k;
        x.globalAlpha = 0.95 * k;
        tie(x, p);
        x.stroke();
      }
      const loud = new Map<number, number>();
      for (const [d, left] of sounding(s, beat)) {
        const i = who.get(d.i) ?? -1;
        if (i >= 0) loud.set(i, Math.max(loud.get(i) ?? 0, left * (0.5 + d.v / 2)));
      }
      spot.forEach((q, i) => {
        const v = loud.get(i) ?? 0;
        x.globalAlpha = 1;
        x.fillStyle = s.bg;
        x.beginPath();
        x.arc(q.x, q.y, q.r + 4, 0, 7);
        x.fill();
        x.fillStyle = q.color;
        x.globalAlpha = 0.26 * v;
        x.beginPath();
        x.arc(q.x, q.y, q.r + 5 + 14 * v, 0, 7);
        x.fill();
        // Silent parts step back.
        x.globalAlpha = v ? 1 : 0.35;
        x.beginPath();
        x.arc(q.x, q.y, q.r, 0, 7);
        x.fill();
      });
      x.globalAlpha = 1;
    },
    find(mx, my) {
      for (const [i, q] of spot.entries()) if (Math.hypot(mx - q.x, my - q.y) < q.r + 6) {
        const t = ps[i].notes[0].t;
        const next = s.notes[after(s.notes, t - 0.01)];
        const best = [...all].reverse().find((p) => p.a === i || p.b === i);
        return { t: next ? t : -1, x: q.x, y: q.y - q.r, text: `${ps[i].name} plays in ${pct(ps[i].on)} of the bars, first at ${clock(seconds(t))}.${best ? ` Closest to ${ps[best.a === i ? best.b : best.a].name}.` : ''}`, mark: (x) => {
          x.lineCap = 'round';
          for (const p of all) if (p.a === i || p.b === i) {
            x.strokeStyle = ink(x, p);
            x.globalAlpha = 0.9;
            x.lineWidth = wide(p);
            tie(x, p);
            x.stroke();
          }
        } };
      }
      let best: Pair | null = null;
      let near = 9;
      for (const p of all) {
        const [a, b, m] = [spot[p.a], spot[p.b], bend(p)];
        for (let k = 1; k < 24; k++) {
          const t = k / 24;
          const u = 1 - t;
          const d = Math.hypot(mx - (u * u * a.x + 2 * u * t * m.x + t * t * b.x), my - (u * u * a.y + 2 * u * t * m.y + t * t * b.y)) - wide(p) / 2;
          if (d < near) ((near = d), (best = p));
        }
      }
      if (!best) return null;
      const p = best;
      return { t: p.at, x: mx, y: my, text: `${say(p)} Click for ${clock(seconds(p.at))}, where they meet most.`, mark: (x) => {
        x.lineCap = 'round';
        x.strokeStyle = ink(x, p);
        x.lineWidth = wide(p) + 3;
        tie(x, p);
        x.stroke();
      } };
    },
  };
}
