import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { addNode, emptyDoc, link, pack, unpack } from '../src/lib/core/doc';
import { Evaluator, type Doc } from '../src/lib/core/graph';
import { readMidi, songToMidi } from '../src/lib/core/midi';
import { abundantDoc, PRESETS } from '../src/lib/core/presets';
import { addSong, docOf, exportMidi, filesOf, fold, importMidi, openUp, packedFile, play, playSource, provide, readLink, rolesOf, type Source } from '../src/lib/core/songs';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!.make();
const same = (a: Doc, b: Doc) => expect(songToMidi(play(a))).toEqual(songToMidi(play(b)));
const kind = (s: Source) => ('link' in s ? 'link' : 'file');
/** A small file written the way another program would, with a pedal, sections and a 6/8 bar. */
const foreign = () => {
  const ev = [
    [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20], [0, 0xff, 0x58, 4, 6, 3, 24, 8], [0, 0xff, 6, 5, ...new TextEncoder().encode('Verse')],
    [0, 0xb0, 64, 127], [0, 0x90, 72, 100], [48, 0x80, 72, 0], [48, 0x90, 76, 90], [48, 0x80, 76, 0], [96, 0xb0, 64, 0],
    [0, 0xff, 6, 6, ...new TextEncoder().encode('Chorus')], [0, 0x91, 36, 80], [96, 0x91, 36, 0], [0, 0xff, 0x2f, 0],
  ].flatMap(([t, ...b]) => (t > 127 ? [(t >> 7) | 0x80, t & 0x7f, ...b] : [t, ...b]));
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, ev.length >> 8, ev.length & 255, ...ev]);
};

describe('a song from a link', () => {
  it('is read from any copy of the link', () => {
    const d = preset('drift');
    const s = readLink(`Listen to this! https://example.org/music/#song=${pack(d)}`)!;
    expect(s).toEqual({ link: pack(d), name: d.name });
    same(unpack((s as { link: string }).link), d);
    const seed = readLink('https://example.org/#seed=sun%20flower')!;
    same(unpack((seed as { link: string }).link), abundantDoc('sun flower'));
    for (const no of ['hello', 'https://example.org/', '#song=nonsense', '#song=']) expect(readLink(no), no).toBeNull();
  });
  it('sounds the same folded into one node, and opened up again', () => {
    for (const p of PRESETS.filter((x) => x.id !== 'blank')) {
      const d = p.make();
      const f = fold(d);
      expect(f.nodes.length, p.name).toBe(2);
      same(f, d);
      const o = openUp(f, f.nodes.find((n) => n.type === 'song')!.id);
      expect(o.nodes.length, p.name).toBeLessThanOrEqual(d.nodes.length + 1);
      expect(o.nodes.filter((n) => n.type === 'song').length, p.name).toBe(d.nodes.filter((n) => n.type === 'song').length);
      same(o, d);
    }
  }, 60000);
  it('keeps the mixer of the song inside', () => {
    const d = preset('band');
    const [a, b] = play(d).tracks;
    const quiet = { ...d, mix: { [a.id]: { mute: true }, [b.id]: { vol: 0.2 } } };
    const s = play(fold(quiet));
    expect(s.tracks.some((t) => t.id === a.id)).toBe(false);
    expect(s.tracks.find((t) => t.id === b.id)!.vol).toBe(0.2);
  });
  it('fits in a short link, however long the music is', () => {
    const f = fold(abundantDoc('777'));
    expect(pack(f).length).toBeLessThan(900);
  });
  it('stays itself at 0 and strays further as you ask', () => {
    const l = pack(preset('drift'));
    expect(docOf(l)).toEqual(unpack(l));
    const far = songToMidi(play(docOf(l, 0.9, 4)));
    expect(far).not.toEqual(songToMidi(play(unpack(l))));
    expect(songToMidi(play(docOf(l, 0.9, 4)))).toEqual(far);
  });
  it('stops at songs in songs in songs', () => {
    let d = preset('drift');
    for (let i = 0; i < 12; i++) d = fold(d);
    expect(() => play(d)).toThrow(/too many times/);
  });
  it('gives its parts separately, and they add up', () => {
    const src = readLink('#seed=12345')!;
    const { clip } = playSource(src);
    const roles = rolesOf(clip);
    clip.voices!.forEach((v, i) => expect(roles[i], v.name).toBe(v.drums ? 'drums' : /^Melody/.test(v.name) ? 'melody' : /^Bass/.test(v.name) ? 'bass' : 'rest'));
    const [d, id] = addSong(emptyDoc(), src, 0, 0);
    const o = new Evaluator().run(d).get(id)!.out as Record<string, { notes: unknown[] }>;
    expect(['melody', 'bass', 'drums', 'rest'].reduce((a, k) => a + o[k].notes.length, 0)).toBe(o.all.notes.length);
  });
  it('finds the single parts again when it is opened up', () => {
    const child = preset('relatives');
    const both = openUp(openUp(child, 'a'), 'b');
    expect(both.nodes.some((n) => n.type === 'song')).toBe(false);
    same(both, child);
    let [d, id] = addSong(preset('blank'), { link: pack(preset('band')), name: 'x' }, 0, 0);
    let e;
    [d, e] = addNode(d, 'echo', 300, 0);
    d = link(d, { from: id, fromPort: 'drums', to: e.id, toPort: 'notes' });
    // Everything in that song arrives on one wire, so the folded node has to stay for the drums.
    const o = openUp(d, id);
    expect(o.edges.some((x) => x.from === id && x.to === e.id)).toBe(true);
    expect(o.edges.some((x) => x.from === id && x.fromPort === 'all')).toBe(false);
  });
});

describe('a song from a MIDI file', () => {
  it('comes back as its numbers when it was exported here', () => {
    for (const id of ['abundant', 'verse', 'arranger']) {
      const d = preset(id);
      const s = importMidi(exportMidi(play(d), 'x', d), 'x');
      expect(kind(s), id).toBe('link');
      same(unpack((s as { link: string }).link), d);
    }
  });
  it('comes back as its notes when another program has changed them', () => {
    const d = preset('drift');
    const song = play(d);
    const recipe = readMidi(exportMidi(song, 'x', d)).recipe!;
    const edited = { ...song, tracks: song.tracks.map((t, i) => (i ? t : { ...t, notes: t.notes.map((n, k) => (k === 3 ? { ...n, p: n.p + 1 } : n)) })) };
    const s = importMidi(songToMidi(edited, 'x', recipe), 'x');
    expect(kind(s)).toBe('file');
    const back = playSource(s);
    expect(songToMidi(play(fold(d))).length).toBeGreaterThan(0);
    expect(back.clip.notes).toHaveLength(song.tracks.reduce((a, t) => a + t.notes.length, 0));
  });
  it('is only named in the document, and asked for when it is missing', () => {
    const s = importMidi(foreign(), 'my song') as { file: string; name: string };
    expect(kind(s)).toBe('file');
    const [d, id] = addSong(preset('blank'), s, 0, 0);
    expect(pack(d).length).toBeLessThan(400);
    expect(filesOf(d)).toEqual([{ id: s.file, name: 'my song' }]);
    expect(filesOf(fold(d))).toEqual([{ id: s.file, name: 'my song' }]);
    expect(new Evaluator().run(d).get(id)!.error).toBeUndefined();
    const [lost, lid] = addSong(preset('blank'), { file: 'nowhere', name: 'lost one' }, 0, 0);
    expect(new Evaluator().run(lost).get(lid)!.error).toMatch(/lost one.*Choose it again/);
    // Only the right notes are taken for a name.
    expect(provide('other', packedFile(s.file)!)).toBe(false);
    expect(provide(s.file, 'garbage')).toBe(false);
    expect(provide(s.file, packedFile(s.file)!)).toBe(true);
  });
  it('is read with its pedal, bars, tempo and sections', () => {
    const m = readMidi(foreign());
    expect(m.timing).toEqual({ beatsPerBar: 3, tempo: [{ t: 0, bpm: 120 }], sections: [{ t: 0, d: 2.5, name: 'Verse', kind: 0 }, { t: 2.5, d: 1.5, name: 'Chorus', kind: 1 }] });
    expect(m.clip.notes.map((n) => [n.t, n.d, n.p])).toEqual([[0, 2.5, 72], [1, 1.5, 76], [2.5, 1, 36]]);
    const p = playSource(importMidi(foreign(), 'x'));
    expect(p.clip.notes.map((n) => [n.t, n.d, n.p])).toEqual(m.clip.notes.map((n) => [n.t, n.d, n.p]));
    expect(p.timing).toEqual(m.timing);
    expect(rolesOf(p.clip)).toEqual(['melody', 'bass']);
  });
});
