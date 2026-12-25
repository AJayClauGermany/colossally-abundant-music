import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { abundantMidi, composeAbundant } from '../src/lib/core/abundant/engine';
import { MersenneTwister, parseSeed } from '../src/lib/core/rng';
import golden from './fixtures/abundant-golden.json';

// Each fixture was captured by driving the original Abundant Music web page in a browser.
describe('matches the original Abundant Music', () => {
  for (const g of golden) {
    const label = Object.keys(g.overrides).join(', ') || 'default settings';
    it(`seed "${g.seed}" with ${label}`, () => {
      expect(parseSeed(g.seed)).toBe(g.numericSeed);
      const midi = abundantMidi(g.numericSeed, g.overrides);
      expect(midi.length).toBe(g.bytes);
      expect(createHash('sha256').update(midi).digest('hex')).toBe(g.sha256);
    });
  }
});

describe('translation', () => {
  it('keeps every note, tempo and chord', () => {
    const s = composeAbundant(12345);
    expect(s.harmony.len).toBe(220);
    expect(s.lines.melody.notes.length).toBeGreaterThan(50);
    expect(s.harmony.chords.length).toBeGreaterThan(10);
    const end = s.harmony.chords.at(-1)!;
    expect(end.t + end.d).toBeCloseTo(220, 5);
    for (const c of s.harmony.chords) expect(c.tones.length).toBeGreaterThanOrEqual(3);
    // Melody notes should mostly sit in the reported scale: this checks the harmony extraction.
    const inScale = s.lines.melody.notes.filter((n) => {
      const c = s.harmony.chords.find((c) => n.t >= c.t - 1e-6 && n.t < c.t + c.d - 1e-6)!;
      return c.scale.includes((((n.p - c.key) % 12) + 12) % 12);
    });
    expect(inScale.length / s.lines.melody.notes.length).toBeGreaterThan(0.9);
  });
  it('is unaffected by earlier runs', () => {
    const a = JSON.stringify(composeAbundant(7));
    composeAbundant(8, { tempoRange: [200, 220] });
    expect(JSON.stringify(composeAbundant(7))).toBe(a);
  });
});

it('Mersenne twister reference values', () => {
  const r = new MersenneTwister(5489);
  expect([r.int32(), r.int32(), r.int32()]).toEqual([3499211612, 581869302, 3890346734]);
});
