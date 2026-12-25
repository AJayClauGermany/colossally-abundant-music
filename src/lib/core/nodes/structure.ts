import { register } from '../graph';
import { Rng } from '../rng';
import { clamp, mod } from '../theory';
import type { Clip, Grid, Section, Timing } from '../types';
import { bool, choice, finish, fitClip, float, int, mergeClips, node, out, pct, seed, text } from './kit';

const clipIn = (label: string, optional = true) => ({ type: 'notes', label, optional }) as const;
const LETTERS = 'abcdef';

register(
  node({
    type: 'loop',
    cat: 'structure',
    name: 'Repeat',
    blurb: 'Loops a part a number of times, or until it fills a length.',
    words: 'loop times extend length fill',
    params: { times: int('Times', 4, 1, 128), len: float('Or fill (beats)', 0, 0, 4096, { hint: '0 uses the number of times.' }), up: int('Move up each time', 0, -12, 12, { unit: 'semitones' }) },
    inputs: { notes: clipIn('Notes', false) },
    outputs: { out: out('notes', 'Notes') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const r = fitClip(c, p.len > 0 ? p.len : c.len * p.times);
      if (!p.up) return { out: r };
      return { out: { ...r, notes: r.notes.map((n) => (c.voices?.[n.i ?? 0]?.drums ? n : { ...n, p: clamp(n.p + p.up * Math.floor(n.t / c.len + 1e-6), 0, 127) })) } };
    },
  }),
  node({
    type: 'slice',
    cat: 'structure',
    name: 'Cut out',
    blurb: 'Keeps one stretch of a part, or slides it later.',
    words: 'slice trim crop window offset delay start section',
    params: { from: float('From beat', 0, 0, 4096, { step: 1 }), len: float('Beats to keep', 8, 0.25, 4096, { step: 1 }), wait: float('Silence before', 0, 0, 4096, { step: 1 }) },
    inputs: { notes: clipIn('Notes', false) },
    outputs: { out: out('notes', 'Notes') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const end = p.from + p.len;
      return { out: finish(c.notes.filter((n) => n.t >= p.from - 1e-6 && n.t < end - 1e-6).map((n) => ({ ...n, t: n.t - p.from + p.wait, d: Math.min(n.d, end - n.t) })), p.len + p.wait, c.voices) };
    },
  }),
  node({
    type: 'chain',
    cat: 'structure',
    name: 'Song order',
    blurb: 'Plays parts one after another, in an order you spell out.',
    help: 'Give each input a section of music, then type the order. ABACAB is verse, chorus, verse, bridge, verse, chorus. A dash is a rest as long as A.',
    words: 'sequence arrange form verse chorus bridge concatenate sections aaba',
    params: { plan: text('Order', 'AABA'), names: text('Section names', 'Verse, Chorus, Bridge, Break', { more: true }), beatsPerBar: int('Beats per bar', 4, 2, 12, { more: true }) },
    inputs: { a: clipIn('A', false), b: clipIn('B'), c: clipIn('C'), d: clipIn('D') },
    outputs: { out: out('notes', 'Notes'), timing: out('timing', 'Sections') },
    pass: ['a', 'out'],
    run: ({ p, in: i }) => {
      const plan = String(p.plan).toLowerCase().replace(/[^a-d-]/g, '') || 'a';
      const names = String(p.names).split(',').map((s) => s.trim());
      const base: Record<string, number> = {};
      const voices = [];
      for (const k of 'abcd') {
        const c = i[k] as Clip | undefined;
        if (!c) continue;
        base[k] = voices.length;
        voices.push(...(c.voices ?? [{ name: 'Part', program: 0, vol: 0.8, pan: 0.5, reverb: 0.25, chorus: 0 }]));
      }
      const notes = [];
      const sections: Section[] = [];
      let t = 0;
      for (const ch of plan) {
        const k = i[ch] ? ch : 'a';
        const c = i[k] as Clip;
        if (ch !== '-') for (const n of c.notes) notes.push({ ...n, t: n.t + t, i: base[k] + (n.i ?? 0) });
        const idx = 'abcd'.indexOf(ch);
        sections.push({ t, d: c.len, name: ch === '-' ? 'Rest' : names[idx] || ch.toUpperCase(), kind: ch === '-' ? 10 : idx * 2 });
        t += c.len;
      }
      const plain = 'abcd'.split('').every((k) => !i[k]?.voices);
      return { out: finish(plain ? notes.map(({ i: _, ...n }) => n) : notes, t, plain ? undefined : voices), timing: { tempo: [], sections, beatsPerBar: p.beatsPerBar } satisfies Timing };
    },
  }),
  node({
    type: 'arrange',
    cat: 'structure',
    name: 'Arranger',
    blurb: 'Decides which parts play when. Each column is a stretch of time, each row a part.',
    help: 'Click cells to bring parts in and out, or plug in a grid and let a cellular automaton arrange your song.',
    words: 'mute mixer build drop intro arrangement matrix launch',
    params: {
      grid: { kind: 'grid', label: 'Who plays', def: { w: 8, h: 6, data: [0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1] } },
      block: float('Beats per column', 16, 1, 128, { step: 1 }),
      columns: int('Columns', 0, 0, 64, { more: true, hint: '0 uses every column of the grid.' }),
      restart: bool('Restart parts each column', false, { more: true }),
      beatsPerBar: int('Beats per bar', 4, 2, 12, { more: true }),
    },
    inputs: Object.fromEntries([...LETTERS].map((k, i) => [k, clipIn(`Part ${i + 1}`, i > 0)])),
    outputs: { out: out('notes', 'Notes'), timing: out('timing', 'Sections') },
    pass: ['a', 'out'],
    run: ({ p, in: i }) => {
      const g = p.grid as Grid;
      const w = p.columns || g.w;
      const len = w * p.block;
      const parts = [...LETTERS].map((k, row) => ({ c: i[k] as Clip | undefined, row })).filter((x) => x.c);
      const on = (row: number, col: number) => g.data[mod(row, g.h) * g.w + mod(col, g.w)] > 0.5;
      const clips = parts.map(({ c, row }) => {
        if (p.restart) {
          const one = fitClip(c!, p.block);
          return finish(Array.from({ length: w }, (_, x) => (on(row, x) ? one.notes.map((n) => ({ ...n, t: n.t + x * p.block })) : [])).flat(), len, c!.voices);
        }
        const all = fitClip(c!, len);
        return { ...all, notes: all.notes.filter((n) => on(row, Math.floor(n.t / p.block + 1e-6))) };
      });
      const kinds = new Map<string, number>();
      const sections: Section[] = [];
      for (let x = 0; x < w; x++) {
        const key = parts.map(({ row }) => +on(row, x)).join('');
        if (!kinds.has(key)) kinds.set(key, kinds.size);
        const count = [...key].filter((c) => c === '1').length;
        const last = sections[sections.length - 1];
        const kind = kinds.get(key)! % 8;
        if (last && last.kind === kind) last.d += p.block;
        else sections.push({ t: x * p.block, d: p.block, name: count === 0 ? 'Silence' : count === parts.length && parts.length > 1 ? 'Everyone' : String.fromCharCode(65 + kind), kind });
      }
      return { out: mergeClips(clips, len), timing: { tempo: [], sections, beatsPerBar: p.beatsPerBar } satisfies Timing };
    },
  }),
  node({
    type: 'layer',
    cat: 'structure',
    name: 'Layer',
    blurb: 'Puts parts on top of each other. Shorter ones loop until the longest is done.',
    words: 'merge mix together stack combine',
    params: { len: choice('Length', 'Longest', ['Longest', 'Shortest']), loop: bool('Loop shorter parts', true) },
    inputs: { notes: { type: 'notes', label: 'Notes', multi: true } },
    outputs: { out: out('notes', 'Notes') },
    pass: ['notes', 'out'],
    run: ({ p, all }) => {
      const cs = all.notes as Clip[];
      const lens = cs.map((c) => c.len);
      const len = p.len === 'Longest' ? Math.max(...lens) : Math.min(...lens);
      const fitted = cs.map((c) => (c.len > len || p.loop ? fitClip(c, len) : { ...c, len }));
      if (cs.every((c) => !c.voices)) return { out: finish(fitted.flatMap((c) => c.notes), len) };
      return { out: mergeClips(fitted, len) };
    },
  }),
  node({
    type: 'switch',
    cat: 'structure',
    name: 'Pick one',
    blurb: 'Chooses one of several parts by number or by dice, or a new one every few beats.',
    words: 'switch select random choose alternate router',
    params: { which: int('Which', 1, 1, 6), dice: bool('Roll dice instead', false), seed: seed('Seed', 1, { when: (p) => !!p.dice }), every: float('Change every (beats)', 0, 0, 64, { step: 1, hint: '0 picks once for the whole piece.' }) },
    inputs: Object.fromEntries([...LETTERS].map((k, i) => [k, clipIn(`${i + 1}`, i > 0)])),
    outputs: { out: out('notes', 'Notes') },
    pass: ['a', 'out'],
    run: ({ p, in: i }) => {
      const cs = [...LETTERS].map((k) => i[k] as Clip | undefined).filter((c): c is Clip => !!c);
      const r = new Rng(p.seed, 901);
      if (!p.every) return { out: p.dice ? r.pick(cs) : cs[mod(p.which - 1, cs.length)] };
      const len = Math.max(...cs.map((c) => c.len));
      const n = Math.ceil(len / p.every);
      const picks = Array.from({ length: n }, (_, k) => (p.dice ? r.int(0, cs.length - 1) : mod(p.which - 1 + k, cs.length)));
      const parts = cs.map((c, k) => {
        const f = fitClip(c, len);
        return { ...f, notes: f.notes.filter((x) => picks[Math.min(n - 1, Math.floor(x.t / p.every + 1e-6))] === k) };
      });
      return { out: cs.every((c) => !c.voices) ? finish(parts.flatMap((c) => c.notes), len) : mergeClips(parts, len) };
    },
  }),
  node({
    type: 'evolve',
    cat: 'structure',
    name: 'Evolve',
    blurb: 'Repeats a part, changing a little more each time. It grows into something else.',
    words: 'evolution genetic generations gradual minimal process',
    params: { seed: seed(), times: int('Repeats', 8, 2, 64), change: pct('Change each time', 0.08), back: bool('Come back at the end', true) },
    inputs: { notes: clipIn('Notes', false) },
    outputs: { out: out('notes', 'Notes') },
    pass: ['notes', 'out'],
    run: ({ p, in: { notes } }) => {
      const c = notes as Clip;
      const r = new Rng(p.seed, 902);
      const used = [...new Set(c.notes.map((n) => n.p))].sort((a, b) => a - b);
      const gens: Clip['notes'][] = [c.notes];
      while (gens.length < p.times)
        gens.push(
          gens[gens.length - 1].flatMap((n) => {
            if (!r.chance(p.change)) return [n];
            const k = r.next();
            const drums = c.voices?.[n.i ?? 0]?.drums;
            if (k < 0.15) return [];
            if (k < 0.35 && n.d >= 0.5) return [{ ...n, d: n.d / 2 }, { ...n, t: n.t + n.d / 2, d: n.d / 2, p: r.pick(used) }];
            if (k < 0.45) return [{ ...n, t: Math.max(0, n.t - 0.25) }];
            return [drums ? { ...n, v: r.range(0.3, 0.9) } : { ...n, p: used[clamp(used.indexOf(n.p) + r.pick([-2, -1, 1, 2]), 0, used.length - 1)] ?? n.p }];
          }),
        );
      if (p.back) for (let i = Math.ceil(gens.length / 2); i < gens.length; i++) gens[i] = gens[gens.length - 1 - i];
      return { out: finish(gens.flatMap((g, i) => g.map((n) => ({ ...n, t: n.t + i * c.len }))), c.len * p.times, c.voices) };
    },
  }),
);
