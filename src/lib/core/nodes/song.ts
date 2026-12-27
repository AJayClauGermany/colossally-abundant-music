import { getDef, register } from '../graph';
import { only, playSource, rolesOf, type Source } from '../songs';
import type { Clip, Harmony } from '../types';
import { node, out, pct, seed } from './kit';

const isLink = (p: Record<string, unknown>) => !!p.src && 'link' in (p.src as object);
const kept = new Map<string, Harmony>();

register(
  node({
    type: 'song',
    cat: 'structure',
    name: 'Another song',
    blurb: 'A whole song in one node. Paste a link someone shared, or choose a MIDI file.',
    help: 'You only see what comes out of it. A song from a link stays pure numbers and grows again right here. A MIDI file is only named, never copied into your own link.',
    words: 'import midi file link url share paste group collapse nest subgraph reuse external sample load open',
    params: {
      src: { kind: 'song', label: 'Song', def: null },
      stray: pct('Stray from it', 0, { when: isLink }),
      seed: seed('Which relative', 1, { when: (p) => isLink(p) && Number(p.stray) > 0 }),
    },
    inputs: {},
    outputs: {
      all: out('notes', 'Everything'),
      melody: out('notes', 'Melody'),
      bass: out('notes', 'Bass'),
      drums: out('notes', 'Drums'),
      rest: out('notes', 'Other parts'),
      h: out('harmony', 'Chords'),
      timing: out('timing', 'Tempo and sections'),
    },
    run: ({ p }) => {
      const src = p.src as Source | null;
      if (!src) throw new Error('Paste a link to a song, or choose a MIDI file');
      const { clip, timing, harmony } = playSource(src, p.stray, p.seed);
      const roles = rolesOf(clip);
      return { all: clip, melody: only(clip, roles, 'melody'), bass: only(clip, roles, 'bass'), drums: only(clip, roles, 'drums'), rest: only(clip, roles, 'rest'), h: harmony ?? guess(clip, timing.beatsPerBar, 'file' in src ? src.file : ''), timing };
    },
  }),
);

/** A MIDI file does not say what its chords are, so they are worked out from the notes. */
function guess(clip: Clip, bar: number, id: string): Harmony {
  const was = id && kept.get(id);
  if (was) return was;
  const notes = clip.notes.filter((n) => !clip.voices?.[n.i ?? 0]?.drums);
  const h = getDef('harmonise')!.run({ p: { each: Math.max(1, bar), key: 'Guess', scale: 'Major', sevenths: false }, in: { notes: { ...clip, notes } }, all: {} }).out as Harmony;
  if (id) kept.set(id, h);
  return h;
}
