import { expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { Timeline } from '../src/lib/audio/timeline';
import { abundantMidi, composeAbundant } from '../src/lib/core/abundant/engine';
import { readMidi, songToMidi } from '../src/lib/core/midi';
import { buildSong } from '../src/lib/core/nodes/sound';

const song = () => {
  const a = composeAbundant(12345);
  return buildSong(Object.values(a.lines), [a.timing], a.harmony, { bpm: 100, room: 0.4, loop: true });
};

it('writes MIDI that reads back the same', () => {
  const s = song();
  const { clip, bpm } = readMidi(songToMidi(s));
  expect(bpm).toBeCloseTo(s.timing.tempo[0].bpm, 1);
  const count = s.tracks.reduce((a, t) => a + t.notes.length, 0);
  expect(clip.notes).toHaveLength(count);
  expect(clip.voices!.map((v) => v.name)).toEqual(s.tracks.map((t) => t.name));
  const mine = clip.notes.filter((n) => n.i === 0);
  mine.forEach((n, i) => {
    expect(n.t).toBeCloseTo(s.tracks[0].notes[i].t, 2);
    expect(n.p).toBe(s.tracks[0].notes[i].p);
  });
});
it('reads the original site’s own MIDI files', () => {
  const { clip } = readMidi(abundantMidi(12345));
  expect(clip.notes.length).toBeGreaterThan(1000);
  expect(clip.voices!.some((v) => v.drums)).toBe(true);
});
it('refuses files that are not MIDI', () => {
  expect(() => readMidi(new Uint8Array(40))).toThrow(/not a MIDI/);
});
it('turns beats into seconds and back through tempo changes', () => {
  const l = new Timeline([{ t: 0, bpm: 60 }, { t: 4, bpm: 120 }, { t: 8, bpm: 30 }]);
  expect(l.toSeconds(4)).toBe(4);
  expect(l.toSeconds(8)).toBe(6);
  expect(l.toSeconds(9)).toBe(8);
  for (const b of [0, 1.5, 4, 6.2, 8, 20]) expect(l.toBeats(l.toSeconds(b))).toBeCloseTo(b, 9);
  // Tempo lists that start late still count from the beginning.
  expect(new Timeline([{ t: 2, bpm: 60 }]).toSeconds(3)).toBe(3);
});
