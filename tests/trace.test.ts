import { expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { Evaluator } from '../src/lib/core/graph';
import { PRESETS } from '../src/lib/core/presets';
import { makersOf, reach } from '../src/lib/core/trace';
import type { Song } from '../src/lib/core/types';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!.make();

it('follows every part back to the node that made it', () => {
  const d = preset('band');
  const r = new Evaluator().run(d);
  const names = (r.get('out')!.out.song as unknown as Song).tracks.map((t) => t.name);
  const made = makersOf(d, r, 'out');
  expect(Object.fromEntries(names.map((n, i) => [n, made[i]]))).toEqual({
    Flute: ['tune', 'grow', 'lead', 'arr'],
    'Electric piano': ['comp', 'keys', 'arr'],
    'Finger bass': ['bass', 'low', 'arr'],
    [names[3]]: ['drums', 'arr'],
  });
});
it('knows which parts a node reaches, through any number of others', () => {
  const d = preset('band');
  const ev = new Evaluator();
  expect(reach(d, ev, 'grow').parts).toEqual(['Flute']);
  expect(reach(d, ev, 'comp').parts).toEqual(['Electric piano']);
  expect(reach(d, ev, 'chords').parts).toEqual(['Flute', 'Electric piano', 'Finger bass']);
  expect(reach(d, ev, 'seed').parts).toHaveLength(4);
  expect(reach(d, ev, 'out').parts).toEqual([]);
  // Trying things out leaves no trace.
  expect(ev.run(d).get('out')!.out).toEqual(new Evaluator().run(d).get('out')!.out);
});
it('works on every example', () => {
  for (const p of PRESETS.filter((x) => x.id !== 'blank')) {
    const d = p.make();
    const ev = new Evaluator();
    const r = ev.run(d);
    const song = r.get('out')!.out.song as unknown as Song;
    const made = makersOf(d, r, 'out');
    expect(made, p.name).toHaveLength(song.tracks.length);
    made.forEach((m) => expect(m.length, p.name).toBeGreaterThan(0));
    for (const n of d.nodes) if (n.type !== 'output') {
      const got = reach(d, ev, n.id);
      expect(got.parts.length > 0 || got.tempo, `${p.name}: ${n.id}`).toBe(true);
    }
  }
}, 60000);
