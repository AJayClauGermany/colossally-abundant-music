/** How the things in a song relate: which bars return, who plays with whom, how the tune sits on its chords. */
import { family } from './compare';
import { echoes } from './echoes';
import { rolesOf } from './songs';
import { chordAt, chordName, mod, noteName } from './theory';
import type { Chord, Note, Song } from './types';

export interface Insight {
  id: 'returns' | 'tune' | 'against' | 'together' | 'full' | 'chords';
  title: string;
  /** Short enough to read at a glance, such as “61%” */ value: string;
  /** For comparing with the song as it was */ x: number;
  text: string;
  /** The moment that shows it best, in beats */ at?: number;
  /** The picture that shows it best */ look: string;
  /** What it means */ why: string;
  /** What to do about it in the nodes */ change: string;
}
/** A moment as people say it: the time, and the section it falls in. */
export type Say = (beat: number) => string;

const pct = (x: number) => `${Math.round(100 * x)}%`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// ------------------------------------------------------------------ who plays with whom

export interface Player {
  name: string;
  /** Position in the song’s track list, for its colour */ track: number;
  notes: Note[];
  /** Share of all notes */ share: number;
  /** Share of the bars it plays in */ on: number;
  drums: boolean;
}
export interface Pair {
  a: number;
  b: number;
  /** How often the one with fewer notes starts together with the other, 0..1 */ together: number;
  /** Of the times both move, how often they move the same way and opposite ways */ same: number;
  apart: number;
  /** How often one is silent while the other plays, among the bars where either does */ turns: number;
  /** Start of the bar where they meet most */ at: number;
}
const slot = (t: number) => Math.round(t * 12);

export function players(song: Song): Player[] {
  const all = song.tracks.reduce((a, t) => a + t.notes.length, 0) || 1;
  const bar = song.timing.beatsPerBar || 4;
  const bars = Math.max(1, Math.ceil(song.len / bar - 1e-6));
  const by = new Map<string, Player>();
  song.tracks.forEach((t, track) => {
    const name = family(t);
    const p = by.get(name) ?? { name, track, notes: [], share: 0, on: 0, drums: !!t.drums };
    p.notes.push(...t.notes);
    by.set(name, p);
  });
  return [...by.values()].map((p) => ({ ...p, notes: p.notes.sort((a, b) => a.t - b.t || b.p - a.p), share: p.notes.length / all, on: new Set(p.notes.map((n) => Math.floor(n.t / bar + 1e-6))).size / bars }));
}
/** The highest note at every moment something starts. */
function line(notes: Note[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const n of notes) m.set(slot(n.t), Math.max(m.get(slot(n.t)) ?? 0, n.p));
  return m;
}
export function pairs(song: Song, ps = players(song)): Pair[] {
  const bar = song.timing.beatsPerBar || 4;
  const lines = ps.map((p) => line(p.notes));
  const bars = ps.map((p) => new Set(p.notes.map((n) => Math.floor(n.t / bar + 1e-6))));
  const out: Pair[] = [];
  for (let a = 0; a < ps.length; a++)
    for (let b = a + 1; b < ps.length; b++) {
      const [few, many] = lines[a].size <= lines[b].size ? [lines[a], lines[b]] : [lines[b], lines[a]];
      const meet = [...few.keys()].filter((t) => many.has(t));
      const count = new Map<number, number>();
      for (const t of meet) count.set(Math.floor(t / 12 / bar + 1e-6), (count.get(Math.floor(t / 12 / bar + 1e-6)) ?? 0) + 1);
      let same = 0;
      let apart = 0;
      let moves = 0;
      if (!ps[a].drums && !ps[b].drums) {
        for (let i = 1; i < meet.length; i++) {
          if (meet[i] - meet[i - 1] > 12 * bar) continue;
          const x = Math.sign(few.get(meet[i])! - few.get(meet[i - 1])!);
          const y = Math.sign(many.get(meet[i])! - many.get(meet[i - 1])!);
          if (!x || !y) continue;
          moves++;
          if (x === y) same++;
          else apart++;
        }
      }
      const either = new Set([...bars[a], ...bars[b]]);
      const both = [...bars[a]].filter((x) => bars[b].has(x)).length;
      out.push({ a, b, together: few.size ? meet.length / few.size : 0, same: moves > 5 ? same / moves : 0, apart: moves > 5 ? apart / moves : 0, turns: either.size ? 1 - both / either.size : 0, at: ([...count].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0] ?? 0) * bar });
    }
  return out;
}

// ------------------------------------------------------------------ which stretches are alike

export interface Likeness {
  /** Cells along one side, and beats in one cell */ n: number;
  size: number;
  /** n × n: how many of the notes are the same, 0..1 */ notes: Float32Array;
  /** n × n: how much of the time the chords are the same, 0..1 */ chords: Float32Array;
}
/** Compares every stretch of the song with every other. A stretch is a bar, or a few in a long song. */
export function likeness(song: Song, most = 132): Likeness {
  const bar = song.timing.beatsPerBar || 4;
  const bars = Math.max(1, Math.ceil(song.len / bar - 1e-6));
  const size = bar * Math.max(1, Math.ceil(bars / most));
  const n = Math.max(1, Math.ceil(song.len / size - 1e-6));
  const cells = Array.from({ length: n }, () => new Set<number>());
  for (const t of song.tracks) if (!t.drums) for (const x of t.notes) {
    const c = Math.floor(x.t / size + 1e-6);
    if (c < n) cells[c].add(slot(x.t - c * size) * 128 + x.p);
  }
  // Without tuned notes there is still rhythm to compare.
  if (cells.every((c) => !c.size)) for (const t of song.tracks) for (const x of t.notes) cells[Math.floor(x.t / size + 1e-6)]?.add(slot(x.t % size) * 128 + x.p);
  const h = song.harmony?.chords.length ? song.harmony : null;
  const STEPS = 4;
  const names = cells.map((_, c) => (h ? Array.from({ length: STEPS }, (_, k) => [...chordAt(h, (c + (k + 0.5) / STEPS) * size).tones].sort((a, b) => a - b).join()) : []));
  const notes = new Float32Array(n * n);
  const chords = new Float32Array(n * n);
  for (let a = 0; a < n; a++)
    for (let b = a; b < n; b++) {
      const [s, l] = cells[a].size <= cells[b].size ? [cells[a], cells[b]] : [cells[b], cells[a]];
      let hit = 0;
      for (const k of s) if (l.has(k)) hit++;
      const all = s.size + l.size - hit;
      notes[a * n + b] = notes[b * n + a] = all ? hit / all : 0;
      if (h) chords[a * n + b] = chords[b * n + a] = names[a].filter((x, k) => x === names[b][k]).length / STEPS;
    }
  return { n, size, notes, chords };
}

// ------------------------------------------------------------------ in words

const home = (chords: Chord[]) => {
  const by = new Map<number, number>();
  for (const c of chords) by.set(c.key, (by.get(c.key) ?? 0) + c.d);
  return [...by].sort((a, b) => b[1] - a[1])[0][0];
};
/** Steps apart on the ring of fifths, 0..6 */
const far = (a: number, b: number) => {
  const d = mod((a - b) * 7, 12);
  return Math.min(d, 12 - d);
};

export function insights(song: Song, say: Say): Insight[] {
  const out: Insight[] = [];
  const bar = song.timing.beatsPerBar || 4;
  const bars = Math.max(1, Math.ceil(song.len / bar - 1e-6));
  const total = song.tracks.reduce((a, t) => a + t.notes.length, 0);
  if (!total) return out;
  const roles = rolesOf({ len: song.len, voices: song.tracks, notes: song.tracks.flatMap((t, i) => t.notes.map((n) => ({ ...n, i }))) });
  const of = (r: string) => song.tracks.flatMap((t, i) => (roles[i] === r ? t.notes : [])).sort((a, b) => a.t - b.t);
  const tune = of('melody');
  const low = of('bass');

  // What comes back: the notes in bars that already happened, exactly so, in the same part.
  const tuned = song.tracks.filter((t) => !t.drums);
  if (tuned.length && bars > 3) {
    let again = 0;
    let all = 0;
    for (const t of tuned) {
      const rows = Array.from({ length: bars }, () => [] as string[]);
      for (const n of t.notes) rows[Math.min(bars - 1, Math.floor(n.t / bar + 1e-6))].push(`${Math.round((n.t % bar) * 24)}/${n.p}`);
      const seen = new Set<string>();
      for (const r of rows) {
        if (!r.length) continue;
        const k = r.sort().join(' ');
        all += r.length;
        if (seen.has(k)) again += r.length;
        seen.add(k);
      }
    }
    const e = echoes(song).filter((x) => x.same).sort((a, b) => b.bars - a.bars || a.from - b.from)[0];
    const x = again / (all || 1);
    out.push({
      id: 'returns', title: 'Comes back', value: pct(x), x, look: 'echoes', at: e ? e.to * bar : undefined,
      text: e ? `The longest return is ${e.bars === 1 ? 'a bar' : `${e.bars} bars`} of ${song.tracks[e.i].name}, from ${say(e.from * bar)}, again at ${say(e.to * bar)}.` : 'No bar is ever played twice. Every moment is new.',
      why: 'How many of the notes you have already heard, exactly so, earlier in the song. Repetition is what makes a tune stick. New music is what keeps you curious.',
      change: '“Repeat”, “Song order” and “Repetition” on a “Melody maker” bring more back. “Evolve” and “Mutate” bring less.',
    });
  }

  const h = song.harmony?.chords.length ? song.harmony : null;
  if (h && tune.length > 4) {
    let fits = 0;
    let all = 0;
    let rub: { n: Note; c: Chord; w: number } | null = null;
    for (const n of tune) {
      const c = chordAt(h, n.t);
      const d = Math.min(n.d, 4);
      all += d;
      if (c.tones.includes(mod(n.p, 12))) fits += d;
      else {
        // It pulls hardest when it is long, on the beat, and a half step away from a chord note.
        const close = c.tones.some((x) => [1, 11].includes(mod(n.p - x, 12)));
        const w = d * (Math.abs(n.t - Math.round(n.t)) < 0.02 ? 1.5 : 1) * (close ? 1.5 : 1);
        if (!rub || w > rub.w + 1e-6) rub = { n, c, w };
      }
    }
    const x = fits / all;
    out.push({
      id: 'tune', title: 'Tune sits on its chords', value: pct(x), x, look: 'wheel', at: rub?.n.t,
      text: rub ? `It leans hardest against them at ${say(rub.n.t)}: ${noteName(rub.n.p).replace(/-?\d+$/, '')} over ${chordName(rub.c)}.` : 'Every note belongs to the chord under it, so nothing ever pulls.',
      why: 'How much of the time the tune is on a note of the chord beneath it. Those notes feel at rest. The others want to move on, and that pull is what makes a melody go somewhere.',
      change: '“Fit notes to chords” raises it. “Decorate” lowers it. “Stick to the chord” on “Play numbers” goes either way.',
    });
  }
  if (tune.length > 8 && low.length > 8) {
    const t = line(tune);
    const ts = [...t.keys()].sort((a, b) => a - b);
    let same = 0;
    let apart = 0;
    let best = 0;
    let at = 0;
    const l = [...line(low)].sort((a, b) => a[0] - b[0]);
    // The tune’s height whenever the bass moves, so a slow bass still counts.
    let k = -1;
    const heights = l.map(([s]) => {
      while (k + 1 < ts.length && ts[k + 1] <= s + 1) k++;
      return k < 0 || s - ts[k] > 24 ? null : t.get(ts[k])!;
    });
    const run = new Map<number, number>();
    for (let i = 1; i < l.length; i++) {
      const a = heights[i - 1];
      const b = heights[i];
      const y = Math.sign(l[i][1] - l[i - 1][1]);
      if (a === null || b === null || a === b || !y || l[i][0] - l[i - 1][0] > 12 * bar) continue;
      if (Math.sign(b - a) === y) same++;
      else {
        apart++;
        const q = Math.floor(l[i][0] / 12 / bar / 2);
        run.set(q, (run.get(q) ?? 0) + 1);
        if (run.get(q)! > best) ((best = run.get(q)!), (at = q * 2 * bar));
      }
    }
    if (same + apart > 5) {
      const x = apart / (same + apart);
      out.push({
        id: 'against', title: 'Tune and bass pull apart', value: pct(x), x, look: 'together', at,
        text: x > 0.58 ? `When one goes up, the other mostly goes down. Hear it at ${say(at)}.` : x < 0.42 ? `They mostly rise and fall together. The clearest exception is at ${say(at)}.` : `Sometimes opposite ways, sometimes side by side. They part most at ${say(at)}.`,
        why: 'When both move, how often they go opposite ways. Moving apart sounds wide and independent. Moving together sounds like one big voice.',
        change: '“Flip and stretch” turns either one upside down. “Second voice” writes a line that answers another.',
      });
    }
  }

  const ps = players(song);
  if (ps.length > 1) {
    const known = pairs(song, ps).filter((p) => ps[p.a].notes.length > 7 && ps[p.b].notes.length > 7);
    const tight = [...known].sort((a, b) => b.together - a.together)[0];
    const loose = [...known].filter((p) => p !== tight).sort((a, b) => a.together - b.together)[0];
    if (tight) {
      const [few, many] = ps[tight.a].notes.length <= ps[tight.b].notes.length ? [tight.a, tight.b] : [tight.b, tight.a];
      out.push({
        id: 'together', title: 'Tightest pair', value: pct(tight.together), x: tight.together, look: 'together', at: tight.at,
        text: `${ps[few].name} starts its notes together with ${ps[many].name} that often.${loose ? ` ${ps[loose.a].name} and ${ps[loose.b].name} go their own ways, meeting ${pct(loose.together)} of the time.` : ''}`,
        why: 'How often two parts start a note at the same moment. Parts that lock together make a groove. Parts that avoid each other make a conversation.',
        change: 'Give two parts the same rhythm to lock them. “Gate” with “Only notes that miss it” sends one into the gaps of the other.',
      });
    }
  }

  // Where it is fullest: many parts, many notes, played hard.
  if (bars > 3) {
    const load = Array.from({ length: bars }, () => ({ n: 0, v: 0, who: new Set<string>() }));
    for (const t of song.tracks) for (const n of t.notes) {
      const b = load[Math.min(bars - 1, Math.floor(n.t / bar + 1e-6))];
      b.n++;
      b.v += n.v * t.vol;
      b.who.add(family(t));
    }
    const weight = load.map((b) => b.v * Math.sqrt(b.who.size));
    const top = weight.indexOf(Math.max(...weight));
    const playing = weight.map((w, i) => [w, i] as const).filter(([w, i]) => w > 0 && i < bars - 1);
    const calm = playing.sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]?.[1] ?? top;
    const x = weight.reduce((a, b) => a + b, 0) / bars / (weight[top] || 1);
    out.push({
      id: 'full', title: 'Fullest moment', value: say(top * bar).split(',')[0], x, look: 'hills', at: top * bar,
      text: `${load[top].who.size === 1 ? 'One part plays' : `${load[top].who.size} parts play`} ${load[top].n} notes in that bar${say(top * bar).includes(',') ? ` of ${say(top * bar).split(', ')[1]}` : ''}. The barest is at ${say(calm * bar)}, with ${load[calm].n}.`,
      why: 'Songs breathe: they fill up and thin out. The distance between the barest and the fullest bar is what makes the big moments feel big.',
      change: '“Arranger” decides who plays when. “Thin out” and “Shape loudness” make room before a big moment.',
    });
  }

  if (h) {
    const chords = h.chords;
    const key = home(chords);
    const by = new Map<string, { c: Chord; d: number; n: number }>();
    for (const c of chords) {
      const k = chordName(c).replace(/\/.*/, '');
      const e = by.get(k);
      if (e) ((e.d += c.d), e.n++);
      else by.set(k, { c, d: c.d, n: 1 });
    }
    const all = [...by.entries()].sort((a, b) => b[1].d - a[1].d);
    const sum = chords.reduce((a, c) => a + c.d, 0) || 1;
    // Surprising: far from home, and rare.
    const odd = (e: { c: Chord; d: number }) => (far(e.c.tones[0], key) + 2 * e.c.tones.filter((x) => !e.c.scale.some((s) => mod(s + key, 12) === x)).length) * (1 - e.d / sum) ** 4;
    const star = all.length > 2 ? all.slice(1).sort((a, b) => odd(b[1]) - odd(a[1]))[0] : undefined;
    out.push({
      id: 'chords', title: all.length === 1 ? 'A single chord' : 'Different chords', value: String(all.length), x: all.length, look: 'wheel', at: star?.[1].c.t,
      text: `${all.length === 1 ? `It stays on ${all[0][0]} from start to end.` : `Mostly ${list(all.slice(0, 2).map((e) => e[0]))}.`}${star ? ` The biggest surprise is ${star[0]} at ${say(star[1].c.t)}${star[1].n === 1 ? ', heard only once' : ''}.` : ''}`,
      why: 'A few chords that keep returning feel like home. One that is rare, or far away on the chord wheel, is a surprise.',
      change: 'Raise “Adventure” on “Chord maker”, or put “Recolour chords” after any progression.',
    });
  }
  return out;
}
