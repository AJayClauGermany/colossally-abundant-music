/**
 * How each General MIDI sound is made. Nothing here is a recording: these are recipes for four small synthesisers.
 *   pad     a spectrum turned into an endless loop (strings, winds, organs, pads)
 *   string  a plucked string simulated with a delay line (guitars, harps, basses)
 *   modal   a set of ringing partials (pianos, bells, mallets)
 *   fm      two sine waves bending each other (electric pianos, synth plucks)
 */
export interface Env {
  /** seconds */ a: number;
  d: number;
  /** 0..1 */ s: number;
  r: number;
}
interface Base {
  env: Env;
  /** Low-pass at this many times the note's frequency, at full loudness. 0 leaves it open. */ cut?: number;
  /** How far the filter opens during the attack: 0 none, 1 from fully closed */ sweep?: number;
  /** Seconds the filter takes to open */ sweepTime?: number;
  /** [cents, Hz, delay in seconds] */ vib?: [number, number, number];
  /** dB relative to other instruments */ gain?: number;
}
export interface PadPatch extends Base {
  kind: 'pad';
  /** loudness of harmonic n at frequency f */ harm: (n: number, f: number) => number;
  /** spread of each harmonic, in cents: 2 is a soloist, 30 an ensemble */ bw: number;
  /** resonances: [frequency, gain, width in octaves] */ body?: [number, number, number][];
  /** breath or bow noise 0..1 */ noise?: number;
  stereo?: boolean;
  /** frequency ratios to layer: [ratio, level] */ layers?: [number, number][];
}
export interface StringPatch extends Base {
  kind: 'string';
  /** 0 dull .. 1 bright */ bright: number;
  /** seconds to fade by 60 dB at middle C */ ring: number;
  /** where it is plucked, 0..0.5 */ pick: number;
  body?: [number, number, number][];
  drive?: number;
  /** a second string this many cents away */ twin?: number;
  buzz?: number;
}
export interface ModalPatch extends Base {
  kind: 'modal';
  /** [ratio, level, seconds to fade by 60 dB at middle C] */ modes?: [number, number, number][];
  piano?: { hard: number; detune: number; ring: number };
  /** strike noise 0..1 and its brightness in Hz */ hit?: [number, number];
  /** tremolo [depth, Hz] */ trem?: [number, number];
}
export interface FmPatch extends Base {
  kind: 'fm';
  /** [carrier ratio, modulator ratio, index, index decay s, level, level decay s] */ ops: [number, number, number, number, number, number][];
}
export interface FxPatch extends Base {
  kind: 'fx';
  id: 'fret' | 'breath' | 'sea' | 'bird' | 'phone' | 'heli' | 'clap' | 'gun' | 'cymbal';
}
export type Patch = PadPatch | StringPatch | ModalPatch | FmPatch | FxPatch;

const saw = (roll = 1) => (n: number) => n ** -roll;
const square = (roll = 1) => (n: number) => (n % 2 ? n ** -roll : 0.02 * n ** -roll);
const list = (xs: number[], tail = 0) => (n: number) => xs[n - 1] ?? tail * n ** -1.5;
const drawbars = (xs: Record<number, number>) => (n: number) => xs[n] ?? 0;
const env = (a: number, d: number, s: number, r: number): Env => ({ a, d, s, r });

const VIOLIN: [number, number, number][] = [[290, 1.6, 0.4], [480, 1.7, 0.4], [1100, 1.1, 0.6], [2600, 1.9, 0.8]];
const CELLO: [number, number, number][] = [[110, 1.4, 0.5], [220, 1.8, 0.5], [600, 1.3, 0.7], [1800, 1.2, 0.9]];
const GUITAR: [number, number, number][] = [[105, 1.8, 0.4], [210, 1.6, 0.4], [420, 0.8, 0.6], [2500, 0.6, 1.2]];
const AAH: [number, number, number][] = [[700, 5, 0.35], [1150, 4, 0.3], [2700, 1.6, 0.3], [3500, 0.8, 0.3]];
const OOH: [number, number, number][] = [[330, 5, 0.45], [800, 2.6, 0.35], [2300, 0.5, 0.3]];

const pad = (harm: PadPatch['harm'], bw: number, e: Env, x: Partial<PadPatch> = {}): PadPatch => ({ kind: 'pad', harm, bw, env: e, ...x });
const str = (bright: number, ring: number, pick: number, x: Partial<StringPatch> = {}): StringPatch => ({ kind: 'string', bright, ring, pick, env: env(0.001, 0, 1, 0.12), ...x });
const modal = (modes: ModalPatch['modes'], x: Partial<ModalPatch> = {}): ModalPatch => ({ kind: 'modal', modes, env: env(0.001, 0, 1, 0.4), ...x });
const piano = (hard: number, detune: number, ring: number, x: Partial<ModalPatch> = {}): ModalPatch => ({ kind: 'modal', piano: { hard, detune, ring }, env: env(0.001, 0, 1, 0.22), cut: 14, ...x });
const fm = (ops: FmPatch['ops'], x: Partial<FmPatch> = {}): FmPatch => ({ kind: 'fm', ops, env: env(0.001, 0, 1, 0.25), ...x });
const fx = (id: FxPatch['id'], x: Partial<FxPatch> = {}): FxPatch => ({ kind: 'fx', id, env: env(0.005, 0, 1, 0.3), ...x });

const strings = (roll: number, bw: number, a: number, r: number, x: Partial<PadPatch> = {}) => pad(saw(roll), bw, env(a, 0.3, 0.85, r), { body: VIOLIN, stereo: true, cut: 9, sweep: 0.4, sweepTime: a, noise: 0.02, ...x });
const brass = (bw: number, x: Partial<PadPatch> = {}) => pad((n, f) => n ** -0.8 / (1 + (f / 2200) ** 2), bw, env(0.045, 0.2, 0.82, 0.14), { cut: 7, sweep: 0.75, sweepTime: 0.09, body: [[1200, 1.5, 0.8]], ...x });
const reed = (harm: PadPatch['harm'], x: Partial<PadPatch> = {}) => pad(harm, 3, env(0.035, 0.1, 0.88, 0.09), { vib: [14, 5, 0.25], cut: 9, sweep: 0.4, sweepTime: 0.05, noise: 0.012, ...x });
const pipe = (harm: PadPatch['harm'], noise: number, x: Partial<PadPatch> = {}) => pad(harm, 3, env(0.05, 0.1, 0.92, 0.12), { vib: [12, 5, 0.3], noise, ...x });
const lead = (harm: PadPatch['harm'], bw: number, x: Partial<PadPatch> = {}) => pad(harm, bw, env(0.006, 0.25, 0.75, 0.12), { cut: 11, sweep: 0.3, sweepTime: 0.03, vib: [10, 5.4, 0.35], ...x });
const padx = (harm: PadPatch['harm'], bw: number, x: Partial<PadPatch> = {}) => pad(harm, bw, env(0.35, 0.6, 0.85, 0.9), { stereo: true, cut: 7, sweep: 0.6, sweepTime: 0.9, gain: -1.5, ...x });

export const PATCHES: Patch[] = [
  // Pianos
  piano(0.55, 0.35, 11), piano(0.8, 0.4, 10), piano(0.7, 0.7, 9, { cut: 16 }), piano(0.7, 4.5, 8),
  fm([[1, 1, 0.9, 1.1, 1, 3.4], [1, 14, 0.55, 0.12, 0.35, 1.2]], { cut: 14 }),
  fm([[1, 1, 1.5, 0.8, 1, 2.6], [1.003, 14, 1, 0.18, 0.45, 1], [3, 1, 0.3, 0.4, 0.18, 0.7]], { cut: 20 }),
  str(0.97, 4, 0.12, { twin: 3, env: env(0.001, 0, 1, 0.08), gain: -2 }),
  str(0.9, 3, 0.1, { drive: 1.6, env: env(0.001, 0, 1, 0.05), cut: 12 }),
  // Mallets and bells
  modal([[1, 1, 3], [2, 0.12, 2], [4, 0.35, 0.9], [6.8, 0.08, 0.4]], { hit: [0.12, 3000] }),
  modal([[1, 1, 2.6], [2.76, 0.45, 1.3], [5.4, 0.3, 0.6], [8.9, 0.14, 0.3]], { hit: [0.1, 6000], env: env(0.001, 0, 1, 0.8) }),
  modal([[1, 1, 2.4], [2, 0.25, 1.4], [3.01, 0.32, 1.1], [5.2, 0.14, 0.6], [7.1, 0.06, 0.4]], { hit: [0.06, 5000], env: env(0.001, 0, 1, 1) }),
  modal([[1, 1, 5], [3.98, 0.22, 1.6], [9.9, 0.06, 0.4]], { trem: [0.28, 5.2], hit: [0.05, 1500], env: env(0.001, 0, 1, 0.9) }),
  modal([[1, 1, 0.9], [3.93, 0.3, 0.28], [9.6, 0.1, 0.09]], { hit: [0.22, 1000] }),
  modal([[1, 1, 0.45], [3, 0.5, 0.25], [6.1, 0.22, 0.12], [10.2, 0.1, 0.07]], { hit: [0.3, 2600] }),
  modal([[0.5, 0.25, 5], [1, 0.8, 5], [1.5, 0.5, 4], [2.01, 1, 3.4], [2.67, 0.4, 2.3], [3.01, 0.35, 2], [4.17, 0.28, 1.4], [5.43, 0.2, 1]], { hit: [0.08, 3500], env: env(0.001, 0, 1, 1.5) }),
  str(0.92, 3.4, 0.14, { twin: 6, env: env(0.001, 0, 1, 0.5) }),
  // Organs
  pad(drawbars({ 1: 0.9, 2: 1, 3: 0.7, 4: 0.5, 6: 0.25, 8: 0.3 }), 1.5, env(0.008, 0, 1, 0.05), { vib: [7, 6.4, 0], layers: [[0.5, 0.8]] }),
  pad(drawbars({ 1: 1, 2: 0.8, 3: 0.9, 4: 0.2 }), 1.5, env(0.003, 0.22, 0.7, 0.05), { vib: [5, 6.4, 0], layers: [[0.5, 0.7]], cut: 12, sweep: -0.6, sweepTime: 0.12 }),
  pad(drawbars({ 1: 1, 2: 0.9, 3: 0.8, 4: 0.6, 5: 0.35, 6: 0.5, 8: 0.5 }), 3, env(0.006, 0, 1, 0.05), { vib: [16, 6.6, 0], layers: [[0.5, 0.9]], stereo: true }),
  pad((n) => (n < 17 ? [1, 0.9, 0.35, 0.8, 0.1, 0.4, 0.1, 0.55][(n - 1) % 8] * n ** -0.35 : 0), 5, env(0.06, 0, 1, 0.35), { stereo: true, layers: [[0.5, 0.8], [2, 0.3]], noise: 0.012, gain: -1 }),
  pad(saw(0.95), 3, env(0.05, 0, 1, 0.1), { cut: 8, body: [[900, 1.8, 0.7]] }),
  pad(saw(0.75), 8, env(0.045, 0, 1, 0.08), { cut: 9, body: [[1400, 1.9, 0.8]], stereo: true, vib: [5, 5, 0.1] }),
  pad(list([1, 0.9, 0.7, 0.75, 0.4, 0.3, 0.2, 0.15], 0.6), 3, env(0.04, 0.1, 0.9, 0.08), { vib: [16, 5.2, 0.15], noise: 0.02, body: [[1800, 1.6, 0.6]] }),
  pad((n) => (n % 2 ? 1 : 0.55) * n ** -0.8, 10, env(0.05, 0, 1, 0.1), { cut: 8, body: [[700, 1.6, 0.7]], stereo: true }),
  // Guitars
  str(0.45, 3.6, 0.22, { body: GUITAR }), str(0.78, 4.6, 0.16, { body: GUITAR }), str(0.42, 4.2, 0.28, { cut: 8 }), str(0.68, 5.4, 0.2, { cut: 16 }),
  str(0.6, 0.35, 0.12, { cut: 8 }), str(0.75, 6, 0.2, { drive: 5, cut: 9, env: env(0.002, 0, 1, 0.12), gain: -1 }), str(0.85, 9, 0.2, { drive: 18, cut: 9, env: env(0.002, 0, 1, 0.12), gain: -2 }),
  modal([[1, 0.25, 2], [2, 1, 3.5], [4, 0.3, 1.6], [6, 0.12, 0.8]], { hit: [0.06, 4000], env: env(0.001, 0, 1, 0.5) }),
  // Basses
  str(0.35, 2.4, 0.3, { body: CELLO, env: env(0.002, 0, 1, 0.1) }), str(0.5, 4, 0.24, { cut: 14 }), str(0.72, 4, 0.12, { cut: 20 }), str(0.4, 4.5, 0.3, { cut: 10, vib: [8, 5, 0.3] }),
  str(0.93, 3.4, 0.08, { drive: 1.8, cut: 24 }), str(0.88, 3.4, 0.1, { drive: 2.4, cut: 20 }),
  pad(saw(1), 2, env(0.003, 0.35, 0.55, 0.08), { cut: 10, sweep: -0.72, sweepTime: 0.22 }), pad(square(1), 3, env(0.003, 0.5, 0.5, 0.08), { cut: 8, sweep: -0.6, sweepTime: 0.35, layers: [[0.5, 0.35]] }),
  // Solo strings
  pad(saw(0.95), 4, env(0.07, 0.1, 0.92, 0.14), { body: VIOLIN, vib: [18, 5.6, 0.22], cut: 10, noise: 0.03, sweep: 0.4, sweepTime: 0.08 }),
  pad(saw(1.0), 4, env(0.08, 0.1, 0.92, 0.15), { body: [[220, 1.6, 0.4], [380, 1.6, 0.4], [900, 1.3, 0.6], [2000, 1.5, 0.8]], vib: [16, 5.3, 0.25], cut: 9, noise: 0.03, sweep: 0.4, sweepTime: 0.09 }),
  pad(saw(1.0), 4, env(0.08, 0.1, 0.92, 0.18), { body: CELLO, vib: [15, 5.1, 0.25], cut: 10, noise: 0.03, sweep: 0.4, sweepTime: 0.09 }),
  pad(saw(1.1), 5, env(0.09, 0.1, 0.92, 0.2), { body: CELLO, vib: [10, 4.8, 0.3], cut: 9, noise: 0.04, sweep: 0.4, sweepTime: 0.1 }),
  strings(0.95, 26, 0.05, 0.2, { noise: 0.07 }),
  str(0.4, 0.5, 0.3, { body: VIOLIN, twin: 7 }), str(0.62, 4.6, 0.32, { env: env(0.001, 0, 1, 0.9) }),
  modal([[1, 1, 1.9], [1.5, 0.6, 1.5], [1.99, 0.45, 1.2], [2.44, 0.3, 0.9], [2.9, 0.18, 0.7]], { hit: [0.2, 500], env: env(0.001, 0, 1, 0.5) }),
  // Ensembles
  strings(1.0, 24, 0.13, 0.3), strings(1.1, 28, 0.35, 0.6), pad(saw(1.05), 22, env(0.1, 0.3, 0.9, 0.4), { stereo: true, cut: 7, sweep: 0.4, sweepTime: 0.2 }), pad(saw(1.2), 26, env(0.28, 0.4, 0.9, 0.7), { stereo: true, cut: 5, sweep: 0.5, sweepTime: 0.5 }),
  pad(saw(0.8), 18, env(0.14, 0.2, 0.95, 0.3), { body: AAH, stereo: true, vib: [7, 5, 0.3], noise: 0.02 }), pad(saw(1), 16, env(0.12, 0.2, 0.95, 0.3), { body: OOH, stereo: true, vib: [7, 5, 0.3], noise: 0.02 }),
  pad(saw(0.9), 12, env(0.06, 0.2, 0.9, 0.3), { body: AAH, stereo: true, cut: 9 }), pad(saw(0.65), 20, env(0.003, 0.35, 0.12, 0.2), { stereo: true, layers: [[0.5, 0.8], [2, 0.6], [1.5, 0.2]], noise: 0.1 }),
  // Brass
  brass(3, { vib: [8, 5.2, 0.35] }), brass(4, { cut: 6, env: env(0.06, 0.2, 0.85, 0.16) }), brass(4, { cut: 5.5, env: env(0.07, 0.2, 0.85, 0.16) }),
  brass(3, { body: [[1500, 3.4, 0.5], [2800, 2, 0.5]], cut: 12, gain: -1 }), brass(5, { cut: 4.2, env: env(0.075, 0.2, 0.88, 0.22), sweep: 0.6 }), brass(14, { stereo: true, cut: 8 }),
  pad(saw(0.95), 14, env(0.03, 0.3, 0.75, 0.2), { stereo: true, cut: 8, sweep: 0.7, sweepTime: 0.09 }), pad(saw(1.1), 16, env(0.06, 0.4, 0.75, 0.35), { stereo: true, cut: 5.5, sweep: 0.65, sweepTime: 0.18 }),
  // Reeds
  reed((n, f) => n ** -0.7 / (1 + (f / 2600) ** 2), { body: [[1300, 1.7, 0.6]] }), reed((n, f) => n ** -0.6 / (1 + (f / 2100) ** 2), { body: [[900, 1.8, 0.6]] }), reed((n, f) => n ** -0.55 / (1 + (f / 1700) ** 2), { body: [[650, 1.8, 0.6]], noise: 0.025 }), reed((n, f) => n ** -0.5 / (1 + (f / 1300) ** 2), { body: [[420, 1.7, 0.6]], noise: 0.025 }),
  reed(list([0.5, 1, 0.9, 0.55, 0.45, 0.25, 0.18, 0.12], 0.8), { body: [[1150, 2, 0.4], [2900, 1.6, 0.4]] }), reed(list([0.7, 1, 0.7, 0.5, 0.3, 0.2], 0.6), { body: [[930, 1.9, 0.4]] }),
  reed(list([0.5, 0.8, 1, 0.8, 0.45, 0.3, 0.2, 0.14], 0.6), { body: [[480, 2, 0.5], [1100, 1.4, 0.5]] }), reed((n) => (n % 2 ? 1 : 0.12 + 0.03 * Math.min(n, 12)) * n ** -1.1, { vib: [5, 5, 0.4], noise: 0.01 }),
  // Pipes
  pipe(list([1, 0.35, 0.12, 0.04]), 0.05), pipe(list([1, 0.45, 0.22, 0.08, 0.04, 0.02]), 0.06), pipe(list([1, 0.12, 0.2, 0.04, 0.03]), 0.04, { vib: [6, 5, 0.4], env: env(0.03, 0.05, 0.95, 0.09) }),
  pipe(list([1, 0.08, 0.16, 0.03]), 0.16, { env: env(0.045, 0.15, 0.8, 0.2) }), pipe(list([1, 0.05, 0.05]), 0.28, { env: env(0.06, 0.2, 0.75, 0.25) }), pipe(list([1, 0.6, 0.35, 0.15, 0.08]), 0.18, { vib: [26, 4.6, 0.3], env: env(0.08, 0.2, 0.85, 0.2) }),
  pipe(list([1, 0.02]), 0.02, { vib: [16, 5.6, 0.15] }), pipe(list([1, 0.06, 0.09, 0.02]), 0.04, { vib: [8, 5, 0.3] }),
  // Leads
  lead(square(1), 3), lead(saw(0.95), 6), lead(list([1, 0.3, 0.25, 0.1, 0.08], 0.05), 4, { noise: 0.04 }), lead(saw(1.1), 5, { noise: 0.08, sweep: -0.3 }), lead(saw(0.7), 9, { body: [[1600, 2, 0.8]] }),
  lead(saw(0.9), 8, { body: AAH }), lead(saw(1), 7, { layers: [[1.5, 0.7]] }), lead(saw(0.9), 8, { layers: [[0.5, 0.9]] }),
  // Pads
  padx((n) => n ** -1.4 * (n % 2 ? 1 : 0.7), 14, { env: env(0.05, 1.2, 0.6, 1.2), layers: [[2, 0.25], [4, 0.12]] }), padx(saw(1.35), 24, { cut: 5 }), padx(saw(1), 20, { env: env(0.12, 0.5, 0.8, 0.6), cut: 8 }), padx(saw(0.9), 16, { body: AAH }),
  padx((n) => (n % 3 === 1 ? 1 : 0.3) * n ** -1, 18, { body: [[1000, 2, 0.8]] }), padx((n) => (n % 2 ? 0.6 : 1) * n ** -0.9, 12, { layers: [[2.76, 0.3], [5.4, 0.12]] }), padx(saw(1.1), 20, { body: OOH, layers: [[2, 0.5]] }), padx(saw(0.95), 26, { sweep: 0.85, sweepTime: 2.2, cut: 10 }),
  // Synth effects
  pad(list([1, 0.3, 0.5, 0.1, 0.3, 0.05, 0.2]), 9, env(0.004, 1.4, 0.25, 1.1), { stereo: true, noise: 0.08, layers: [[3, 0.3]] }), padx(saw(1.2), 22, { layers: [[1.5, 0.6], [0.5, 0.5]] }),
  modal([[1, 1, 2.6], [2, 0.6, 2], [3.01, 0.25, 1.4], [4.02, 0.4, 1.1], [6.7, 0.2, 0.6], [9.2, 0.12, 0.4]], { env: env(0.001, 0, 1, 1.4), hit: [0.05, 6000] }), pad(saw(1.1), 12, env(0.004, 1.8, 0.35, 1.2), { stereo: true, cut: 9, sweep: -0.5, sweepTime: 0.9 }),
  pad(saw(0.85), 14, env(0.02, 1.2, 0.5, 1), { stereo: true, cut: 14, layers: [[2, 0.5]] }), padx((n) => (n % 2 ? 1 : 0.2) * n ** -1.1, 45, { vib: [22, 3.4, 0] }), pad(square(1.2), 10, env(0.02, 0.9, 0.35, 1.3), { stereo: true, cut: 7 }), padx(saw(1), 16, { vib: [18, 2.2, 0], layers: [[1.5, 0.35], [2.01, 0.4]] }),
  // World
  str(0.95, 4, 0.08, { buzz: 0.6, twin: 4, env: env(0.001, 0, 1, 0.3) }), str(0.85, 0.9, 0.1, { body: [[600, 1.8, 0.8], [1500, 1.6, 0.8]] }), str(0.9, 1, 0.1, { buzz: 0.35, body: [[500, 1.6, 0.6]] }), str(0.8, 2.8, 0.12, { env: env(0.001, 0, 1, 0.5) }),
  modal([[1, 1, 1.1], [5.8, 0.22, 0.25], [11, 0.06, 0.1]], { hit: [0.2, 1800] }), pad(saw(0.55), 6, env(0.03, 0, 1, 0.08), { body: [[1000, 2, 0.6]], layers: [[0.5, 0.15]], gain: -2 }), pad(saw(0.9), 5, env(0.05, 0.1, 0.92, 0.12), { body: VIOLIN, vib: [14, 5.8, 0.15], noise: 0.05, cut: 12 }), reed(saw(0.55), { body: [[1300, 2.2, 0.5], [2700, 1.6, 0.4]], gain: -2 }),
  // Percussive
  modal([[1, 1, 2], [2.4, 0.6, 1.4], [4.1, 0.4, 0.9], [6.3, 0.25, 0.6]], { hit: [0.05, 7000] }), modal([[1, 1, 0.5], [1.47, 0.8, 0.45], [3.4, 0.3, 0.2]], { hit: [0.12, 4000] }), modal([[1, 1, 1.5], [2, 0.7, 1.1], [3, 0.35, 0.8], [4.02, 0.22, 0.5], [5.1, 0.1, 0.4]], { hit: [0.1, 1600], env: env(0.001, 0, 1, 0.5) }),
  modal([[1, 1, 0.12], [2.6, 0.45, 0.08], [4.8, 0.15, 0.05]], { hit: [0.3, 2000] }), modal([[1, 1, 0.9], [1.59, 0.6, 0.5], [2.14, 0.4, 0.4], [2.65, 0.25, 0.3]], { hit: [0.4, 350] }), modal([[1, 1, 0.55], [1.5, 0.3, 0.3], [2.1, 0.15, 0.2]], { hit: [0.2, 500] }), fm([[1, 0.5, 2.5, 0.07, 1, 0.45]]), fx('cymbal'),
  // Effects
  fx('fret'), fx('breath'), fx('sea'), fx('bird'), fx('phone'), fx('heli'), fx('clap'), fx('gun'),
];
