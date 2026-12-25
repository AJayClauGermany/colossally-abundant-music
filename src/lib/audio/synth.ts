/** Turns patches into sample data. Pure number crunching: runs in a worker, or in tests. */
import { Rng } from '../core/rng';
import { ifft } from './fft';
import { PATCHES, type FmPatch, type FxPatch, type ModalPatch, type PadPatch, type Patch, type StringPatch } from './patches';

export interface Sample {
  /** one or two channels */ ch: Float32Array<ArrayBuffer>[];
  /** the pitch it plays at normal speed, as a fractional MIDI note */ root: number;
  /** whole sample repeats */ loop: boolean;
  rate: number;
}
export const RATE = 44100;
const freq = (m: number) => 440 * 2 ** ((m - 69) / 12);
const midi = (f: number) => 69 + 12 * Math.log2(f / 440);
/** How much a sound may be re-pitched: samples are made this many semitones apart. */
export const SPACING = 5;
export const rootFor = (p: number) => Math.min(108, Math.max(24, Math.round((p - 24) / SPACING) * SPACING + 24));

export function makeSample(program: number, root: number): Sample {
  const patch: Patch = PATCHES[program] ?? PATCHES[0];
  const seed = program * 131 + root;
  let s: Sample;
  switch (patch.kind) {
    case 'pad':
      s = makePad(patch, root, seed);
      break;
    case 'string':
      s = makeString(patch, root, seed);
      break;
    case 'modal':
      s = makeModal(patch, root, seed);
      break;
    case 'fm':
      s = makeFm(patch, root);
      break;
    default:
      s = makeFx(patch, seed);
  }
  level(s, 0.13 * 10 ** ((patch.gain ?? 0) / 20), patch.kind === 'pad' || patch.kind === 'fx' ? 0 : 0.35);
  return s;
}

const bodyGain = (body: [number, number, number][] | undefined, f: number): number => {
  if (!body) return 1;
  let g = 0.35;
  for (const [c, a, w] of body) g += a * Math.exp(-((Math.log2(f / c) / w) ** 2));
  return g;
};

function makePad(p: PadPatch, root: number, seed: number): Sample {
  const N = p.stereo ? 131072 : 65536;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const r = new Rng(seed);
  const f0 = freq(root);
  const bin = RATE / N;
  const nyq = Math.min(16000, RATE / 2 - 500);
  /** Adds energy at a bin with random phase. The real part becomes the left ear, the imaginary part the right. */
  const put = (k: number, a: number) => {
    if (k < 1 || k >= N / 2) return;
    const add = (amp: number, ph: number, rot: boolean) => {
      const c = amp * Math.cos(ph);
      const s = amp * Math.sin(ph);
      if (!rot) {
        re[k] += c;
        im[k] += s;
        re[N - k] += c;
        im[N - k] -= s;
      } else {
        // i·X(k): puts this copy in the imaginary output.
        re[k] -= s;
        im[k] += c;
        re[N - k] += s;
        im[N - k] += c;
      }
    };
    add(a, r.next() * 2 * Math.PI, false);
    if (p.stereo) add(a, r.next() * 2 * Math.PI, true);
  };
  for (const [ratio, lev] of [[1, 1] as [number, number], ...(p.layers ?? [])]) {
    for (let n = 1; n * f0 * ratio < nyq && n < 200; n++) {
      const f = n * f0 * ratio;
      const a = lev * p.harm(n, f) * bodyGain(p.body, f);
      if (a < 1e-4) continue;
      const width = Math.max(0.35 * bin, f * (2 ** (p.bw / 1200) - 1));
      const reach = Math.ceil((width * 2.2) / bin);
      const centre = f / bin;
      let norm = 0;
      for (let k = Math.round(centre) - reach; k <= Math.round(centre) + reach; k++) norm += Math.exp(-((((k - centre) * bin) / width) ** 2)) ** 2;
      norm = Math.sqrt(norm) || 1;
      for (let k = Math.round(centre) - reach; k <= Math.round(centre) + reach; k++) put(k, (a * Math.exp(-((((k - centre) * bin) / width) ** 2))) / norm);
    }
  }
  if (p.noise) {
    // Breath sits around the note and above it.
    const lo = Math.max(1, Math.floor((f0 * 0.8) / bin));
    const hi = Math.floor(Math.min(nyq, Math.max(4000, f0 * 8)) / bin);
    const k = (p.noise * 6) / Math.sqrt(hi - lo);
    for (let i = lo; i < hi; i++) put(i, (k * Math.sqrt(f0 / (i * bin + f0)) * (0.5 + r.next())) / 1.2);
  }
  ifft(re, im);
  // Both the loop and the tuning are exact, because every partial sits on a whole number of cycles per loop.
  return { ch: p.stereo ? [Float32Array.from(re), Float32Array.from(im)] : [Float32Array.from(re)], root, loop: true, rate: RATE };
}

function makeString(p: StringPatch, root: number, seed: number): Sample {
  const r = new Rng(seed);
  const f0 = freq(root);
  const period = Math.max(8, Math.round(RATE / f0 - 0.5));
  // Tuning error from the whole-number delay is recorded in the root note and undone by playback speed.
  const actual = RATE / (period + 0.5);
  const ring = p.ring * Math.min(2.4, Math.max(0.25, 2 ** ((60 - root) / 20)));
  const n = Math.floor(RATE * Math.min(8, Math.max(0.6, ring * 1.05)));
  const out = new Float32Array(n);
  const voices = p.twin ? [0, p.twin] : [0];
  let tuned = actual;
  for (const cents of voices) {
    const excite = new Float32Array(period);
    let lp = 0;
    const soft = 0.12 + 0.88 * p.bright;
    for (let i = 0; i < period; i++) {
      lp += soft * (r.range(-1, 1) - lp);
      excite[i] = lp;
    }
    const mean = excite.reduce((a, b) => a + b, 0) / period;
    const pick = Math.max(1, Math.round(period * p.pick));
    const line = new Float32Array(period);
    for (let i = 0; i < period; i++) line[i] = excite[i] - mean - (excite[(i + period - pick) % period] - mean) * 0.9;
    // Loss per trip round the string for the wanted ring time; the averaging filter adds the rest.
    const g = 10 ** (-3 / (ring * actual));
    const blend = 0.5 - 0.42 * p.bright ** 0.5 * Math.min(1, 260 / f0 + 0.35);
    let prev = 0;
    let idx = 0;
    const rate = 2 ** (cents / 1200);
    if (rate === 1) {
      for (let i = 0; i < n; i++) {
        const x = line[idx];
        out[i] += x;
        // Lossy average keeps the half-sample delay exact on average.
        let y = g * ((1 - blend) * x + blend * prev);
        if (p.buzz && x > 0) y *= 1 - p.buzz * 0.02 * Math.min(1, Math.abs(x) * 3);
        line[idx] = y;
        prev = x;
        if (++idx === period) idx = 0;
      }
    } else {
      const tmp = new Float32Array(Math.ceil(n * rate) + 2);
      for (let i = 0; i < tmp.length; i++) {
        const x = line[idx];
        tmp[i] = x;
        line[idx] = g * ((1 - blend) * x + blend * prev);
        prev = x;
        if (++idx === period) idx = 0;
      }
      for (let i = 0; i < n; i++) {
        const q = i * rate;
        const a = Math.floor(q);
        out[i] += (tmp[a] + (tmp[a + 1] - tmp[a]) * (q - a)) * 0.7;
      }
    }
    // The averaging filter delays by `blend` samples, so correct the pitch for it.
    if (cents === 0) tuned = RATE / (period + blend);
  }
  if (p.buzz) for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * (1 + 3 * p.buzz)) + 0.15 * p.buzz * Math.sin(out[i] * 9);
  if (p.drive) {
    let peak = 1e-6;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    let dc = 0;
    for (let i = 0; i < n; i++) {
      const y = Math.tanh((out[i] / peak) * p.drive + 0.15) - Math.tanh(0.15);
      dc += 0.002 * (y - dc);
      out[i] = y - dc;
    }
  }
  if (p.body) resonate(out, p.body);
  fadeEnd(out);
  return { ch: [out], root: midi(tuned), loop: false, rate: RATE };
}
/** Adds a parallel bank of band-pass resonances: the box around the strings. */
function resonate(x: Float32Array, body: [number, number, number][]) {
  const dry = x.slice();
  for (const [f, g, w] of body) {
    const bw = Math.max(30, f * (2 ** (w / 2) - 2 ** (-w / 2)));
    const R = Math.exp((-Math.PI * bw) / RATE);
    const c = 2 * R * Math.cos((2 * Math.PI * f) / RATE);
    const k = (1 - R * R) * 0.5 * g;
    let y1 = 0;
    let y2 = 0;
    let x2 = 0;
    let x1 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = k * (dry[i] - x2) + c * y1 - R * R * y2;
      x2 = x1;
      x1 = dry[i];
      y2 = y1;
      y1 = y;
      x[i] += y;
    }
  }
}

function fadeEnd(x: Float32Array, sec = 0.08) {
  const m = Math.min(x.length, Math.floor(sec * RATE));
  for (let i = 0; i < m; i++) x[x.length - 1 - i] *= i / m;
}

/** Adds a decaying sine. `t60` is the time to fall by 60 dB. */
function ringing(out: Float32Array, f: number, amp: number, t60: number, phase = 0, from = 0) {
  if (f > 17000 || f < 15) return;
  const w = (2 * Math.PI * f) / RATE;
  const R = 10 ** (-3 / (t60 * RATE));
  const n = Math.min(out.length, from + Math.ceil(t60 * 1.15 * RATE));
  const c = 2 * R * Math.cos(w);
  const d = R * R;
  let y1 = amp * Math.sin(phase - w) / R;
  let y2 = (amp * Math.sin(phase - 2 * w)) / d;
  for (let i = from; i < n; i++) {
    const y = c * y1 - d * y2;
    out[i] += y;
    y2 = y1;
    y1 = y;
  }
}

function thump(out: Float32Array, r: Rng, amount: number, bright: number, time: number) {
  const n = Math.min(out.length, Math.floor(time * 6 * RATE));
  const a = 1 - Math.exp((-2 * Math.PI * bright) / RATE);
  let lp = 0;
  let lp2 = 0;
  for (let i = 0; i < n; i++) {
    lp += a * (r.range(-1, 1) - lp);
    lp2 += a * (lp - lp2);
    out[i] += lp2 * amount * Math.exp(-i / (time * RATE)) * 3 * Math.min(1, i / 20);
  }
}

function makeModal(p: ModalPatch, root: number, seed: number): Sample {
  const r = new Rng(seed);
  const f0 = freq(root);
  let out: Float32Array<ArrayBuffer>;
  if (p.piano) {
    const { hard, detune, ring } = p.piano;
    const base = ring * 2 ** ((60 - root) / 17);
    out = new Float32Array(Math.floor(RATE * Math.min(7.5, Math.max(0.7, base * 0.8))));
    const B = 0.00016 * 2 ** ((root - 48) / 11);
    const strings = root < 36 ? 1 : 2;
    // Hammers are softer in the bass and harder in the treble, and never excite harmonics at their own striking point.
    const knee = 900 + 2600 * hard + 14 * root;
    for (let n = 1; n < 70; n++) {
      const f = n * f0 * Math.sqrt(1 + B * n * n);
      if (f > 12500) break;
      const amp = ((Math.abs(Math.sin((Math.PI * n) / 7.6)) + 0.06) / n ** 0.55 / (1 + (f / knee) ** 2.2)) * r.range(0.75, 1.2) * (root < 40 && n === 1 ? 0.6 : 1);
      if (amp < 4e-4) continue;
      const t = Math.min(16, base / (1 + 0.16 * (n - 1)) / (1 + f / 5200));
      for (let s = 0; s < strings; s++) {
        const cents = (s === 0 ? -0.5 : 0.5) * detune * r.range(0.7, 1.4);
        ringing(out, f * 2 ** (cents / 1200), (amp / strings) * (s ? 0.85 : 1), t * (s ? 1.35 : 0.6), r.next() * 0.6);
      }
    }
    thump(out, r, 0.10 + 0.08 * hard, 700 + root * 14, 0.012);
  } else {
    const scale = Math.min(2.2, Math.max(0.3, 2 ** ((60 - root) / 26)));
    const longest = Math.max(...p.modes!.map((m) => m[2])) * scale;
    out = new Float32Array(Math.floor(RATE * Math.min(8, longest * 1.05 + 0.05)));
    for (const [ratio, a, t] of p.modes!) {
      ringing(out, f0 * ratio, a, t * scale, r.next() * 0.4);
      // A second, very slightly different copy gives a gentle shimmer.
      if (t > 1) ringing(out, f0 * ratio * 1.0007, a * 0.35, t * scale * 0.9, r.next());
    }
  }
  if (p.hit) thump(out, r, p.hit[0], p.hit[1], 0.006);
  if (p.trem) for (let i = 0; i < out.length; i++) out[i] *= 1 - p.trem[0] * (0.5 + 0.5 * Math.sin((2 * Math.PI * p.trem[1] * i) / RATE));
  for (let i = 0; i < 24; i++) out[i] *= i / 24;
  fadeEnd(out);
  return { ch: [out], root, loop: false, rate: RATE };
}

function makeFm(p: FmPatch, root: number): Sample {
  const f0 = freq(root);
  const k = Math.min(2, Math.max(0.35, 2 ** ((60 - root) / 24)));
  const longest = Math.max(...p.ops.map((o) => o[5])) * k;
  const out = new Float32Array(Math.floor(RATE * Math.min(8, longest * 1.6)));
  for (const [c, m, index, idecay, lev, decay] of p.ops) {
    const wc = (2 * Math.PI * f0 * c) / RATE;
    const wm = (2 * Math.PI * f0 * m) / RATE;
    if (f0 * (c + m) > RATE / 2.2) continue;
    const top = Math.min(1, 1800 / (f0 * m));
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      out[i] += lev * Math.exp(-t / (decay * k * 0.35)) * Math.sin(wc * i + index * (0.35 + 0.65 * top) * Math.exp(-t / idecay) * Math.sin(wm * i));
    }
  }
  fadeEnd(out);
  return { ch: [out], root, loop: false, rate: RATE };
}

function noiseBand(n: number, r: Rng, f: (t: number) => number, q: number, env: (t: number) => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  let lo = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const c = 2 * Math.sin((Math.PI * Math.min(f(t), 9000)) / RATE);
    const hi = r.range(-1, 1) - lo - q * band;
    band += c * hi;
    lo += c * band;
    out[i] = band * env(t);
  }
  return out;
}

function makeFx(p: FxPatch, seed: number): Sample {
  const r = new Rng(seed);
  const sec = (s: number) => Math.floor(s * RATE);
  const one = (x: Float32Array<ArrayBuffer>): Sample => {
    fadeEnd(x, 0.03);
    return { ch: [x], root: 60, loop: false, rate: RATE };
  };
  switch (p.id) {
    case 'fret':
      return one(noiseBand(sec(0.35), r, (t) => 2400 + 1800 * Math.sin(t * 14), 0.25, (t) => Math.min(1, t * 40) * Math.exp(-t * 9)));
    case 'breath':
      return one(noiseBand(sec(1.4), r, () => 1900, 0.8, (t) => Math.min(1, t * 6) * Math.exp(-t * 2.2)));
    case 'sea':
      return one(noiseBand(sec(8), r, (t) => 500 + 700 * Math.sin((t / 8) * Math.PI) ** 2, 1.3, (t) => 0.12 + Math.sin((t / 8) * Math.PI) ** 3));
    case 'cymbal':
      return one(noiseBand(sec(1.8), r, () => 6500, 0.9, (t) => (t < 1.7 ? Math.exp((t - 1.7) * 3) : Math.exp(-(t - 1.7) * 60))));
    case 'heli': {
      const x = noiseBand(sec(4), r, () => 260, 0.8, (t) => (1 - ((t * 11) % 1)) ** 3 + 0.05);
      return one(x);
    }
    case 'clap': {
      const x = new Float32Array(sec(4));
      for (let k = 0; k < 420; k++) {
        const at = Math.floor(r.next() * (x.length - 2000));
        const g = r.range(0.2, 1) * Math.sin((at / x.length) * Math.PI);
        let lp = 0;
        for (let i = 0; i < 1400; i++) {
          lp += 0.35 * (r.range(-1, 1) - lp);
          x[at + i] += lp * g * Math.exp(-i / 180);
        }
      }
      return one(x);
    }
    case 'gun': {
      const x = noiseBand(sec(1.5), r, (t) => 300 + 5000 * Math.exp(-t * 14), 0.9, (t) => Math.exp(-t * 6));
      return one(x);
    }
    case 'bird': {
      const x = new Float32Array(sec(1.2));
      let ph = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / RATE;
        const c = (t * 7) % 1;
        ph += (2 * Math.PI * (2600 + 1700 * Math.sin(c * 9) + 500 * Math.sin(t * 5))) / RATE;
        x[i] = Math.sin(ph) * Math.max(0, Math.sin(c * Math.PI)) ** 2 * (t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) * 5));
      }
      return one(x);
    }
    default: {
      const x = new Float32Array(sec(2));
      for (let i = 0; i < x.length; i++) {
        const t = i / RATE;
        x[i] = (Math.sin(2 * Math.PI * 950 * t) + Math.sin(2 * Math.PI * 1180 * t)) * ((t * 20) % 1 < 0.5 ? 1 : 0.3) * (t % 1 < 0.6 ? 1 : 0);
      }
      return one(x);
    }
  }
}

/** Loudness the ear perceives: high-passed and with the treble lifted, as broadcast meters do. */
export function loudness(x: Float32Array, from = 0, to = x.length): number {
  let lp = 0;
  let pre = 0;
  let sum = 0;
  for (let i = from; i < to; i++) {
    lp += 0.0085 * (x[i] - lp);
    const h = x[i] - lp;
    const y = h + 0.55 * (h - pre);
    pre = h;
    sum += y * y;
  }
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** Scales a sample to a common loudness, measured over its loud part. */
function level(s: Sample, target: number, seconds: number) {
  const n = seconds ? Math.min(s.ch[0].length, Math.floor(seconds * RATE)) : s.ch[0].length;
  let l = 0;
  let peak = 0;
  for (const c of s.ch) {
    l = Math.max(l, loudness(c, 0, n));
    for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
  }
  // Struck sounds may be a bit louder at the start, but never so spiky that they clip.
  const g = Math.min((seconds ? 1.25 : 1) * (target / (l || 1)), 0.95 / (peak || 1));
  for (const c of s.ch) for (let i = 0; i < c.length; i++) c[i] *= g;
}
export { bodyGain, fadeEnd, level, noiseBand, ringing, thump };
