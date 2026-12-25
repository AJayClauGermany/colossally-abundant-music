/** Finds the places where a song repeats itself. */
import type { Note, Song } from './types';

export interface Echo {
  /** Which track */ i: number;
  /** First bar of the passage, and of its return */ from: number;
  to: number;
  /** How many bars long */ bars: number;
  /** The very same notes, or the same rhythm with other notes */ same: boolean;
}

/** One line of text per bar. Two bars with the same line sound the same. */
function bars(notes: Note[], bar: number, n: number, write: (x: Note, at: number) => string, least: number): (string | null)[] {
  const rows: string[][] = Array.from({ length: n }, () => []);
  for (const x of notes) {
    const b = Math.floor(x.t / bar + 1e-6);
    if (b < n) rows[b].push(write(x, Math.round((x.t - b * bar) * 24)));
  }
  return rows.map((r) => (r.length < least ? null : r.sort().join(' ')));
}
/** Joins neighbouring bars that return together into one passage. */
function runs(lines: (string | null)[], skip?: (string | null)[]): Omit<Echo, 'i' | 'same'>[] {
  const next = lines.map((l, a) => {
    if (l === null) return -1;
    const b = lines.indexOf(l, a + 1);
    return b < 0 || (skip && skip[a] !== null && skip[a] === skip[b]) ? -1 : b;
  });
  const out: Omit<Echo, 'i' | 'same'>[] = [];
  for (let a = 0; a < next.length; ) {
    if (next[a] < 0) {
      a++;
      continue;
    }
    const far = next[a] - a;
    let k = 1;
    // A passage never runs into its own return.
    while (k < far && a + k < next.length && next[a + k] === next[a] + k) k++;
    out.push({ from: a, to: a + far, bars: k });
    a += k;
  }
  return out;
}

export function echoes(song: Song, most = 260): Echo[] {
  const bar = song.timing.beatsPerBar || 4;
  const n = Math.ceil(song.len / bar - 1e-6);
  const out: Echo[] = [];
  song.tracks.forEach((t, i) => {
    // Drums repeat nearly every bar, which would bury everything else.
    if (t.drums) return;
    const exact = bars(t.notes, bar, n, (x, at) => `${at}/${Math.round(x.p)}`, 1);
    const beat = bars(t.notes, bar, n, (x, at) => String(at), 3);
    for (const e of runs(exact)) out.push({ ...e, i, same: true });
    for (const e of runs(beat, exact)) out.push({ ...e, i, same: false });
  });
  return out.sort((a, b) => b.bars * (b.to - b.from) - a.bars * (a.to - a.from)).slice(0, most);
}
