import { describe, expect, it } from 'vitest';
import { GM } from '../src/lib/core/gm';
import { makeDrum, makeRoom } from '../src/lib/audio/drums';
import { PATCHES } from '../src/lib/audio/patches';
import { loudness, makeSample, RATE, type Sample } from '../src/lib/audio/synth';

/** Fundamental in Hz, by finding the strongest match between the sound and a delayed copy of itself. */
function pitchOf(x: Float32Array, guess: number): number {
  const from = Math.floor(RATE * 0.12);
  const n = 8192;
  const score = (lag: number) => {
    const a = Math.floor(lag);
    const u = lag - a;
    let s = 0;
    let e1 = 0;
    let e2 = 0;
    for (let i = from; i < from + n; i++) {
      const y = x[i + a] * (1 - u) + x[i + a + 1] * u;
      s += x[i] * y;
      e1 += x[i] * x[i];
      e2 += y * y;
    }
    return s / Math.sqrt(e1 * e2 || 1);
  };
  // Look a few periods away so small errors show up clearly.
  const k = Math.max(1, Math.floor(guess / 130));
  const centre = (RATE / guess) * k;
  let best = centre;
  let top = -2;
  for (let c = -60; c <= 60; c += 2) {
    const lag = centre * 2 ** (-c / 1200);
    const s = score(lag);
    if (s > top) [top, best] = [s, lag];
  }
  return (RATE / best) * k;
}

/** Bells and pianos have stretched overtones, so for them only the fundamental itself is measured. */
function fundamental(x: Float32Array, guess: number): number {
  let best = 0;
  let top = -1;
  for (let c = -40; c <= 40; c++) {
    const w = (2 * Math.PI * guess * 2 ** (c / 1200)) / RATE;
    let a = 0;
    let b = 0;
    const n = Math.min(x.length, 24000);
    for (let i = 0; i < n; i++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      a += x[i] * h * Math.cos(w * i);
      b += x[i] * h * Math.sin(w * i);
    }
    if (a * a + b * b > top) [top, best] = [a * a + b * b, c];
  }
  return guess * 2 ** (best / 1200);
}

const sane = (s: Sample) => {
  let peak = 0;
  for (const c of s.ch) for (let i = 0; i < c.length; i++) {
    const a = Math.abs(c[i]);
    if (!(a <= 1)) throw new Error(`bad sample value ${c[i]} at ${i}`);
    if (a > peak) peak = a;
  }
  return peak;
};
const UNPITCHED = new Set([14, 47, 55, 113, 115, 116, 117, 119, 120, 121, 122, 123, 124, 125, 126, 127, 93, 101, 118]);

describe('instruments', () => {
  it('has one for every General MIDI sound', () => {
    expect(PATCHES).toHaveLength(128);
    expect(GM).toHaveLength(128);
  });
  for (let i = 0; i < 128; i++)
    it(`${i} ${GM[i]} is in tune and at a sensible level`, () => {
      const s = makeSample(i, 59);
      const peak = sane(s);
      const l = loudness(s.ch[0], 0, PATCHES[i].kind === 'fx' ? undefined : Math.min(s.ch[0].length, Math.floor(RATE * 0.35)));
      expect(peak).toBeGreaterThan(0.05);
      expect(l).toBeGreaterThan(0.025);
      expect(l).toBeLessThan(0.25);
      if (!UNPITCHED.has(i)) {
        const want = 440 * 2 ** ((s.root - 69) / 12);
        const cents = 1200 * Math.log2((PATCHES[i].kind === 'modal' ? fundamental : pitchOf)(s.ch[0], want) / want);
        if (Math.abs(cents) > 12) throw new Error(`${cents.toFixed(1)} cents out`);
      }
    });
  it('stays in tune and alive at both ends of the range', () => {
    for (const p of [0, 4, 6, 11, 24, 33, 40, 48, 56, 73, 80, 88, 104]) for (const root of [29, 89, 104]) {
      const s = makeSample(p, root);
      expect(sane(s)).toBeGreaterThan(0.02);
      expect(s.root).toBeGreaterThan(root - 1.2);
      expect(s.root).toBeLessThan(root + 1.2);
    }
  });
  it('loops without a click', () => {
    for (const p of [40, 48, 73, 88]) {
      const x = makeSample(p, 64).ch[0];
      let step = 0;
      for (let i = 1; i < 4000; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
      expect(Math.abs(x[0] - x[x.length - 1])).toBeLessThan(step * 1.2);
    }
  });
});
it('drums and rooms', () => {
  for (let n = 35; n <= 81; n++) {
    const s = makeDrum(n);
    expect(sane(s), String(n)).toBeGreaterThan(0.03);
    // Every drum must die away instead of being cut off.
    const x = s.ch[0];
    expect(loudness(x, x.length - 400), String(n)).toBeLessThan(0.02);
  }
  for (const size of [0, 0.5, 1]) for (const c of makeRoom(size, 48000)) expect(c.every(Number.isFinite)).toBe(true);
});
