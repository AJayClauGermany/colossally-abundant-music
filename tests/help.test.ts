import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { allDefs, getDef } from '../src/lib/core/graph';
import { helpKeys, tryFor, wordsFor } from '../src/lib/core/help';
import { amHelp, amHelpKeys, amItemProps } from '../src/lib/core/abundant/help';
import { amProps } from '../src/lib/core/abundant/settings';
import { abundantSong } from './song';
import type { Settings } from '../src/lib/core/types';

describe('every knob explains itself', () => {
  for (const d of allDefs()) {
    it(d.name, () => {
      expect(tryFor(d.type), 'something to try').toBeTruthy();
      for (const [k, p] of Object.entries(d.params)) {
        const w = wordsFor(d.type, k, p);
        expect(w?.[0], k).toBeTruthy();
        if (w!.length > 1) expect(w!.length, `${k} names both ends`).toBe(3);
      }
    });
  }
  it('has no words for knobs that do not exist', () => {
    for (const k of helpKeys.own) {
      const [type, key] = [k.slice(0, k.indexOf('.')), k.slice(k.indexOf('.') + 1)];
      expect(getDef(type)?.params[key], k).toBeTruthy();
    }
    for (const t of helpKeys.tries) expect(getDef(t), t).toBeTruthy();
    for (const k of helpKeys.shared) expect(allDefs().some((d) => k in d.params), k).toBe(true);
  });
  it('only quotes knobs that are really there', () => {
    // A tip that names a knob which has since been renamed is worse than no tip.
    const labels = new Set(allDefs().flatMap((d) => [d.name, ...[...Object.values(d.params), ...Object.values(d.inputs), ...Object.values(d.outputs)].map((x) => x.label), ...Object.values(d.params).flatMap((p) => (p.options ?? []).map((o) => String(typeof o === 'string' ? o : o[1])))]).map((s) => s.toLowerCase()));
    const known = new Set(['one', 'take it apart', 'after', 'shift', 'melody rhythm seed']);
    for (const d of allDefs()) for (const q of tryFor(d.type)!.matchAll(/“([^”]+)”/g)) expect(labels.has(q[1].toLowerCase()) || known.has(q[1].toLowerCase()), `${d.name}: ${q[1]}`).toBe(true);
  });
});

describe('every Abundant Music setting explains itself', () => {
  it('has words for all of them', () => {
    expect([...amProps.values()].filter((p) => !amHelp(p)?.text).map((p) => p.p)).toEqual([]);
    expect([...new Set(amItemProps().filter((p) => !amHelp(p)?.text).map((p) => p.p))]).toEqual([]);
  });
  it('has none left over', () => expect(amHelpKeys.filter((k) => !amProps.has(k))).toEqual([]));
  it('says so when a setting never changed anything', () => {
    expect(amHelp(amProps.get('sus2ChordsLikelihoods')!)!.more).toMatch(/no difference/);
    expect(amHelp(amProps.get('bassMotifRythmCountIncreasePerIndex')!)!.moves).toEqual([['Bass', 3]]);
  });
  it('is true about the directions it claims', () => {
    // A few seeds each, because one song can always be the exception.
    const seeds = [11, 222, 4242];
    const songs = (o: Settings) => seeds.map((s) => abundantSong(s, o));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const notes = (o: Settings, part: RegExp) => songs(o).flatMap((s) => s.tracks.filter((t) => part.test(t.name)).flatMap((t) => t.notes));
    const rate = (o: Settings, part: RegExp) => notes(o, part).length / songs(o).reduce((a, s) => a + s.len, 0);
    const pitch = (o: Settings, part: RegExp) => mean(notes(o, part).map((n) => n.p));
    expect(rate({ melodyMotifRythmCountIncreasePerIndex: 1 }, /^Melody/)).toBeGreaterThan(rate({ melodyMotifRythmCountIncreasePerIndex: 0 }, /^Melody/));
    expect(rate({ bassMotifRythmNoteCountOverrides: [2] }, /^Bass/)).toBeGreaterThan(rate({ bassMotifRythmNoteCountOverrides: [0.5] }, /^Bass/));
    expect(pitch({ melodyShapeBiasRanges: [[80, 86]] }, /^Melody/)).toBeGreaterThan(pitch({ melodyShapeBiasRanges: [[60, 64]] }, /^Melody/));
    expect(pitch({ bassShapeBiasRanges: [[45, 50]] }, /^Bass/)).toBeGreaterThan(pitch({ bassShapeBiasRanges: [[30, 35]] }, /^Bass/));
    const bars = (o: Settings) => songs(o).map((s) => s.timing.beatsPerBar);
    expect(bars({ timeSignature2Likelihood: 0, timeSignature4Likelihood: 0 })).toEqual([3, 3, 3]);
    const speeds = (o: Settings) => songs(o).flatMap((s) => s.timing.tempo.map((t) => t.bpm));
    expect(Math.max(...speeds({ tempoRange: [60, 62] }))).toBeLessThan(Math.min(...speeds({ tempoRange: [160, 164] })));
  });
});
