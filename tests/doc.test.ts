import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { addNode, canLink, canSplice, emptyDoc, link, pack, readDoc, remove, splice, takeApart, tidy, unpack, vary } from '../src/lib/core/doc';
import { Evaluator, type Doc } from '../src/lib/core/graph';
import { songToMidi } from '../src/lib/core/midi';
import { abundantDoc, PRESETS } from '../src/lib/core/presets';
import { fromAbundantFile } from '../src/lib/state/files';
import type { Song } from '../src/lib/core/types';

const songOf = (d: Doc): Song => {
  const r = new Evaluator().run(d);
  for (const n of d.nodes) if (r.get(n.id)!.error) throw new Error(`${n.type}: ${r.get(n.id)!.error}`);
  return r.get(d.nodes.find((n) => n.type === 'output')!.id)!.out.song as unknown as Song;
};
const notes = (s: Song) => s.tracks.reduce((a, t) => a + t.notes.length, 0);

describe('presets', () => {
  for (const p of PRESETS.filter((x) => x.id !== 'blank'))
    it(`${p.name} makes a real song`, () => {
      const s = songOf(p.make());
      const sec = (s.len * 60) / s.timing.tempo[0].bpm;
      expect(notes(s)).toBeGreaterThan(60);
      expect(s.tracks.length).toBeGreaterThan(1);
      expect(sec).toBeGreaterThan(15);
      expect(sec).toBeLessThan(420);
      expect(songToMidi(s).length).toBeGreaterThan(500);
      expect(songToMidi(songOf(unpack(pack(p.make()))))).toEqual(songToMidi(s));
    });
});

describe('documents', () => {
  it('survive being packed into a link', () => {
    const d = PRESETS.find((p) => p.id === 'arranger')!.make();
    const packed = pack(d);
    expect(packed).toMatch(/^[\w-]+$/);
    expect(packed.length).toBeLessThan(3500);
    expect(songToMidi(songOf(unpack(packed)))).toEqual(songToMidi(songOf(d)));
  });
  it('refuse nonsense', () => {
    expect(() => readDoc({ hello: 1 })).toThrow();
    expect(readDoc({ nodes: [{ id: 'a', type: 'nope' }, { id: 'b', type: 'seed', x: 'NaN' }], edges: [{ from: 'a', to: 'b' }] }).nodes).toHaveLength(1);
  });
  it('swap single wires but add to sockets that take many', () => {
    let d = PRESETS.find((p) => p.id === 'band')!.make();
    const before = d.edges.length;
    d = link(d, { from: 'mix', fromPort: 'b', to: 'chords', toPort: 'seed' });
    expect(d.edges).toHaveLength(before);
    d = link(d, { from: 'tune', fromPort: 'out', to: 'out', toPort: 'tracks' });
    expect(d.edges).toHaveLength(before + 1);
    expect(canLink(d, { from: 'out', fromPort: 'x', to: 'chords', toPort: 'seed' })).toBe(false);
    expect(canLink(d, { from: 'tune', fromPort: 'out', to: 'chords', toPort: 'hints' })).toBe(false);
  });
  it('close the gap when a node in a chain is deleted', () => {
    const d = remove(PRESETS.find((p) => p.id === 'band')!.make(), ['lead']);
    expect(d.edges.some((e) => e.from === 'grow' && e.to === 'arr')).toBe(true);
  });
  it('taking Abundant Music apart keeps the same notes', () => {
    const d = abundantDoc('99');
    const whole = songOf(d);
    const parts = songOf(takeApart(d, 'am'));
    expect(notes(parts)).toBe(notes(whole));
    expect(parts.len).toBe(whole.len);
  });
  it('nodes can be dropped into the middle of a wire', () => {
    const base = abundantDoc('7');
    const wire = base.edges.find((e) => e.fromPort === 'all')!;
    const [d] = addNode(base, 'transpose', 0, 0, { semitones: 0 }, 'new');
    const s = splice(d, wire.id, 'new');
    expect(s.edges.some((e) => e.from === 'am' && e.to === 'new')).toBe(true);
    expect(s.edges.some((e) => e.from === 'new' && e.to === 'out' && e.toPort === 'tracks')).toBe(true);
    expect(notes(songOf(s))).toBe(notes(songOf(base)));
    expect(canSplice(base, wire.id, 'euclid')).toBe(false);
  });
  it('songs from the original site open by seed and settings', () => {
    expect(fromAbundantFile({ seed: '1561682070', channelMaps: [], renderDataLength: '212' })).toMatchObject({ seed: '1561682070', settings: {} });
    expect(fromAbundantFile({ genInfo: { seed: '5', minorScaleLikelihood: 0 } })).toMatchObject({ seed: '5', settings: { minorScaleLikelihood: 0 } });
    expect(fromAbundantFile({ nodes: [], edges: [], seed: 1 })).toBeNull();
  });
  it('vary a little or a lot, and leave locked nodes alone', () => {
    const o = { amount: 0.3, seeds: true, numbers: true, choices: true };
    const d = abundantDoc('5');
    const v = vary(d, 1, o);
    expect(v.nodes.find((n) => n.id === 'seed')!.params.value).toBe('5');
    expect(v).not.toEqual(d);
    expect(notes(songOf(v))).toBeGreaterThan(50);
    expect(vary(d, 2, { ...o, amount: 1 }).nodes.find((n) => n.id === 'seed')!.params.value).not.toBe('5');
    const locked = { ...d, nodes: d.nodes.map((n) => ({ ...n, locked: true })) };
    expect(vary(locked, 1, o)).toEqual(locked);
  });
  it('variations of every example still make a proper piece', () => {
    for (const p of PRESETS.filter((x) => x.id !== 'blank'))
      for (let i = 0; i < (['abundant', 'remix'].includes(p.id) ? 4 : 30); i++) {
        const s = songOf(vary(p.make(), i, { amount: [0.1, 0.35, 0.7, 1][i % 4], seeds: true, numbers: true, choices: true }));
        expect((s.len * 60) / s.timing.tempo[0].bpm, `${p.id} ${i}`).toBeGreaterThan(20);
      }
  });
  it('tidies without overlaps', () => {
    let d = emptyDoc();
    for (let i = 0; i < 5; i++) [d] = addNode(d, 'random', 0, 0);
    d = tidy(d);
    const ys = d.nodes.map((n) => n.y).sort((a, b) => a - b);
    for (let i = 1; i < 5; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThan(150);
  });
});
