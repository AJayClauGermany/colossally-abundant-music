/** A finished song from the original engine, the way the Listen node builds it. */
import { composeAbundant, VOICE_LINES } from '../src/lib/core/abundant/engine';
import { buildSong } from '../src/lib/core/nodes/sound';
import type { Settings, Song } from '../src/lib/core/types';

export function abundantSong(seed: number, settings: Settings = {}): Song {
  const r = composeAbundant(seed, settings);
  return buildSong(VOICE_LINES.map((l) => r.lines[l]), [r.timing], r.harmony, { bpm: 100, room: 0.45, swing: 0 });
}
