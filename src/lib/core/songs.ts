/**
 * Whole songs as something to build with. A song from a link is only numbers, so it is grown again wherever it is used.
 * A MIDI file from elsewhere cannot be grown, so documents just name it, and the notes stay on the side.
 */
import { deflateSync, inflateSync } from 'fflate';
import { addNode, b64, link, NODE_W, pack, paste, unpack, vary } from './doc';
import { Evaluator, getDef, hashText, wiresInto, type Doc, type GEdge, type TrackMix } from './graph';
import { readMidi, songToMidi, type MidiFile } from './midi';
import { abundantDoc } from './presets';
import { clamp } from './theory';
import type { Clip, Harmony, Note, Song, Timing, Track, Voice } from './types';

/** What an “Another song” node holds. */
export type Source =
  | { /** A packed document */ link: string; name: string }
  | { /** Fingerprint of the notes of a MIDI file */ file: string; name: string };

/** Reads a link copied from here, or just the part after the #. Nothing is fetched: the song is in the text. */
export function readLink(text: string): Source | null {
  const m = /[#&?](song|seed)=([^&\s"'<>]+)/.exec(text.trim());
  if (!m) return null;
  try {
    if (m[1] === 'seed') {
      const seed = decodeURIComponent(m[2]);
      return { link: pack(abundantDoc(seed)), name: `Abundant song ${seed}` };
    }
    const d = unpack(m[2]);
    return { link: m[2], name: d.name };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ MIDI files

type Content = Pick<MidiFile, 'clip' | 'timing'>;
const files = new Map<string, string>();

/** Rounded the way a MIDI file rounds, so the same music always gives the same text. */
function write({ clip, timing }: Content): string {
  let at = 0;
  const tick = (x: number) => Math.round(x * 480);
  const notes = [...clip.notes].sort((a, b) => tick(a.t) - tick(b.t) || (a.i ?? 0) - (b.i ?? 0) || a.p - b.p || tick(a.d) - tick(b.d));
  const seven = (x: number) => Math.round(x * 127);
  return JSON.stringify({
    len: clip.len,
    bar: timing.beatsPerBar,
    voices: (clip.voices ?? []).map((v) => [v.name, v.program, v.drums ? 1 : 0, seven(v.vol), seven(v.pan), seven(v.reverb), seven(v.chorus)]),
    tempo: timing.tempo.map((x) => [tick(x.t), Math.round(x.bpm * 1000)]),
    sections: timing.sections.map((x) => [tick(x.t), tick(x.d), x.name, x.kind]),
    t: notes.map((n) => {
      const d = tick(n.t) - at;
      at += d;
      return d;
    }),
    d: notes.map((n) => tick(n.d)),
    p: notes.map((n) => n.p),
    v: notes.map((n) => seven(n.v)),
    i: notes.map((n) => n.i ?? 0),
  });
}
function read(text: string): Content {
  const x = JSON.parse(text) as { len: number; bar: number; voices: [string, number, number, number, number, number, number][]; tempo: [number, number][]; sections: [number, number, string, number][]; t: number[]; d: number[]; p: number[]; v: number[]; i: number[] };
  const voices = x.voices.map(([name, program, drums, vol, pan, reverb, chorus]): Voice => ({ name: String(name), program: clamp(+program || 0, 0, 127), ...(drums ? { drums: true } : {}), vol: vol / 127, pan: pan / 127, reverb: reverb / 127, chorus: chorus / 127 }));
  let at = 0;
  const notes = x.t.map((d, k): Note => ({ t: (at += d) / 480, d: x.d[k] / 480, p: clamp(x.p[k], 0, 127), v: clamp(x.v[k] / 127, 0, 1), i: clamp(x.i[k], 0, voices.length - 1) }));
  return { clip: { len: Math.max(1, x.len), voices, notes }, timing: { beatsPerBar: x.bar, tempo: x.tempo.map(([t, bpm]) => ({ t: t / 480, bpm: bpm / 1000 })), sections: x.sections.map(([t, d, name, kind]) => ({ t: t / 480, d: d / 480, name: String(name), kind })) } };
}
/** Makes the notes of a file available to every graph that names it. False when they are damaged or belong to something else. */
export function provide(id: string, packed: string): boolean {
  try {
    if (hashText(new TextDecoder().decode(inflateSync(b64.from(packed)))) !== id) return false;
  } catch {
    return false;
  }
  files.set(id, packed);
  return true;
}
export const packedFile = (id: string) => files.get(id);
export const everyFile = () => Object.fromEntries(files);

/** Every MIDI file a document needs, looking inside the songs it holds as well. */
export function filesOf(doc: Doc, deep = 0): { id: string; name: string }[] {
  const all = doc.nodes.flatMap((n) => {
    const s = n.type === 'song' && (n.params.src as Source | null);
    if (!s) return [];
    if ('file' in s) return [{ id: s.file, name: s.name }];
    try {
      return deep < DEEP ? filesOf(unpack(s.link), deep + 1) : [];
    } catch {
      return [];
    }
  });
  return [...new Map(all.map((f) => [f.id, f])).values()];
}

/** Exports carry the song’s numbers and a fingerprint of its notes, to tell later whether another program has changed them. */
export function exportMidi(song: Song, title: string, doc: Doc): Uint8Array {
  const plain = songToMidi(song, title);
  try {
    return songToMidi(song, title, `${hashText(write(readMidi(plain)))} ${pack(doc)}`);
  } catch {
    return plain;
  }
}
/** Turns a MIDI file into a source. One of ours becomes the numbers it came from, as long as they still give the very same notes. */
export function importMidi(bytes: Uint8Array, name: string): Source {
  const m = readMidi(bytes);
  const text = write(m);
  const id = hashText(text);
  const [mark, packed] = m.recipe?.split(' ') ?? [];
  if (packed && mark === id) {
    try {
      if (hashText(write(readMidi(songToMidi(play(unpack(packed)))))) === id) return { link: packed, name };
    } catch {
      /* the notes themselves will do */
    }
  }
  files.set(id, b64.to(deflateSync(new TextEncoder().encode(text), { level: 9 })));
  return { file: id, name };
}

// ------------------------------------------------------------------ playing

/** What a track’s fader ends up at, with solos and mutes taken into account. */
export function levelsOf(mix: Record<string, TrackMix>, t: Track): { vol: number; pan: number } {
  const m = mix[t.id] ?? {};
  const solo = Object.values(mix).some((x) => x.solo);
  const on = !m.mute && (!solo || m.solo);
  return { vol: on ? clamp(m.vol ?? t.vol, 0, 1) : 0, pan: m.pan ?? t.pan };
}
const DEEP = 8;
let deep = 0;
const inner = new Evaluator(120);
/** Forgets results, for when a missing file has turned up. */
export const forget = () => inner.clear();

/** Runs a whole document and gives its song, with its own mixer applied. */
export function play(doc: Doc): Song {
  const out = doc.nodes.find((n) => n.type === 'output');
  if (!out) throw new Error('That song has no Listen node');
  if (deep >= DEEP) throw new Error('This is a song in a song in a song, too many times over');
  deep++;
  try {
    const all = inner.run(doc, [out.id]);
    const r = all.get(out.id)!;
    if (r.error) {
      // The first node that went wrong says more than the last one, which only waits.
      const why = [...all.values()].find((x) => x.error && !/^Waiting/.test(x.error))?.error ?? r.error;
      throw new Error(`Inside it: ${why}`);
    }
    const song = r.out.song as unknown as Song;
    return { ...song, tracks: song.tracks.flatMap((t) => { const { vol, pan } = levelsOf(doc.mix, t); return vol <= 0 ? [] : [{ ...t, vol, pan }]; }) };
  } finally {
    deep--;
  }
}

export interface Played {
  clip: Clip;
  timing: Timing;
  harmony?: Harmony;
}
/** The document inside a source, moved away from the original if asked. */
export function docOf(link: string, stray = 0, seed = 1): Doc {
  const d = unpack(link);
  return stray > 0 ? vary(d, seed, { amount: stray, seeds: true, numbers: true, choices: true }) : d;
}
export function playSource(src: Source, stray = 0, seed = 1): Played {
  if ('file' in src) {
    const f = files.get(src.file);
    if (!f) throw new Error(`“${src.name}” is a MIDI file that is not in this browser. Choose it again to bring it back.`);
    return read(new TextDecoder().decode(inflateSync(b64.from(f))));
  }
  let d: Doc;
  try {
    d = docOf(src.link, stray, seed);
  } catch {
    throw new Error('That link is damaged, so the song in it cannot be read');
  }
  const s = play(d);
  return { clip: clipOf(s), timing: s.timing, harmony: s.harmony };
}
function clipOf(s: Song): Clip {
  return { len: s.len, voices: s.tracks.map(({ id: _, notes: __, from: ___, ...v }) => v), notes: s.tracks.flatMap((t, i) => t.notes.map((n) => ({ ...n, i }))).sort((a, b) => a.t - b.t) };
}

export type Role = 'melody' | 'bass' | 'drums' | 'rest';
const ROLE: Record<Role, 1> = { melody: 1, bass: 1, drums: 1, rest: 1 };
/** Works out who plays the tune, who plays the bass and who keeps time: by name where the names say so, by ear where they do not. */
export function rolesOf(clip: Clip): Role[] {
  const voices = clip.voices ?? [];
  const role = voices.map((v): Role => (v.drums ? 'drums' : 'rest'));
  const named = (re: RegExp, r: Role) => voices.forEach((v, i) => role[i] === 'rest' && re.test(v.name) && (role[i] = r));
  named(/\bbass(?!oon)|kontrabass|contrabass/i, 'bass');
  named(/melod|\blead\b|vocal|\bvoice\b|\btune\b|solo|sing/i, 'melody');
  const facts = voices.map((_, i) => {
    const ns = clip.notes.filter((n) => (n.i ?? 0) === i);
    let end = -1;
    let alone = 0;
    for (const n of ns) {
      if (n.t >= end - 0.05) alone++;
      end = Math.max(end, n.t + n.d);
    }
    return { n: ns.length, high: ns.reduce((a, n) => a + n.p, 0) / (ns.length || 1), alone: alone / (ns.length || 1) };
  });
  const most = Math.max(1, ...facts.map((f) => f.n));
  const free = () => voices.flatMap((_, i) => (role[i] === 'rest' && facts[i].n ? [i] : []));
  if (!role.includes('melody')) {
    // High, one note at a time, and there for a good part of the song.
    const score = (i: number) => facts[i].high + 14 * facts[i].alone + 10 * Math.sqrt(facts[i].n / most);
    const best = free().filter((i) => free().length < 2 || !(voices[i].program >= 32 && voices[i].program < 40)).sort((a, b) => score(b) - score(a))[0];
    if (best !== undefined) role[best] = 'melody';
  }
  if (!role.includes('bass')) {
    const low = free().filter((i) => facts[i].high < 55 || (voices[i].program >= 32 && voices[i].program < 40)).sort((a, b) => facts[a].high - facts[b].high)[0];
    if (low !== undefined) role[low] = 'bass';
  }
  return role;
}
/** The voices with these roles, as a clip of their own. */
export function only(clip: Clip, roles: Role[], want: Role): Clip {
  const to = new Map<number, number>();
  const voices = (clip.voices ?? []).filter((_, i) => roles[i] === want && to.set(i, to.size));
  return { len: clip.len, voices, notes: clip.notes.flatMap((n) => (to.has(n.i ?? 0) ? [{ ...n, i: to.get(n.i ?? 0)! }] : [])) };
}

// ------------------------------------------------------------------ folding and opening up

/** Adds a song to a graph. When there is nothing to hear yet, it is wired up at once. */
export function addSong(doc: Doc, src: Source, x: number, y: number): [Doc, string] {
  let [d, n] = addNode(doc, 'song', x, y, { src });
  const out = d.nodes.find((o) => o.type === 'output');
  if (out && !d.edges.some((e) => e.to === out.id)) d = wireAll(d, n.id, out.id);
  return [d, n.id];
}
const wireAll = (d: Doc, id: string, out: string) => [['all', 'tracks'], ['timing', 'timing'], ['h', 'h']].reduce((a, [fromPort, toPort]) => link(a, { from: id, fromPort, to: out, toPort }), d);

/** Puts everything before Listen into a single node. */
export function fold(doc: Doc): Doc {
  const out = doc.nodes.find((n) => n.type === 'output');
  if (!out) return doc;
  const d: Doc = { ...doc, nodes: [{ ...out, params: { room: out.params.room } }], edges: [], mix: {} };
  if (d.nodes[0].params.room === undefined) d.nodes[0].params = {};
  const f = addSong(d, { link: pack(doc), name: doc.name }, out.x - NODE_W - 110, out.y)[0];
  // A song that never said what its chords are should not start doing so.
  return doc.edges.some((e) => e.to === out.id && e.toPort === 'h') ? f : { ...f, edges: f.edges.filter((e) => e.toPort !== 'h') };
}

type End = { from: string; fromPort: string };
/** Which wires into Listen make up each part of a song. Undefined for a part that shares its wire with others and cannot be told apart. */
function partsOf(doc: Doc, listen: string): Partial<Record<Role, End[]>> {
  const wires = wiresInto(doc, listen, 'tracks');
  let song: Song;
  try {
    song = play(doc);
  } catch {
    return {};
  }
  const roles = rolesOf(clipOf(song));
  const has = wires.map((_, i) => new Set(song.tracks.flatMap((t, k) => (t.from === i ? [roles[k]] : []))));
  const out: Partial<Record<Role, End[]>> = {};
  for (const r of ['melody', 'bass', 'drums', 'rest'] as const) {
    const ends = wires.flatMap((w, i): (End | null)[] => {
      if (!has[i].has(r)) return [];
      if (has[i].size === 1) return [{ from: w.from, fromPort: w.fromPort }];
      // Abundant Music hands out its own parts one by one.
      if (doc.nodes.find((n) => n.id === w.from)?.type === 'abundant' && w.fromPort === 'all') return { melody: ['melody'], bass: ['bass'], drums: ['percussion'], rest: ['inner1', 'inner2'] }[r].map((fromPort) => ({ from: w.from, fromPort }));
      return [null];
    });
    if (!ends.includes(null)) out[r] = ends as End[];
  }
  return out;
}

/** Replaces a song by the nodes it is made of. Only when a wire takes a part that cannot be told apart does the folded node stay for it. */
export function openUp(doc: Doc, id: string): Doc {
  const n = doc.nodes.find((x) => x.id === id);
  const src = n?.params.src as Source | null | undefined;
  if (!n || !src || !('link' in src)) return doc;
  const def = getDef('song')!;
  const p = (k: string) => Number(n.params[k] ?? def.params[k].def);
  const inside = docOf(src.link, p('stray'), p('seed'));
  const listen = inside.nodes.find((x) => x.type === 'output');
  if (!listen) return doc;
  const rest = inside.nodes.filter((x) => x !== listen);
  const right = Math.max(...rest.map((x) => x.x), 0);
  const mid = rest.reduce((a, x) => a + x.y, 0) / (rest.length || 1);
  const [pasted, made] = paste(doc, rest, inside.edges.filter((e) => e.to !== listen.id), Math.round(n.x - right), Math.round(n.y - mid));
  const now = new Map(rest.map((x, i) => [x.id, made[i]]));
  const parts = doc.edges.some((e) => e.from === id && e.fromPort in ROLE) ? partsOf(inside, listen.id) : {};
  const moved = (e: End): End => ({ from: now.get(e.from)!, fromPort: e.fromPort });
  const into = (port: string) => inside.edges.filter((e) => e.to === listen.id && e.toPort === port).map(moved);
  let d = pasted;
  const mine = doc.edges.filter((e) => e.from === id);
  const cut = new Set<GEdge>();
  const layers = new Map<string, End>();
  const main = doc.nodes.find((x) => x.type === 'output');
  // Alone in front of Listen, it can hand over its own tempo, swing, room and mixer too, and sounds just as before.
  const alone = !!main && doc.edges.filter((e) => e.to === main.id).every((e) => e.from === id);
  for (const e of mine) {
    const to = { to: e.to, toPort: e.toPort };
    const target = doc.nodes.find((x) => x.id === e.to)!;
    let from = e.fromPort === 'all' ? into('tracks') : e.fromPort === 'timing' ? into('timing') : e.fromPort === 'h' ? into('h') : (parts[e.fromPort as Role] ?? []).map(moved);
    if (e.fromPort === 'timing' && !from.length && !(alone && e.to === main!.id)) {
      let t;
      [d, t] = addNode(d, 'tempo', n.x, n.y - 200, { bpm: listen.params.bpm ?? getDef('output')!.params.bpm.def });
      from = [{ from: t.id, fromPort: 'out' }];
    }
    if (!from.length) {
      // A part with nobody in it was silent, and can go. One that cannot be told apart stays.
      if (e.fromPort === 'timing' || parts[e.fromPort as Role]) cut.add(e);
      continue;
    }
    if (from.length > 1 && !getDef(target.type)?.inputs[e.toPort]?.multi) {
      if (!layers.has(e.fromPort)) {
        let l;
        [d, l] = addNode(d, 'layer', n.x + NODE_W + 60, n.y + 170 * layers.size);
        for (const f of from) d = link(d, { ...f, to: l.id, toPort: 'notes' });
        layers.set(e.fromPort, { from: l.id, fromPort: 'out' });
      }
      from = [layers.get(e.fromPort)!];
    }
    d = { ...d, edges: d.edges.filter((x) => x.id !== e.id) };
    cut.add(e);
    for (const f of from) d = link(d, { ...f, ...to });
  }
  if (alone) d = { ...d, nodes: d.nodes.map((x) => (x.id === main!.id ? { ...x, params: { ...x.params, ...listen.params } } : x)), mix: { ...inside.mix, ...d.mix } };
  const left = mine.filter((e) => !cut.has(e) && e.fromPort !== 'h');
  // Both are needed then, so they should not lie on top of each other.
  if (left.length) return { ...d, nodes: d.nodes.map((x) => (made.includes(x.id) ? { ...x, x: x.x - NODE_W - 90 } : x)) };
  return { ...d, nodes: d.nodes.filter((x) => x.id !== id), edges: d.edges.filter((e) => e.from !== id && e.to !== id) };
}
