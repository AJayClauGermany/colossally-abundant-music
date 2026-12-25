/** Synthesised drum kit, one recipe per General MIDI drum note. */
import { Rng } from '../core/rng';
import { fadeEnd, level, noiseBand, RATE, ringing, type Sample } from './synth';

type Buf = Float32Array<ArrayBuffer>;
const buf = (sec: number): Buf => new Float32Array(Math.floor(sec * RATE));
const add = (a: Buf, b: Buf, g = 1) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * g;
};

/** A drum skin: a sine that drops in pitch. */
function skin(out: Buf, from: number, to: number, drop: number, decay: number, g = 1) {
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * (to + (from - to) * Math.exp(-t / drop))) / RATE;
    out[i] += g * Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, i / 30);
  }
}

function highpass(x: Buf, f: number, times = 1) {
  const a = Math.exp((-2 * Math.PI * f) / RATE);
  for (let k = 0; k < times; k++) {
    let px = 0;
    let y = 0;
    for (let i = 0; i < x.length; i++) {
      y = a * (y + x[i] - px);
      px = x[i];
      x[i] = y;
    }
  }
}

/** Metal: clashing square waves plus noise, with the lows removed. */
function metal(sec: number, decay: number, r: Rng, tone: number, hp: number, noise: number): Buf {
  const x = buf(sec);
  const fs = [205.3, 304.4, 369.6, 522.7, 540, 800, 1117, 1370].map((f) => f * tone * r.range(0.98, 1.02));
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    let s = 0;
    for (const f of fs) s += (f * t) % 1 < 0.5 ? 1 : -1;
    x[i] = ((s / fs.length) * (1 - noise) + r.range(-1, 1) * noise) * (0.75 * Math.exp(-t / decay) + 0.25 * Math.exp(-t / (decay * 0.2)));
  }
  highpass(x, hp, 3);
  return x;
}

function tom(f: number, decay: number, r: Rng): Buf {
  const x = buf(decay * 5);
  skin(x, f * 1.6, f, 0.035, decay);
  skin(x, f * 2.5, f * 1.55, 0.03, decay * 0.5, 0.35);
  add(x, noiseBand(x.length, r, () => f * 7, 0.8, (t) => Math.exp(-t * 70)), 0.4);
  return x;
}

function bongo(f: number, decay: number, r: Rng, slap = 0.3): Buf {
  const x = buf(Math.max(0.12, decay * 5));
  skin(x, f * 1.12, f, 0.02, decay);
  skin(x, f * 1.7, f * 1.62, 0.02, decay * 0.45, 0.35);
  add(x, noiseBand(x.length, r, () => f * 5, 0.6, (t) => Math.exp(-t * 160)), slap);
  return x;
}

function tones(sec: number, list: [number, number, number][], click = 0, r?: Rng): Buf {
  const x = buf(sec);
  for (const [f, a, t] of list) ringing(x, f, a, t);
  if (click && r) add(x, noiseBand(x.length, r, () => 5000, 0.8, (t) => Math.exp(-t * 700)), click);
  return x;
}

function shaker(sec: number, f: number, shape: (t: number) => number, r: Rng): Buf {
  const x = noiseBand(Math.floor(sec * RATE), r, () => f, 0.5, shape);
  highpass(x, 3000);
  return x;
}

function scrape(sec: number, r: Rng): Buf {
  const x = noiseBand(Math.floor(sec * RATE), r, (t) => 2300 + 1500 * (t / sec), 0.25, (t) => ((t * (sec > 0.3 ? 62 : 95)) % 1 < 0.35 ? 1 : 0.08) * Math.sin(Math.PI * Math.min(1, t / sec)) ** 0.5);
  return x;
}

function whistle(sec: number, r: Rng): Buf {
  const x = buf(sec);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * (2500 + 160 * Math.sin(2 * Math.PI * 32 * t))) / RATE;
    x[i] = (Math.sin(ph) + r.range(-0.12, 0.12)) * Math.min(1, t * 90) * Math.min(1, (sec - t) * 40);
  }
  return x;
}

function cuica(sec: number, up: boolean): Buf {
  const x = buf(sec);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const u = i / x.length;
    ph += (2 * Math.PI * (up ? 420 + 380 * Math.sin(u * Math.PI) : 520 - 120 * u)) / RATE;
    x[i] = Math.tanh(2.4 * Math.sin(ph)) * Math.sin(Math.PI * u) ** 0.6;
  }
  return x;
}

function snare(r: Rng, tone: number, rattle: number, bright: number): Buf {
  const x = buf(0.42);
  skin(x, tone * 1.5, tone, 0.018, 0.075);
  skin(x, tone * 2.4, tone * 1.72, 0.015, 0.05, 0.6);
  const n = noiseBand(x.length, r, () => bright, 0.9, (t) => 0.85 * Math.exp(-t / rattle) + 0.6 * Math.exp(-t * 90));
  highpass(n, 900);
  add(x, n, 1.5);
  return x;
}

function kick(r: Rng, f: number, decay: number, click: number): Buf {
  const x = buf(0.6);
  skin(x, f * 4.6, f, 0.022, decay);
  add(x, noiseBand(x.length, r, () => 3200, 0.8, (t) => Math.exp(-t * 330)), click);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(1.5 * x[i]);
  return x;
}

function clap(r: Rng): Buf {
  const x = noiseBand(Math.floor(0.36 * RATE), r, () => 1450, 0.55, (t) => {
    let e = 0;
    for (const o of [0, 0.011, 0.023]) if (t >= o) e = Math.max(e, Math.exp(-(t - o) * 210));
    return t >= 0.034 ? Math.max(e, 0.75 * Math.exp(-(t - 0.034) * 17)) : e;
  });
  highpass(x, 600);
  return x;
}

type Recipe = [make: (r: Rng) => Buf, gain: number];
const RECIPES: Record<number, Recipe> = {
  35: [(r) => kick(r, 44, 0.17, 0.2), 3], 36: [(r) => kick(r, 51, 0.125, 0.45), 3],
  37: [(r) => tones(0.12, [[1720, 1, 0.05], [2630, 0.6, 0.035], [480, 0.5, 0.05]], 0.6, r), -4],
  38: [(r) => snare(r, 186, 0.085, 4200), 1], 40: [(r) => snare(r, 225, 0.065, 5200), 1], 39: [clap, 0],
  41: [(r) => tom(74, 0.24, r), 1], 43: [(r) => tom(88, 0.23, r), 1], 45: [(r) => tom(104, 0.21, r), 1], 47: [(r) => tom(124, 0.2, r), 1], 48: [(r) => tom(148, 0.18, r), 1], 50: [(r) => tom(176, 0.17, r), 1],
  42: [(r) => metal(0.16, 0.028, r, 1.5, 6800, 0.45), -7], 44: [(r) => metal(0.18, 0.036, r, 1.35, 5600, 0.5), -9], 46: [(r) => metal(0.9, 0.22, r, 1.5, 6400, 0.45), -7],
  49: [(r) => metal(2.6, 0.62, r, 1.13, 3600, 0.6), -5], 57: [(r) => metal(2.4, 0.55, r, 1.27, 4000, 0.6), -5], 55: [(r) => metal(1.1, 0.25, r, 1.6, 4800, 0.55), -6], 52: [(r) => metal(1.8, 0.4, r, 0.86, 2500, 0.55), -5],
  51: [(r) => ride(r, 1, 0.5), -8], 59: [(r) => ride(r, 1.12, 0.5), -8], 53: [(r) => ride(r, 1.3, 1.6), -8],
  54: [(r) => { const x = metal(0.32, 0.07, r, 2.3, 7500, 0.3); add(x, shaker(0.32, 8000, (t) => Math.exp(-t * 22), r), 0.5); return x; }, -7],
  56: [(r) => { const x = buf(0.4); for (let i = 0; i < x.length; i++) { const t = i / RATE; x[i] = (((562 * t) % 1 < 0.5 ? 1 : -1) + ((845 * t) % 1 < 0.5 ? 1 : -1)) * (0.6 * Math.exp(-t * 45) + 0.4 * Math.exp(-t * 10)); } highpass(x, 500, 2); void r; return x; }, -6],
  58: [(r) => noiseBand(Math.floor(1.1 * RATE), r, () => 2700, 0.18, (t) => ((t * 24) % 1 < 0.4 ? 1 : 0.15) * Math.exp(-t * 3.2)), -6],
  60: [(r) => bongo(395, 0.055, r), -2], 61: [(r) => bongo(270, 0.07, r), -2], 62: [(r) => bongo(330, 0.03, r, 0.7), -2], 63: [(r) => bongo(255, 0.11, r), -1], 64: [(r) => bongo(178, 0.13, r), -1],
  65: [(r) => { const x = tom(330, 0.13, r); ringing(x, 890, 0.3, 0.3); return x; }, -1], 66: [(r) => { const x = tom(235, 0.15, r); ringing(x, 640, 0.3, 0.3); return x; }, -1],
  67: [(r) => tones(0.6, [[1010, 1, 0.42], [2460, 0.45, 0.28], [4010, 0.2, 0.16]], 0.2, r), -7], 68: [(r) => tones(0.6, [[742, 1, 0.45], [1830, 0.45, 0.3], [3010, 0.2, 0.18]], 0.2, r), -7],
  69: [(r) => shaker(0.14, 6500, (t) => Math.sin(Math.min(1, t / 0.12) * Math.PI) ** 0.7, r), -9], 70: [(r) => shaker(0.09, 7600, (t) => Math.min(1, t * 90) * Math.exp(-t * 48), r), -9],
  71: [(r) => whistle(0.16, r), -10], 72: [(r) => whistle(0.5, r), -10], 73: [(r) => scrape(0.14, r), -6], 74: [(r) => scrape(0.48, r), -6],
  75: [(r) => tones(0.16, [[2480, 1, 0.09], [4900, 0.12, 0.04]], 0.15, r), -6], 76: [(r) => tones(0.18, [[1050, 1, 0.09], [2570, 0.4, 0.05]], 0.3, r), -5], 77: [(r) => tones(0.2, [[760, 1, 0.1], [1890, 0.4, 0.06]], 0.3, r), -5],
  78: [() => cuica(0.14, false), -8], 79: [() => cuica(0.32, true), -8],
  80: [(r) => tones(0.2, [[4020, 1, 0.1], [6300, 0.7, 0.08], [9400, 0.4, 0.05]], 0.2, r), -11], 81: [(r) => tones(2.4, [[4020, 1, 2], [6300, 0.7, 1.5], [9400, 0.4, 0.9], [2790, 0.2, 1.3]], 0.15, r), -11],
};

function ride(r: Rng, tone: number, bell: number): Buf {
  const x = metal(1.9, 0.5, r, tone * 1.25, 5200, 0.35);
  for (const [f, a, t] of [[3120, 0.09, 1.3], [4180, 0.07, 1.1], [5230, 0.06, 0.8], [2060, 0.05, 0.9]] as const) ringing(x, f * tone, a * bell, t);
  add(x, noiseBand(x.length, r, () => 7000, 0.7, (t) => Math.exp(-t * 260)), 0.35);
  return x;
}

export function makeDrum(note: number): Sample {
  // Notes outside the kit borrow the nearest drum.
  const key = RECIPES[note] ? note : Math.min(81, Math.max(35, note));
  const [make, gain] = RECIPES[key];
  const x = make(new Rng(note, 55));
  for (let i = 0; i < Math.min(12, x.length); i++) x[i] *= i / 12;
  fadeEnd(x, 0.02);
  const s: Sample = { ch: [x], root: note, loop: false, rate: RATE };
  level(s, 0.16 * 10 ** (gain / 20), 0.12);
  return s;
}

/** Room sound: noise that fades and darkens, different in each ear. */
export function makeRoom(size: number, rate: number): Float32Array<ArrayBuffer>[] {
  const decay = 0.7 + size * 3.6;
  const n = Math.floor(rate * Math.min(5, decay * 1.1));
  const pre = Math.floor(rate * (0.006 + size * 0.022));
  return [0, 1].map((side) => {
    const r = new Rng(77 + side);
    const x: Buf = new Float32Array(n);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / rate;
      const dark = 0.7 * Math.exp(-t / (decay * 0.32)) + 0.07;
      lp += dark * (r.range(-1, 1) - lp);
      x[i] = lp * 10 ** ((-3 * t) / decay) * Math.min(1, t * (60 - 45 * size)) * (1 + 1.4 * Math.exp(-t * 26));
    }
    // A few early reflections give the room its walls.
    for (let k = 0; k < 9; k++) {
      const at = pre + Math.floor(rate * r.range(0.004, 0.025 + 0.055 * size));
      if (at < n) x[at] += r.range(-0.7, 0.7) * 0.6;
    }
    let e = 0;
    for (const v of x) e += v * v;
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) x[i] *= g;
    return x;
  });
}
