import { register } from '../graph';
import { hashUnit, Rng } from '../rng';
import { C_MAJOR, chordAt, clamp, degreeToPitch, fitScale, loopHarmony, mod, NOTE_NAMES, pc, scalePcs, SCALES, snapPitch, stepInScale } from '../theory';
import type { Chord, Clip, Harmony, Hit, Note, Rhythm } from '../types';
import { at, beatsPerBar, bool, choice, finish, fitRhythm, float, int, node, out, pct, pitch, seed, text } from './kit';
import { keyParam, scaleParam } from './harmony';
import { accent, phraseRhythm, PLANS } from './rhythm';
import { stepParam } from './patterns';

const HOLD_C: Harmony = { chords: [{ ...C_MAJOR, d: 16 }], len: 16 };
const chordsIn = { type: 'harmony', label: 'Chords', optional: true } as const;
const rhythmIn = { type: 'rhythm', label: 'Rhythm', optional: true } as const;
const steady = (len: number, step: number): Rhythm => ({ len, hits: Array.from({ length: Math.max(1, Math.floor(len / step + 1e-6)) }, (_, i) => ({ t: i * step, d: step, v: accent(i * step, 4) * 0.85 })) });
const strongBeat = (t: number) => Math.abs(t - Math.round(t)) < 0.02 && Math.round(t) % 2 === 0;

/** Notes shared between a chord's pitch and scale at a position given as 0..1 of a range. */
function pitchFor(v: number, how: string, c: Chord, lo: number, hi: number): number {
  const pcs = scalePcs(c);
  switch (how) {
    case 'Scale steps':
      return degreeToPitch(snapPitch(lo, [c.key], true), c.scale, Math.round(v));
    case 'Chord notes':
      return degreeToPitch(snapPitch(lo, [c.tones[0]], true), c.tones.map((t) => mod(t - c.tones[0], 12)).sort((a, b) => a - b), Math.round(v));
    case 'Semitones':
      return Math.round(lo + v);
    case 'MIDI notes':
      return Math.round(v);
    default:
      return snapPitch(lo + clamp(v, 0, 1) * (hi - lo), pcs);
  }
}

register(
  node({
    type: 'playnumbers',
    cat: 'melody',
    name: 'Play numbers',
    blurb: 'The heart of it all: turns any numbers into notes that follow the chords.',
    help: 'Numbers between 0 and 1 become a height between the lowest and highest note. Whole numbers become steps up the scale. Plug in a rhythm to say when, and chords to say which notes fit.',
    words: 'numbers to notes melody convert map sonify',
    params: {
      how: choice('Read numbers as', 'Guess', ['Guess', 'Height', 'Scale steps', 'Chord notes', 'Semitones', 'MIDI notes']),
      lo: pitch('Lowest note', 60),
      hi: pitch('Highest note', 79),
      stick: pct('Stick to the chord', 0.5, { hint: '0 uses the whole scale. 100% only plays notes of the chord. In between, strong beats favour the chord.' }),
      each: choice('Use the numbers', 'One per note', ['One per note', 'Stretched over the piece', 'Start again every bar']),
      loud: pct('Loudness', 0.8),
      len: float('Total beats', 0, 0, 1024, { more: true, hint: '0 works it out from the chords and rhythm.' }),
      step: stepParam(0.5, 'Step (without a rhythm)'),
      gate: pct('Note length', 0.95, { more: true }),
      join: bool('Join repeated notes', false, { more: true }),
    },
    inputs: { x: { type: 'numbers', label: 'Numbers' }, r: rhythmIn, h: chordsIn, v: { type: 'numbers', label: 'Loudness', optional: true } },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { x, r, h, v } }) => {
      const xs = x as number[];
      const len = p.len || h?.len || r?.len || xs.length * p.step;
      const H = loopHarmony(h ?? HOLD_C, len);
      const R = r ? fitRhythm(r, len) : steady(len, p.step);
      const lo = Math.min(p.lo, p.hi);
      const hi = Math.max(p.lo, p.hi);
      let how = p.how as string;
      let vals = xs;
      if (how === 'Guess') {
        if (xs.every((q) => q >= 0 && q <= 1) && (!xs.every(Number.isInteger) || xs.length < 2)) how = 'Height';
        else if (xs.every(Number.isInteger) && Math.max(...xs) - Math.min(...xs) < 36) how = 'Scale steps';
        else {
          how = 'Height';
          const a = Math.min(...xs);
          const b = Math.max(...xs);
          vals = xs.map((q) => (b > a ? (q - a) / (b - a) : 0.5));
        }
      } else if (how === 'Height' && xs.some((q) => q < 0 || q > 1)) {
        const a = Math.min(...xs);
        const b = Math.max(...xs);
        vals = xs.map((q) => (b > a ? (q - a) / (b - a) : 0.5));
      }
      const notes: Note[] = [];
      let bar = -1;
      let inBar = 0;
      R.hits.forEach((hit, i) => {
        const b = Math.floor(hit.t / 4 + 1e-6);
        if (b !== bar) [bar, inBar] = [b, 0];
        const k = p.each === 'One per note' ? i : p.each === 'Start again every bar' ? inBar++ : Math.min(vals.length - 1, Math.floor((hit.t / len) * vals.length));
        const c = chordAt(H, hit.t);
        let q = pitchFor(at(vals, k), how, c, lo, hi);
        // Accents want chord tones first: at half strength only strong beats are pulled in.
        if (how !== 'MIDI notes' && how !== 'Semitones') {
          const need = strongBeat(hit.t) ? 0.75 : Math.abs(hit.t % 1) < 0.02 ? 0.4 : 0;
          if (p.stick + need >= 1 && p.stick > 0) q = snapPitch(q, c.tones);
          while (q > hi && q - 12 >= lo) q -= 12;
          while (q < lo && q + 12 <= hi) q += 12;
        }
        if (q < 0 || q > 127) return;
        const vel = clamp(p.loud * (v?.length ? 0.25 + 0.75 * clamp(at(v as number[], i), 0, 1) : 0.3 + 0.82 * hit.v), 0.02, 1);
        const last = notes[notes.length - 1];
        if (p.join && last && last.p === q && Math.abs(last.t + last.d / p.gate - hit.t) < 0.02) last.d = (hit.t + hit.d - last.t) * p.gate;
        else notes.push({ t: hit.t, d: Math.max(0.04, hit.d * p.gate), p: q, v: vel });
      });
      return { out: finish(notes, len) };
    },
  }),
  node({
    type: 'melody',
    cat: 'melody',
    name: 'Melody maker',
    blurb: 'Writes a tune: short ideas that repeat, answer each other and come to rest.',
    help: 'It invents a small idea, then repeats and bends it to follow the chords, and ends phrases on a restful note. This is close to how CG Music works.',
    words: 'motif tune cgmusic compose phrase theme lead',
    params: {
      seed: seed(),
      centre: pitch('Around', 72),
      range: int('Range', 14, 5, 36, { unit: 'semitones' }),
      busy: pct('Busy', 0.5),
      sync: pct('Off-beat', 0.25),
      leaps: pct('Leaps', 0.3),
      repeat: pct('Repetition', 0.7),
      rests: pct('Rests', 0.08),
      plan: choice('Bar plan', 'AABA', PLANS),
      shape: choice('Phrase shape', 'Arch', ['Arch', 'Rising', 'Falling', 'Valley', 'Wandering']),
      bars: int('Bars (without chords)', 8, 1, 128, { more: true }),
      loud: pct('Loudness', 0.85, { more: true }),
      beatsPerBar,
    },
    inputs: { h: chordsIn, r: rhythmIn, curve: { type: 'numbers', label: 'Shape', optional: true, hint: 'Numbers that draw the overall rise and fall.' } },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { h, r, curve } }) => ({ out: writeMelody(p, h, r, curve) }),
  }),
  node({
    type: 'arp',
    cat: 'melody',
    name: 'Arpeggio',
    blurb: 'Plays chord notes one at a time, up, down or in a pattern.',
    words: 'arpeggiator broken chord sequence alberti',
    params: {
      dir: choice('Direction', 'Up', ['Up', 'Down', 'Up and down', 'Inside out', 'Alberti', 'Random', 'By numbers']),
      seed: seed('Seed', 1, { when: (p) => p.dir === 'Random' }),
      lo: pitch('Lowest note', 60),
      size: int('Notes in the pattern', 6, 2, 24),
      step: stepParam(0.25, 'Step'),
      gate: float('Note length', 1, 0.1, 8),
      restart: bool('Restart on each chord', true),
      loud: pct('Loudness', 0.65),
      len: float('Total beats', 0, 0, 1024, { more: true, hint: '0 uses the length of the chords.' }),
    },
    inputs: { h: { type: 'harmony', label: 'Chords' }, r: rhythmIn, x: { type: 'numbers', label: 'Order', optional: true } },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { h, r, x } }) => {
      const len = p.len || h.len;
      const H = loopHarmony(h, len);
      const R = r ? fitRhythm(r, len) : steady(len, p.step);
      const g = new Rng(p.seed, 501);
      const notes: Note[] = [];
      let k = 0;
      let cur: Chord | null = null;
      for (const hit of R.hits) {
        const c = chordAt(H, hit.t);
        if (c !== cur && (p.restart || !cur)) k = 0;
        cur = c;
        const ladder: number[] = [];
        for (let q = Math.round(p.lo); ladder.length < p.size && q < 120; q++) if (c.tones.includes(pc(q))) ladder.push(q);
        const n = ladder.length;
        let i = 0;
        if (x?.length) {
          const v = at(x as number[], k);
          i = Number.isInteger(v) ? mod(v, n) : Math.floor(clamp(v, 0, 0.9999) * n);
        } else if (p.dir === 'Down') i = n - 1 - (k % n);
        else if (p.dir === 'Up and down') {
          const m = Math.max(1, 2 * n - 2);
          i = k % m < n ? k % m : m - (k % m);
        } else if (p.dir === 'Inside out') i = clamp((n >> 1) + ((k % n) % 2 ? 1 : -1) * Math.ceil((k % n) / 2), 0, n - 1);
        else if (p.dir === 'Alberti') i = [0, 2, 1, 2][k % 4] % n;
        else if (p.dir === 'Random') i = g.int(0, n - 1);
        else i = k % n;
        k++;
        notes.push({ t: hit.t, d: Math.min(hit.d * p.gate, len - hit.t), p: ladder[i], v: clamp(p.loud * (0.35 + 0.78 * hit.v), 0.02, 1) });
      }
      return { out: finish(notes, len) };
    },
  }),
  node({
    type: 'bass',
    cat: 'melody',
    name: 'Bassline',
    blurb: 'A bass part that follows the chords, in many styles.',
    words: 'walking bass root fifth octave reggae disco low',
    params: {
      style: choice('Style', 'Rock eighths', ['Long notes', 'Root and fifth', 'Rock eighths', 'Octaves', 'Walking', 'Syncopated', 'Reggae', 'Follow the rhythm']),
      seed: seed(),
      lo: pitch('Lowest note', 33),
      fills: pct('Lead into next chord', 0.35),
      loud: pct('Loudness', 0.85),
      len: float('Total beats', 0, 0, 1024, { more: true, hint: '0 uses the length of the chords.' }),
    },
    inputs: { h: { type: 'harmony', label: 'Chords' }, r: rhythmIn },
    outputs: { out: out('notes', 'Notes') },
    run: ({ p, in: { h, r } }) => {
      const len = p.len || h.len;
      const H = loopHarmony(h, len);
      const g = new Rng(p.seed, 502);
      const notes: Note[] = [];
      const add = (t: number, d: number, q: number, v: number) => {
        if (t < len - 1e-6) notes.push({ t, d: Math.min(d, len - t), p: q, v: clamp(v * p.loud, 0.02, 1) });
      };
      const low = (x: number) => snapPitch(p.lo, [x], true);
      const R = r ? fitRhythm(r, len) : p.style === 'Follow the rhythm' ? steady(len, 1) : null;
      const style = R ? 'Follow the rhythm' : p.style;
      const sync = [0, 0.75, 1.5, 2, 2.75, 3.5].filter((_, i) => i === 0 || g.chance(0.7));
      let last = low(H.chords[0].bass);
      H.chords.forEach((c, ci) => {
        const next = H.chords[(ci + 1) % H.chords.length];
        const root = low(c.bass);
        const fifth = root + mod((c.tones[2] ?? pc(root + 7)) - pc(root), 12) || root + 7;
        const target = low(next.bass);
        const end = c.t + c.d;
        const fill = c.d >= 2 && g.chance(p.fills) && target !== root;
        const cut = fill && style !== 'Walking' ? end - (style === 'Long notes' ? 1 : 0.5) : end;
        const within = (o: number) => c.t + o < cut - 1e-6;
        switch (style) {
          case 'Long notes':
            add(c.t, cut - c.t, root, 0.9);
            break;
          case 'Root and fifth':
            for (let o = 0; within(o); o += 2) add(c.t + o, Math.min(1.8, cut - c.t - o), (o / 2) % 2 ? fifth : root, o ? 0.8 : 0.95);
            break;
          case 'Octaves':
            for (let o = 0, k = 0; within(o); o += 0.5, k++) add(c.t + o, 0.42, k % 2 ? root + 12 : root, k % 2 ? 0.7 : 0.9);
            break;
          case 'Syncopated':
            for (let o = 0; within(o); o += 4)
              sync.forEach((s, i) => {
                if (within(o + s)) add(c.t + o + s, Math.min((sync[i + 1] ?? 4) - s, cut - c.t - o - s) * 0.85, i === 0 ? root : g.weighted([[root, 4], [root + 12, 1.4], [fifth, 1.6]]), i ? 0.78 : 0.95);
              });
            break;
          case 'Reggae':
            for (let o = 0; within(o); o += 4)
              for (const [s, d, q] of [[0.5, 0.45, root], [1, 0.9, root], [2.5, 0.45, fifth], [3, 0.8, root]] as const) if (within(o + s)) add(c.t + o + s, d, q, 0.85);
            break;
          case 'Walking': {
            let q = ci === 0 ? root : snapPitch(last, [c.bass]);
            if (q < p.lo) q += 12;
            if (q > p.lo + 19) q -= 12;
            const n = Math.max(1, Math.round(c.d));
            for (let i = 0; i < n; i++) {
              add(c.t + i, 0.92, q, i % 2 ? 0.76 : 0.88);
              last = q;
              const goal = snapPitch(q, [next.bass]);
              if (i === n - 2) q = goal + (g.chance(0.5) ? 1 : -1) * (g.chance(0.55) ? 1 : 2);
              else {
                const dir = Math.sign(goal - q) || (g.chance(0.5) ? 1 : -1);
                q = g.chance(0.45) ? snapPitch(q + dir * 4, c.tones) : stepInScale(q, c, g.chance(0.8) ? dir : -dir);
                if (q === last) q = stepInScale(q, c, dir);
              }
              if (q < p.lo - 1) q += 12;
              if (q > p.lo + 22) q -= 12;
            }
            break;
          }
          case 'Follow the rhythm': {
            let first = true;
            for (const x of R!.hits) {
              if (x.t < c.t - 1e-6 || x.t >= c.t + c.d - 1e-6) continue;
              add(x.t, Math.min(x.d, end - x.t) * 0.92, first ? root : g.weighted([[root, 5], [fifth, 1.6], [root + 12, 1.2]]), 0.4 + 0.6 * x.v);
              first = false;
            }
            return;
          }
          default:
            for (let o = 0, k = 0; within(o); o += 0.5, k++) add(c.t + o, 0.45, root, k % 4 === 0 ? 0.95 : k % 2 ? 0.7 : 0.8);
        }
        if (fill && style !== 'Walking') {
          const from = style === 'Long notes' ? 1 : 0.5;
          const near = snapPitch(root, [next.bass]);
          add(end - from, from * 0.9, stepInScale(near, next, near >= root ? -1 : 1), 0.75);
        }
      });
      return { out: finish(notes, len) };
    },
  }),
  node({
    type: 'bells',
    cat: 'melody',
    name: 'Bell voice',
    blurb: 'Shadows a melody with the nearest chord note. Calm and glassy.',
    help: 'This is Arvo Pärt’s tintinnabuli technique: one voice sings, the other only ever plays notes of the chord.',
    words: 'tintinnabuli part arvo shadow',
    params: { where: choice('Position', 'Below', ['Above', 'Below', 'Taking turns']), rank: int('Distance', 1, 1, 4, { hint: '1 is the nearest chord note, 2 the one after that.' }), octave: int('Octave shift', 0, -3, 3), loud: pct('Loudness', 0.7) },
    inputs: { notes: { type: 'notes', label: 'Melody' }, h: chordsIn },
    outputs: { out: out('notes', 'Bells') },
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const H = loopHarmony(h ?? HOLD_C, c.len);
      return {
        out: finish(
          c.notes.map((n, i) => {
            const tones = chordAt(H, n.t).tones;
            const dir = p.where === 'Above' || (p.where === 'Taking turns' && i % 2) ? 1 : -1;
            let q = n.p;
            for (let k = 0; k < p.rank; k++) {
              do q += dir;
              while (!tones.includes(pc(q)));
            }
            return { t: n.t, d: n.d, p: clamp(q + 12 * p.octave, 0, 127), v: n.v * p.loud };
          }),
          c.len,
        ),
      };
    },
  }),
  node({
    type: 'counter',
    cat: 'melody',
    name: 'Second voice',
    blurb: 'Writes a partner for a melody that moves when it rests and avoids clashes.',
    words: 'counterpoint harmony descant thirds sixths second',
    params: { seed: seed(), style: choice('Style', 'Independent', ['Independent', 'Thirds and sixths', 'Slow notes']), gap: int('Distance', -9, -24, 24, { unit: 'semitones' }), loud: pct('Loudness', 0.7) },
    inputs: { notes: { type: 'notes', label: 'Melody' }, h: chordsIn },
    outputs: { out: out('notes', 'Second voice') },
    run: ({ p, in: { notes, h } }) => {
      const c = notes as Clip;
      const H = loopHarmony(h ?? HOLD_C, c.len);
      const g = new Rng(p.seed, 503);
      const sounding = (t: number) => c.notes.filter((n) => n.t <= t + 1e-6 && n.t + n.d > t + 1e-6);
      const res: Note[] = [];
      if (p.style === 'Thirds and sixths') {
        const dir = p.gap < 0 ? -1 : 1;
        for (const n of c.notes) {
          const ch = chordAt(H, n.t);
          let q = stepInScale(n.p, ch, dir * 2);
          if (strongBeat(n.t) && !ch.tones.includes(pc(q))) q = stepInScale(n.p, ch, dir * 5);
          res.push({ ...n, i: undefined, p: clamp(q + (Math.abs(p.gap) > 12 ? 12 * dir : 0), 0, 127), v: n.v * p.loud });
        }
        return { out: finish(res.map(({ i: _, ...n }) => n), c.len) };
      }
      const mean = c.notes.reduce((a, n) => a + n.p, 0) / (c.notes.length || 1);
      let q = snapPitch(mean + p.gap, chordAt(H, 0).tones);
      const onset = (t: number) => c.notes.some((n) => Math.abs(n.t - t) < 0.02);
      let t = 0;
      let prevTop = mean;
      while (t < c.len - 1e-6) {
        const d = p.style === 'Slow notes' ? 2 : onset(t + 0.5) && g.chance(0.7) ? 1 : g.chance(0.65) ? 0.5 : 1;
        const top = sounding(t)[0]?.p;
        const ch = chordAt(H, t);
        const strong = Math.abs(t % 1) < 0.02;
        const pcs = strong || p.style === 'Slow notes' ? ch.tones : scalePcs(ch);
        let best = q;
        let cost = Infinity;
        for (let x = q - 9; x <= q + 9; x++) {
          if (!pcs.includes(pc(x))) continue;
          const iv = top === undefined ? 4 : mod(Math.abs(top - x), 12);
          let k = Math.abs(x - q) * 0.5 + (x === q ? 1.6 : 0) + Math.abs(x - mean - p.gap) * 0.25 + g.next() * 1.4;
          k += [2.5, 7, 4, 0, 0, 2, 5, 1.2, 0, 0, 3, 6][iv];
          if (top !== undefined && Math.sign(top - prevTop) === Math.sign(x - q) && x !== q) k += 0.9;
          if (top !== undefined && (p.gap < 0 ? x >= top : x <= top)) k += 6;
          if (k < cost) [cost, best] = [k, x];
        }
        q = clamp(best, 0, 127);
        if (top !== undefined) prevTop = top;
        res.push({ t, d: Math.min(d * 0.96, c.len - t), p: q, v: p.loud * accent(t, 4) * 0.8 });
        t += d;
      }
      return { out: finish(res, c.len) };
    },
  }),
  node({
    type: 'tonerow',
    cat: 'melody',
    name: 'Tone row',
    blurb: 'All twelve notes in a shuffled order, then turned backwards and upside down.',
    words: 'serial dodecaphonic schoenberg twelve atonal retrograde inversion',
    params: { seed: seed(), size: int('Notes in the row', 12, 3, 12), forms: text('Forms', 'P I R RI', { hint: 'P plain, I upside down, R backwards, RI both. Add a number to move it: P5.' }) },
    inputs: {},
    outputs: { out: out('numbers', 'Semitones') },
    run: ({ p }) => {
      const row = new Rng(p.seed, 504).shuffle(Array.from({ length: 12 }, (_, i) => i)).slice(0, p.size);
      const res: number[] = [];
      for (const m of String(p.forms).toUpperCase().matchAll(/(RI|R|I|P)(\d*)/g)) {
        const inv = m[1].includes('I');
        const f = row.map((x) => mod((inv ? 2 * row[0] - x : x) + Number(m[2] || 0), 12));
        res.push(...(m[1].startsWith('R') ? f.reverse() : f));
      }
      return { out: res.length ? res : row };
    },
  }),
  node({
    type: 'scalerun',
    cat: 'melody',
    name: 'Scale and drone',
    blurb: 'Holds one key still, so you can improvise over a single mood.',
    words: 'scale key mode pentatonic drone modal static',
    params: { key: keyParam(9), scale: scaleParam('Minor'), len: float('Beats', 16, 1, 1024, { step: 1 }), chord: choice('Chord', 'Triad', ['Triad', 'Seventh', 'Power', 'Whole scale']) },
    inputs: {},
    outputs: { h: out('harmony', 'Chords'), key: out('number', 'Key note') },
    run: ({ p }) => {
      const scale = SCALES[p.scale];
      const idx = p.chord === 'Whole scale' ? scale.map((_, i) => i) : p.chord === 'Seventh' ? [0, 2, 4, 6] : [0, 2, 4];
      const tones = p.chord === 'Power' ? [p.key, pc(p.key + 7)] : [...new Set(idx.map((i) => pc(degreeToPitch(p.key, scale, i))))];
      return { h: { len: p.len, chords: [{ t: 0, d: p.len, key: p.key, scale: fitScale(scale, tones.map((x) => mod(x - p.key, 12))), tones, bass: p.key, label: `${NOTE_NAMES[p.key]}` }] }, key: 60 + p.key };
    },
  }),
  node({
    type: 'drawnotes',
    cat: 'melody',
    name: 'Draw notes',
    blurb: 'A small piano roll for when you want exactly these notes.',
    help: 'You can also open a MIDI file here and let the rest of the graph play with it.',
    words: 'midi import roll piano manual write pencil file',
    params: { clip: { kind: 'notes', label: 'Notes', def: { len: 8, notes: [[0, 1, 60], [1, 1, 64], [2, 1, 67], [3, 1, 72], [4, 2, 69], [6, 2, 67]].map(([t, d, p]) => ({ t, d, p, v: 0.75 })) } } },
    inputs: {},
    outputs: { out: out('notes', 'Notes') },
    run: ({ p }) => {
      const c = p.clip as Clip;
      return { out: { ...c, notes: c.notes.slice().sort((a, b) => a.t - b.t) } };
    },
  }),
);

function writeMelody(p: Record<string, any>, h?: Harmony, r?: Rhythm, curve?: number[]): Clip {
  const bpb = p.beatsPerBar as number;
  const len = h?.len ?? r?.len ?? p.bars * bpb;
  const H = loopHarmony(h ?? { chords: [{ ...C_MAJOR, d: len }], len }, len);
  const g = new Rng(p.seed, 505);
  const bars = Math.max(1, Math.ceil(len / bpb - 1e-6));
  const phraseBars = bars >= 8 ? 4 : bars;
  const R = r ? fitRhythm(r, len) : phraseRhythm(new Rng(p.seed, 506), phraseBars, bpb, p.busy, p.sync, p.rests, p.plan);
  const rhythm = r ? R : fitRhythm(R, bars * bpb);
  const lo = p.centre - p.range / 2;
  const hi = p.centre + p.range / 2;
  const seedOf = (k: number) => new Rng(p.seed, 600 + k);

  // A motif is a list of scale steps relative to its first note. The plan's letters share motifs.
  const motif = (id: number): number[] => {
    const m = seedOf(id);
    const steps = [0];
    let dir = m.chance(0.5) ? 1 : -1;
    for (let i = 1; i < 24; i++) {
      if (m.chance(0.35)) dir = -dir;
      const s = m.chance(p.leaps * 0.7) ? m.int(2, 4) : m.chance(0.12) ? 0 : 1;
      steps.push(steps[i - 1] + dir * s);
      if (Math.abs(steps[i]) > 5) dir = -Math.sign(steps[i]);
    }
    return steps;
  };
  const motifs = new Map<string, number[]>();
  const getMotif = (letter: string, k: number) => {
    const key = g.chance(p.repeat) ? letter : `${letter}${k}`;
    let m = motifs.get(key);
    if (!m) motifs.set(key, (m = motif(key.length > 1 ? 100 + k : letter.charCodeAt(0))));
    return m;
  };
  const shape = (u: number, phrase: number): number => {
    if (curve?.length) {
      const x = clamp(u, 0, 0.9999) * curve.length;
      const a = curve[Math.floor(x)];
      const b = curve[Math.min(curve.length - 1, Math.floor(x) + 1)];
      const v = a + (b - a) * (x % 1);
      return clamp(v >= 0 && v <= 1 ? v : hashUnit(v), 0, 1);
    }
    switch (p.shape) {
      case 'Rising':
        return 0.2 + 0.65 * u;
      case 'Falling':
        return 0.85 - 0.65 * u;
      case 'Valley':
        return 0.75 - 0.5 * Math.sin(Math.PI * u);
      case 'Wandering':
        return 0.5 + 0.32 * Math.sin(2 * Math.PI * (u * 1.3 + hashUnit(p.seed + phrase)));
      default:
        return 0.3 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.08));
    }
  };

  const notes: Note[] = [];
  let prev = snapPitch(lo + shape(0, 0) * (hi - lo), chordAt(H, 0).tones);
  for (let b = 0; b < bars; b++) {
    const inPhrase = b % phraseBars;
    const phrase = Math.floor(b / phraseBars);
    const letter = p.plan[inPhrase % p.plan.length];
    const m = getMotif(letter, b);
    const hits = rhythm.hits.filter((x) => x.t >= b * bpb - 1e-6 && x.t < (b + 1) * bpb - 1e-6 && x.t < len - 1e-6);
    if (!hits.length) continue;
    const u = curve?.length ? (b * bpb) / len : phraseBars > 1 ? inPhrase / (phraseBars - 1) : 0.5;
    const c0 = chordAt(H, hits[0].t);
    const want = lo + shape(u, phrase) * (hi - lo);
    // Start each bar on the chord tone nearest both the curve and where the last bar ended.
    const start = snapPitch(want * 0.55 + prev * 0.45, c0.tones);
    const endsPhrase = inPhrase === phraseBars - 1;
    const endsPiece = b === bars - 1;
    hits.forEach((x: Hit, i) => {
      const c = chordAt(H, x.t);
      let q = i === 0 ? start : stepInScale(start, c, m[i % m.length]);
      if (strongBeat(x.t - b * bpb) || x.d >= 1.5) q = snapPitch(q, c.tones, m[i % m.length] > 0);
      // Weak notes that jump away and are not chord tones sound like mistakes.
      if (Math.abs(q - prev) > 4 && !c.tones.includes(pc(q))) q = snapPitch(q, c.tones);
      if (i === hits.length - 1 && (endsPhrase || endsPiece)) q = snapPitch(prev + (q - prev) * 0.4, endsPiece || c.tones.includes(c.key) ? [c.tones.includes(c.key) ? c.key : c.tones[0]] : c.tones);
      while (q > hi + 2) q -= 12;
      while (q < lo - 2) q += 12;
      q = clamp(Math.round(q), 0, 127);
      const swell = 0.88 + 0.16 * ((q - lo) / (hi - lo || 1));
      notes.push({ t: x.t, d: Math.max(0.08, Math.min(x.d, len - x.t) * (x.d >= 1 ? 0.95 : 0.9)), p: q, v: clamp((0.32 + 0.76 * x.v) * swell * p.loud, 0.05, 1) });
      prev = q;
    });
  }
  return finish(notes, len);
}
