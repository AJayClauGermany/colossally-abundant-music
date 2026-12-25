import { describe, expect, it } from 'vitest';
import { echoes } from '../src/lib/core/echoes';
import type { Song } from '../src/lib/core/types';

/** One letter per bar. Capitals and small letters share a rhythm. A dot is a silent bar. */
const song = (tune: string, drums = false): Song => ({
  len: tune.length * 4, reverbSize: 0, timing: { tempo: [{ t: 0, bpm: 120 }], sections: [], beatsPerBar: 4 },
  tracks: [{ id: 't', name: 'Tune', program: 0, drums, vol: 1, pan: 0.5, reverb: 0, chorus: 0, notes: [...tune].flatMap((c, b) => (c === '.' ? [] : [0, 1, 1 + (c.toLowerCase().charCodeAt(0) - 96) / 8].map((t, k) => ({ t: b * 4 + t, d: 0.5, p: (c < 'a' ? 60 : 72) + k, v: 1 })))) }],
});
const found = (tune: string) => echoes(song(tune)).map((e) => [e.from, e.to, e.bars, e.same]).sort();

describe('finding echoes', () => {
  it('joins neighbouring bars that return together', () => expect(found('abcdabcd')).toEqual([[0, 4, 4, true]]));
  it('leads each passage to its next return only', () => expect(found('abcabcabc')).toEqual([[0, 3, 3, true], [3, 6, 3, true]]));
  it('never lets a passage run into its own return', () => expect(found('aaaa').every(([a, b, n]) => (a as number) + (n as number) <= (b as number))).toBe(true));
  it('tells the same notes from the same rhythm', () => expect(found('abcABd')).toEqual([[0, 3, 2, false]]));
  it('does not count silence, drums or a song that never repeats', () => {
    expect(found('a....b')).toEqual([]);
    expect(echoes(song('aaaa', true))).toEqual([]);
    expect(found('abcdef')).toEqual([]);
  });
});
