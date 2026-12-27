/** Ready-made graphs to start from. */
import { addNode, emptyDoc, link, pack, patchNode, tidy } from './doc';
import { getDef, type Doc } from './graph';

/** Tiny notation: nodes by name, then wires as "from.port>to.port". Ports may be left out when there is only one sensible choice. */
function build(name: string, nodes: Record<string, [type: string, params?: Record<string, unknown>, title?: string]>, wires: string[]): Doc {
  let d = emptyDoc(name);
  Object.entries(nodes).forEach(([id, [type, params, title]], i) => {
    // Fixed dice, so a preset always opens as the same piece.
    const dice = Object.fromEntries(Object.entries(getDef(type)!.params).flatMap(([k, p]) => (p.kind === 'seed' ? [[k, i + 1]] : [])));
    [d] = addNode(d, type, 0, i * 10, { ...dice, ...params }, id);
    if (title) d = patchNode(d, id, { title });
  });
  const typeOf = (id: string) => getDef(d.nodes.find((n) => n.id === id)!.type)!;
  for (const w of wires) {
    const m = /^(\w+)(?:\.([\w-]+))?>(\w+)\.([\w-]+)$/.exec(w)!;
    const before = d.edges.length;
    d = link(d, { from: m[1], fromPort: m[2] ?? Object.keys(typeOf(m[1]).outputs)[0], to: m[3], toPort: m[4] });
    if (d.edges.length === before) throw new Error(`Preset “${name}”: cannot wire ${w}`);
  }
  return tidy(d);
}

/** Rows of x and dots, one per part, one column per stretch of time. */
const plan = (...rows: string[]) => ({ grid: { w: rows[0].length, h: rows.length, data: rows.flatMap((r) => [...r].map((c) => +(c === 'x'))) } });

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  /** What it teaches. */ idea: string;
  make: () => Doc;
}

export const abundantDoc = (seed = '12345', settings: Record<string, unknown> = {}): Doc =>
  build('Abundant song', { seed: ['seed', { value: seed }], am: ['abundant', { settings }], out: ['output', {}] }, ['seed>am.seed', 'am.all>out.tracks', 'am.timing>out.timing', 'am.h>out.h']);

export const blankDoc = (): Doc => build('Untitled', { out: ['output'] }, []);

export const PRESETS: Preset[] = [
  { id: 'abundant', name: 'Abundant Music', blurb: 'The original composer. Type a seed and get a whole song.', idea: 'Start here if you know the original site.', make: () => abundantDoc() },
  {
    id: 'band',
    name: 'One seed, whole band',
    blurb: 'A single number is scrambled into four, and each one drives a different player.',
    idea: 'Pushing random numbers into other random numbers.',
    make: () =>
      build(
        'One seed, whole band',
        {
          seed: ['seed', { value: 'sunflower' }], mix: ['reseed'],
          chords: ['chordwalk', { bars: 8, colour: 0.3 }], tune: ['melody', { busy: 0.5, centre: 74 }], bass: ['bass', { style: 'Syncopated' }], drums: ['drumbeat', { style: 'Pop', bars: 8 }], comp: ['playchords', { style: 'Off-beat', loud: 0.45, gate: 0.6 }],
          lead: ['instrument', { program: 73, vol: 0.85, reverb: 0.4 }], keys: ['instrument', { program: 4, vol: 0.62, pan: 0.65 }], low: ['instrument', { program: 33, vol: 0.85, reverb: 0.05 }],
          grow: ['evolve', { times: 4, change: 0.12 }], arr: ['arrange', { block: 16, ...plan('..xx.xxx', 'xxxxxx.x', '.xxx.xxx', '.xxxxx.x') }], out: ['output', { bpm: 104 }],
        },
        ['seed>mix.x', 'mix.a>chords.seed', 'mix.b>tune.seed', 'mix.c>bass.seed', 'mix.d>drums.seed', 'chords>tune.h', 'chords>bass.h', 'chords>comp.h', 'tune>grow.notes', 'grow>lead.notes', 'comp>keys.notes', 'bass>low.notes', 'lead>arr.a', 'keys>arr.b', 'low>arr.c', 'drums>arr.d', 'arr>out.tracks', 'arr.timing>out.timing', 'chords>out.h'],
      ),
  },
  {
    id: 'cells',
    name: 'Cellular tones',
    blurb: 'Wolfram’s rule 110 plays the notes and drums. Change the rule to change the world.',
    idea: 'Inspired by WolframTones: a pattern becomes music.',
    make: () =>
      build(
        'Cellular tones',
        {
          rule: ['automaton', { rule: 110, w: 256, h: 18, skip: 24 }], beat: ['automaton', { rule: 90, w: 128, h: 12, skip: 9 }],
          chords: ['progression', { preset: 'Dorian groove', key: 2, scale: 'Dorian', each: 8 }],
          notes: ['gridnotes', { voices: 2, lowest: 57 }], drums: ['drumgrid', { rows: 4, loud: 0.6 }], count: ['gridnumbers', { how: 'As binary' }], bassr: ['euclid', { hits: 7, steps: 16 }], line: ['playnumbers', { lo: 36, hi: 50, stick: 1 }],
          bells: ['instrument', { program: 11, vol: 0.8, reverb: 0.5 }], bass: ['instrument', { program: 38, vol: 0.8, reverb: 0.05 }], arr: ['arrange', { block: 16, ...plan('xxxx.xxxxx', '.xxxxxx.x.', '..xx.xx.xx') }], out: ['output', { bpm: 112 }],
        },
        ['rule>notes.grid', 'rule>count.grid', 'chords>notes.harmony', 'beat>drums.grid', 'count>line.x', 'bassr>line.r', 'chords>line.h', 'notes>bells.notes', 'line>bass.notes', 'bells>arr.a', 'bass>arr.b', 'drums>arr.c', 'arr>out.tracks', 'arr.timing>out.timing', 'chords>out.h'],
      ),
  },
  {
    id: 'verse',
    name: 'Verse and chorus',
    blurb: 'Two melodies over two progressions, put in order to make a full song.',
    idea: 'Song form, in the spirit of CG Music.',
    make: () =>
      build(
        'Verse and chorus',
        {
          seed: ['seed', { value: '2024' }], mix: ['reseed'],
          cv: ['chordwalk', { bars: 8, key: 7, end: 'Tension' }], cc: ['progression', { preset: 'Four chords', key: 7 }],
          mv: ['melody', { busy: 0.45, centre: 69, shape: 'Wandering' }], mc: ['melody', { busy: 0.6, centre: 76, repeat: 0.95, shape: 'Arch', bars: 8 }],
          order: ['chain', { plan: 'ABABB' }, 'Melody order'], corder: ['chain-chords', { plan: 'ABBABBBB' }, 'Chord order'],
          bass: ['bass', { style: 'Rock eighths' }], pad: ['playchords', { style: 'Broken', loud: 0.45 }], drums: ['drumbeat', { style: 'Rock', bars: 32, fills: 8 }], rep: ['loop', { times: 2 }],
          lead: ['instrument', { program: 27, vol: 0.85, reverb: 0.35 }], gtr: ['instrument', { program: 25, vol: 0.62, pan: 0.32 }], low: ['instrument', { program: 34, vol: 0.85, reverb: 0.04 }], out: ['output', { bpm: 122 }],
        },
        ['seed>mix.x', 'mix.a>cv.seed', 'mix.b>mv.seed', 'mix.c>mc.seed', 'mix.d>drums.seed', 'cv>mv.h', 'cc>mc.h', 'mc>rep.notes', 'mv>order.a', 'rep>order.b', 'cv>corder.a', 'cc>corder.b', 'corder>bass.h', 'corder>pad.h', 'order>lead.notes', 'pad>gtr.notes', 'bass>low.notes', 'lead>out.tracks', 'gtr>out.tracks', 'low>out.tracks', 'drums>out.tracks', 'order.timing>out.timing', 'corder>out.h'],
      ),
  },
  {
    id: 'name',
    name: 'Your name as a tune',
    blurb: 'Letters turn into steps of a scale. Type anyone’s name.',
    idea: 'Any text can be a source of numbers.',
    make: () =>
      build(
        'Your name as a tune',
        {
          words: ['words', { text: 'your name here', wrap: 8 }], rhythm: ['numberrhythm', { how: 'Higher is longer', step: 0.5, longest: 3, len: 16 }],
          chords: ['chordwalk', { seed: 12, bars: 4, key: 5, colour: 0.4 }], tune: ['playnumbers', { how: 'Scale steps', lo: 65, hi: 84, stick: 0.4 }], bells: ['bells', { where: 'Below', octave: 0, loud: 0.55 }], held: ['playchords', { style: 'Held', centre: 55, loud: 0.4 }],
          box: ['instrument', { program: 10, vol: 0.9, reverb: 0.5 }], harp: ['instrument', { program: 46, vol: 0.7, pan: 0.35, reverb: 0.5 }], pad: ['instrument', { program: 89, vol: 0.6, reverb: 0.5 }], four: ['evolve', { times: 6, change: 0.1 }], out: ['output', { bpm: 84, room: 0.65 }],
        },
        ['words>rhythm.x', 'words>tune.x', 'rhythm>tune.r', 'chords>tune.h', 'chords>bells.h', 'chords>held.h', 'tune>four.notes', 'four>box.notes', 'four>bells.notes', 'bells>harp.notes', 'held>pad.notes', 'box>out.tracks', 'harp>out.tracks', 'pad>out.tracks', 'chords>out.h'],
      ),
  },
  {
    id: 'drift',
    name: 'Slow drift',
    blurb: 'One short pattern, played twice at once. The second copy keeps slipping ahead.',
    idea: 'A simple process that keeps surprising you.',
    make: () =>
      build(
        'Slow drift',
        {
          key: ['scalerun', { key: 4, scale: 'Dorian', len: 6 }], nums: ['sequence', { which: 'Infinity series', n: 12, skip: 3, wrap: 9 }],
          cell: ['playnumbers', { how: 'Scale steps', lo: 64, hi: 83, step: 0.5, stick: 0.2, len: 6 }], phase: ['phase', { times: 26, shift: 0.5, each: 2 }], wave: ['wave', { shape: 'Arch', n: 64 }], shape: ['loudness'],
          mar: ['instrument', { program: 12, vol: 0.85, reverb: 0.35 }], pulse: ['pulse', { every: 1.5, len: 6 }], low: ['playnumbers', { how: 'Scale steps', lo: 40, hi: 52, loud: 0.6 }], zero: ['typed', { list: [0, 0, 4, 0] }], bass: ['instrument', { program: 32, vol: 0.7 }], out: ['output', { bpm: 144 }],
        },
        ['nums>cell.x', 'key.h>cell.h', 'cell>phase.notes', 'phase>shape.notes', 'wave>shape.curve', 'shape>mar.notes', 'zero>low.x', 'pulse>low.r', 'key.h>low.h', 'low>bass.notes', 'mar>out.tracks', 'bass>out.tracks'],
      ),
  },
  {
    id: 'remix',
    name: 'Abundant remix',
    blurb: 'The original composer playing over your chords, with new drums and an echo.',
    idea: 'Taking Abundant Music apart and rewiring it.',
    make: () =>
      build(
        'Abundant remix',
        {
          seed: ['seed', { value: '777' }], mix: ['reseed'], chords: ['progression', { preset: 'Royal road', key: 5, each: 4 }], am: ['abundant'],
          echo: ['echo', { after: 1.5, times: 2, fade: 0.5 }], drums: ['drumbeat', { style: 'Hip-hop', bars: 16, energy: 0.55 }], out: ['output'],
        },
        ['seed>mix.x', 'mix.a>am.seed', 'mix.b>drums.seed', 'chords>am.h', 'am.melody>echo.notes', 'am.h>echo.h', 'echo>out.tracks', 'am.inner1>out.tracks', 'am.inner2>out.tracks', 'am.bass>out.tracks', 'drums>out.tracks', 'am.timing>out.timing', 'am.h>out.h'],
      ),
  },
  {
    id: 'relatives',
    name: 'Child of two songs',
    blurb: 'Two finished songs, folded into one node each. Their child takes bars from both.',
    idea: 'Any song you have a link to can be a source.',
    make: () =>
      build(
        'Child of two songs',
        {
          a: ['song', { src: { link: pack(abundantDoc('777')), name: 'Abundant song 777' } }, 'First parent'], b: ['song', { src: { link: pack(abundantDoc('2024')), name: 'Abundant song 2024' } }, 'Second parent'],
          fit: ['fitchords', { to: 'Chord on the beat, scale between' }], child: ['breed', { how: 'Bar by bar', mix: 0.5 }], echo: ['echo', { after: 1.5, times: 1, fade: 0.45 }], out: ['output'],
        },
        ['b.melody>fit.notes', 'a.h>fit.h', 'a.melody>child.a', 'fit>child.b', 'child>echo.notes', 'a.h>echo.h', 'echo>out.tracks', 'a.rest>out.tracks', 'a.bass>out.tracks', 'b.drums>out.tracks', 'a.timing>out.timing', 'a.h>out.h'],
      ),
  },
  {
    id: 'mood',
    name: 'Two mood sliders',
    blurb: 'Happy and lively. Everything else follows.',
    idea: 'One control steering many others.',
    make: () =>
      build(
        'Two mood sliders',
        {
          mood: ['mood', { happy: 0.75, lively: 0.45 }], chords: ['chordwalk', { seed: 31, bars: 8 }], tune: ['melody', { seed: 8 }], arp: ['arp', { dir: 'Up and down', lo: 55, size: 8, step: 0.5 }], bass: ['bass', { seed: 3, style: 'Root and fifth' }], speed: ['tempo'],
          lead: ['instrument', { program: 0, vol: 0.9 }], harp: ['instrument', { program: 24, vol: 0.62, pan: 0.66 }], low: ['instrument', { program: 32, vol: 0.85 }], strings: ['playchords', { style: 'Open and wide', loud: 0.35 }], pad: ['instrument', { program: 48, vol: 0.6, reverb: 0.5 }], grow: ['evolve', { times: 4, change: 0.1 }], arr: ['arrange', { block: 16, ...plan('.xxx.xxx', 'xxxxx.xx', '..xxxxx.', '...xxxxx') }], out: ['output'],
        },
        ['mood.scale>chords.scale', 'mood.key>chords.key', 'mood.bpm>speed.bpm', 'mood.busy>tune.busy', 'mood.loud>tune.loud', 'mood.loud>arp.loud', 'chords>tune.h', 'chords>arp.h', 'chords>bass.h', 'chords>strings.h', 'tune>grow.notes', 'grow>lead.notes', 'arp>harp.notes', 'bass>low.notes', 'strings>pad.notes', 'lead>arr.a', 'harp>arr.b', 'low>arr.c', 'pad>arr.d', 'arr>out.tracks', 'arr.timing>out.timing', 'speed>out.timing', 'chords>out.h'],
      ),
  },
  {
    id: 'arranger',
    name: 'Automaton arranger',
    blurb: 'A cellular automaton decides who plays when, so the track builds and drops by itself.',
    idea: 'Patterns can shape a whole song, not only notes.',
    make: () =>
      build(
        'Automaton arranger',
        {
          seed: ['seed', { value: '4096' }], mix: ['reseed'], who: ['automaton', { rule: 30, w: 12, h: 11, start: 'Random cells', skip: 2 }], chords: ['chordwalk', { scale: 'Minor', key: 9, bars: 8, end: 'Tension' }],
          chaos: ['chaos', { map: 'Logistic', wild: 0.86, n: 32 }], er: ['euclid', { hits: 9, steps: 16 }], lead: ['playnumbers', { lo: 69, hi: 88, stick: 0.6, loud: 0.7 }], arp: ['arp', { dir: 'By numbers', lo: 57, size: 7 }], bass: ['bass', { style: 'Octaves' }], pads: ['playchords', { loud: 0.45, centre: 62 }], drums: ['drumbeat', { style: 'Four on the floor', bars: 8, fills: 8 }], hand: ['polyrhythm', { parts: 3, bars: 8, loud: 0.5 }],
          i1: ['instrument', { program: 80, vol: 0.62, reverb: 0.4, chorus: 0.4 }], i2: ['instrument', { program: 81, vol: 0.52, pan: 0.35, reverb: 0.35, bright: 0.6 }], i3: ['instrument', { program: 38, vol: 0.85, reverb: 0 }], i4: ['instrument', { program: 90, vol: 0.62, reverb: 0.5 }], sweep: ['motion', { lo: 0.25, hi: 0.95 }], curve: ['wave', { shape: 'Sine', n: 64, cycles: 6 }],
          arr: ['arrange', { block: 16 }], out: ['output', { bpm: 124 }],
        },
        ['seed>mix.x', 'mix.a>chords.seed', 'mix.b>who.seed', 'mix.c>drums.seed', 'mix.d>hand.seed', 'chaos>lead.x', 'er>lead.r', 'chords>lead.h', 'chords>arp.h', 'chaos>arp.x', 'chords>bass.h', 'chords>pads.h', 'lead>i1.notes', 'arp>i2.notes', 'i2>sweep.notes', 'curve>sweep.x', 'bass>i3.notes', 'pads>i4.notes', 'drums>arr.a', 'i3>arr.b', 'sweep>arr.c', 'i4>arr.d', 'i1>arr.e', 'hand>arr.f', 'who>arr.grid', 'arr>out.tracks', 'arr.timing>out.timing', 'chords>out.h'],
      ),
  },
  {
    id: 'bells',
    name: 'Quiet bells',
    blurb: 'A slow line and its shadow. Lots of space.',
    idea: 'Two voices, one rule.',
    make: () =>
      build(
        'Quiet bells',
        {
          noise: ['fractal', { seed: 5, n: 24, colour: 1.4 }], key: ['scalerun', { key: 9, scale: 'Minor', len: 72 }], rhythm: ['phraserhythm', { seed: 4, bars: 9, busy: 0.12, rests: 0.05, beatsPerBar: 6 }], song: ['playnumbers', { lo: 60, hi: 76, stick: 0, loud: 0.55 }], bells: ['bells', { where: 'Above', loud: 0.75, octave: 0 }], root: ['typed', { list: [0, 0, 0, 5] }], slow: ['pulse', { every: 12, len: 72 }], low: ['playnumbers', { how: 'Scale steps', lo: 45, hi: 57, stick: 0, loud: 0.5 }],
          vio: ['instrument', { program: 42, vol: 0.72, reverb: 0.6 }], pno: ['instrument', { program: 0, vol: 0.85, reverb: 0.6 }], drone: ['instrument', { program: 49, vol: 0.5, reverb: 0.6 }], out: ['output', { bpm: 72, room: 0.85 }],
        },
        ['noise>song.x', 'rhythm>song.r', 'key.h>song.h', 'song>bells.notes', 'key.h>bells.h', 'root>low.x', 'slow>low.r', 'key.h>low.h', 'song>vio.notes', 'bells>pno.notes', 'low>drone.notes', 'vio>out.tracks', 'pno>out.tracks', 'drone>out.tracks'],
      ),
  },
  { id: 'blank', name: 'Blank canvas', blurb: 'Just a Listen node. Build the rest yourself.', idea: 'For when you know what you want.', make: blankDoc },
];
