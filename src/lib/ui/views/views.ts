/** The ways the Song page can show a song. */
import { arcs } from './arcs';
import { hills } from './hills';
import { map } from './map';
import { petals } from './petals';
import { rain } from './rain';
import type { Painter, Scene } from './scene';
import { spiral } from './spiral';
import { together } from './together';
import { wheel } from './wheel';

export interface SongLook {
  id: string;
  name: string;
  /** One line under the picture that says how to read it */ read: string;
  /** The same for a touch screen, where dragging scrolls */ touch?: string;
  make?: (s: Scene, seconds: (b: number) => number) => Painter;
}
export const LOOKS: SongLook[] = [
  { id: 'petals', name: 'Petals', read: 'One dot per note, from the first in the middle to the last at the rim. Each colour is one part.', make: petals },
  { id: 'timeline', name: 'Timeline', read: 'Every part on its own line, from left to right. Drag across some bars to loop them.', touch: 'Every part on its own line, from left to right. Tap the name of a section to loop it.' },
  { id: 'spiral', name: 'Spiral', read: 'Time winds outwards like a record. One turn is one section, so parts that repeat line up.', make: spiral },
  { id: 'echoes', name: 'Echoes', read: 'Arcs above join music that comes back the same. Arcs below: the same rhythm with new notes.', make: arcs },
  { id: 'map', name: 'Likeness', read: 'Every bar against every other. Green: the same notes. Yellow: the same chords. A slanted line is a passage that comes back.', make: map },
  { id: 'together', name: 'Together', read: 'Everyone in the band. The thicker the tie, the more often two parts start a note at the same moment.', make: together },
  { id: 'rain', name: 'Falling notes', read: 'Notes fall onto the keys that play them. Low on the left, high on the right.', make: rain },
  { id: 'wheel', name: 'Chord wheel', read: 'Notes that sound good together sit side by side. Every chord is a shape. A bigger jump is a bigger surprise.', make: wheel },
  { id: 'hills', name: 'Hills', read: 'Each line is a few bars, from the start at the top. Low notes on the left, high on the right. Kinds of section share a colour.', make: hills },
];
export const lookOf = (id: string) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
