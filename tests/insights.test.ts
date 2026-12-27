import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { allDefs } from '../src/lib/core/graph';
import { insights, likeness, pairs, players } from '../src/lib/core/insights';
import { PRESETS } from '../src/lib/core/presets';
import { play } from '../src/lib/core/songs';
import { SCALES } from '../src/lib/core/theory';
import type { Chord, Song, Track } from '../src/lib/core/types';
import { abundantSong } from './song';

const track = (name: string, notes: [number, number, number][], x: Partial<Track> = {}): Track => ({ id: name, name, program: 0, vol: 0.8, pan: 0.5, reverb: 0, chorus: 0, notes: notes.map(([t, d, p]) => ({ t, d, p, v: 0.8 })), ...x });
const chord = (t: number, tones: number[]): Chord => ({ t, d: 4, key: 0, scale: SCALES.Major, tones, bass: tones[0], label: '' });
const song = (tracks: Track[], len: number, chords?: Chord[]): Song => ({ tracks, len, reverbSize: 0, timing: { tempo: [{ t: 0, bpm: 60 }], sections: [], beatsPerBar: 4 }, ...(chords ? { harmony: { chords, len } } : {}) });
const say = (b: number) => `0:${String(b).padStart(2, '0')}`;
const get = (s: Song, id: string) => insights(s, say).find((x) => x.id === id);
/** A bar of rising notes, with the bass falling under it */
const up = (b: number): [number, number, number][] => [0, 1, 2, 3].map((k) => [b * 4 + k, 1, 72 + k * 2 + b]);
const down = (b: number): [number, number, number][] => [0, 1, 2, 3].map((k) => [b * 4 + k, 1, 48 - k * 2]);

describe('how a song fits together', () => {
  it('measures what comes back', () => {
    const tune = [...up(0), ...up(1), ...up(0).map(([t, d, p]): [number, number, number] => [t + 8, d, p]), ...up(3)];
    const x = get(song([track('Melody', tune)], 16), 'returns')!;
    expect(x.value).toBe('25%');
    expect(x.at).toBe(8);
    expect(x.text).toBe('The longest return is a bar of Melody, from 0:00, again at 0:08.');
  });
  it('hears tune and bass pull apart', () => {
    const bars = [0, 1, 2, 3];
    const x = get(song([track('Melody', bars.flatMap(up)), track('Bass', bars.flatMap(down))], 16), 'against')!;
    expect(x.x).toBeGreaterThan(0.75);
    const y = get(song([track('Melody', bars.flatMap(up)), track('Bass', bars.flatMap((b) => up(b).map(([t, d, p]): [number, number, number] => [t, d, p - 36])))], 16), 'against')!;
    expect(y.x).toBe(0);
  });
  it('knows when the tune leans on its chord', () => {
    const s = song([track('Melody', [[0, 1, 72], [1, 1, 76], [2, 1, 79], [3, 1, 72], [4, 2, 77], [6, 1, 76], [7, 1, 72]])], 8, [chord(0, [0, 4, 7]), chord(4, [0, 4, 7])]);
    const x = get(s, 'tune')!;
    expect(x.value).toBe('75%');
    expect(x.text).toBe('It leans hardest against them at 0:04: F over C.');
  });
  it('finds pairs that lock and pairs that take turns', () => {
    const on = Array.from({ length: 16 }, (_, k): [number, number, number] => [k, 0.5, 60]);
    const off = on.map(([t, d, p]): [number, number, number] => [t + 0.5, d, p]);
    const s = song([track('A one', on), track('Two', on), track('Three', off)], 16);
    const ps = players(s);
    expect(pairs(s, ps).map((p) => [ps[p.a].name, ps[p.b].name, p.together])).toEqual([['A one', 'Two', 1], ['A one', 'Three', 0], ['Two', 'Three', 0]]);
    expect(get(s, 'together')!.text).toMatch(/^Two starts its notes together with A one|^A one starts its notes together with Two/);
  });
  it('names the odd chord out', () => {
    const cs = [chord(0, [0, 4, 7]), chord(4, [5, 9, 0]), chord(8, [0, 4, 7]), chord(12, [6, 10, 1]), chord(16, [0, 4, 7])];
    const x = get(song([track('Melody', [0, 1, 2, 3, 4].flatMap(up))], 20, cs), 'chords')!;
    expect(x.value).toBe('3');
    expect(x.text).toContain('The biggest surprise is F♯ at 0:12, heard only once.');
  });
  it('compares every bar with every other', () => {
    const m = likeness(song([track('Melody', [...up(0), ...up(1), ...up(0).map(([t, d, p]): [number, number, number] => [t + 8, d, p])])], 12));
    expect(m.n).toBe(3);
    expect(m.notes[2]).toBe(1);
    expect(m.notes[1]).toBe(0);
    expect(m.notes[6]).toBe(m.notes[2]);
  });
  it('has something to say about every example, and never nonsense', () => {
    const songs = [...PRESETS.filter((p) => p.id !== 'blank').map((p) => play(p.make())), ...[1, 22, 333].map((s) => abundantSong(s))];
    for (const s of songs) {
      const all = insights(s, say);
      expect(all.length).toBeGreaterThan(2);
      for (const x of all) {
        expect(`${x.text}${x.value}`, x.id).not.toMatch(/NaN|undefined|Infinity/);
        expect(x.x, x.id).toBeGreaterThanOrEqual(0);
        if (x.at !== undefined) expect(x.at < s.len && x.at >= 0, x.id).toBe(true);
      }
      expect(likeness(s).n).toBeLessThanOrEqual(132);
    }
  });
  it('copes with songs that hardly exist', () => {
    expect(insights(song([], 4), say)).toEqual([]);
    for (const s of [song([track('X', [[0, 1, 60]])], 1), song([track('Drums', [[0, 1, 36], [1, 1, 38]], { drums: true })], 2)]) {
      expect(insights(s, say).every((x) => !/NaN|undefined/.test(x.text))).toBe(true);
      expect(likeness(s).n).toBe(1);
    }
  });
  it('only points to nodes and knobs that exist', () => {
    const names = new Set(allDefs().flatMap((d) => [d.name, ...Object.values(d.params).flatMap((p) => [p.label, ...(p.options ?? []).map((o) => String(typeof o === 'string' ? o : o[1]))])]));
    for (const x of insights(abundantSong(12345), say)) for (const q of x.change.matchAll(/“([^”]+)”/g)) expect(names.has(q[1]), q[1]).toBe(true);
  });
});
