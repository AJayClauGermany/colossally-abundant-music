import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { abundantSong } from './song';
import { compare } from '../src/lib/core/compare';
import type { Song } from '../src/lib/core/types';

const song = (o = {}, seed = 77): Song => abundantSong(seed, o);
const kinds = (a: Song, b: Song) => Object.fromEntries(compare(a, b).parts.map((p) => [p.name, p.kind]));

describe('what changed', () => {
  it('sees no difference between a song and itself', () => {
    const c = compare(song(), song());
    expect(c.same).toBe(true);
    expect(c.facts).toEqual([]);
  });
  it('names only the part that moved', () => {
    const k = kinds(song(), song({ percussionMotifSeed: '99', percussionMotifRythmSeed: '5' }));
    expect(k.Drums).not.toBe('same');
    expect(k.Melody).toBe('same');
    expect(k.Bass).toBe('same');
  });
  it('tells sounds from notes', () => {
    const c = compare(song(), song({ melodyInstrumentSeed: '12345' }));
    expect(c.parts.every((p) => p.kind === 'same')).toBe(true);
    expect(c.facts.map((f) => f.name)).toContain('Instruments');
    expect(c.where.every((x) => !x)).toBe(true);
  });
  it('reports a new speed with both numbers', () => {
    const f = compare(song({ tempoRange: [80, 80] }), song({ tempoRange: [120, 120] })).facts.find((x) => x.name === 'Tempo');
    expect(f?.was).toMatch(/\d+.*bpm/);
    expect(f?.was).not.toBe(f?.now);
  });
  it('says where, and when it first happens', () => {
    const a = song();
    const b: Song = { ...a, tracks: a.tracks.map((t) => (t.drums ? t : { ...t, notes: t.notes.map((n) => (n.t > a.len * 0.75 ? { ...n, p: n.p + 1 } : n)) })) };
    const c = compare(a, b);
    expect(c.first).toBeGreaterThan(a.len * 0.75);
    expect(c.where.slice(0, 47).every((x) => !x)).toBe(true);
    expect(c.where.some((x) => x === 1)).toBe(true);
  });
  it('notices parts that arrive and leave', () => {
    const a = song();
    const b = { ...a, tracks: a.tracks.filter((t) => !t.drums) };
    expect(kinds(a, b).Drums).toBe('gone');
    expect(kinds(b, a).Drums).toBe('new');
  });
});
