import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { allDefs, canConvert, defaultParams, driveParam, Evaluator, NUMERIC, wouldLoop, type GEdge, type GNode, type NodeDef } from '../src/lib/core/graph';
import { compile } from '../src/lib/core/formula';
import { pack } from '../src/lib/core/doc';
import { PRESETS } from '../src/lib/core/presets';
import { Rng } from '../src/lib/core/rng';
import type { Clip, Grid, Harmony, PortType, Rhythm, Song, Timing } from '../src/lib/core/types';

/** A simple source for each kind of wire. */
const SOURCE: Record<PortType, [string, string]> = {
  number: ['number', 'out'], numbers: ['random', 'out'], grid: ['automaton', 'out'], rhythm: ['phraserhythm', 'out'],
  notes: ['melody', 'out'], harmony: ['chordwalk', 'out'], timing: ['tempo', 'out'], settings: ['am-basics', 'out'],
};
/** What a node cannot do without, because it is chosen rather than wired. */
const NEEDS: Record<string, Record<string, unknown>> = { song: { src: { link: pack(PRESETS.find((p) => p.id === 'drift')!.make()), name: 'Slow drift' } } };
const mk = (id: string, type: string, params: Record<string, unknown> = {}): GNode => ({ id, type, x: 0, y: 0, params });

function harness(def: NodeDef, params: Record<string, unknown>, optional: boolean) {
  const nodes = [mk('it', def.type, { ...params, ...NEEDS[def.type] })];
  const edges: GEdge[] = [];
  Object.entries(def.inputs).forEach(([port, d], i) => {
    if (d.optional && !optional) return;
    const [type, out] = SOURCE[d.type];
    nodes.push(mk(`s${i}`, type, { ...params, seed: 5 + i }));
    edges.push({ id: `e${i}`, from: `s${i}`, fromPort: out, to: 'it', toPort: port });
  });
  return { nodes, edges };
}

const finite = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
function checkClip(c: Clip) {
  expect(finite(c.len) && c.len > 0).toBe(true);
  let prev = -1;
  for (const n of c.notes) {
    const ok = n.t >= prev - 1e-9 && n.d > 0 && n.p >= 0 && n.p <= 127 && Number.isInteger(n.p) && n.v >= 0 && n.v <= 1 && [n.t, n.d, n.p, n.v].every(finite) && n.t < c.len + 1e-6 && (n.i === undefined || !c.voices || !!c.voices[n.i]);
    if (!ok) throw new Error(`bad note ${JSON.stringify(n)} after ${prev} in clip of ${c.len}`);
    prev = n.t;
  }
}
const CHECK: Record<PortType, (v: any) => void> = {
  number: (v) => expect(finite(v)).toBe(true),
  numbers: (v: number[]) => expect(v.length > 0 && v.every(finite)).toBe(true),
  grid: (g: Grid) => expect(g.data.length === g.w * g.h && g.w > 0 && g.data.every(finite)).toBe(true),
  rhythm: (r: Rhythm) => {
    expect(finite(r.len) && r.len > 0).toBe(true);
    for (const h of r.hits) if (!(h.t >= -1e-9 && h.d > 0 && h.v >= 0 && h.v <= 1.0001 && h.t < r.len + 1e-6)) throw new Error(`bad hit ${JSON.stringify(h)} in ${r.len}`);
  },
  notes: checkClip,
  harmony: (h: Harmony) => {
    expect(h.chords.length).toBeGreaterThan(0);
    for (const c of h.chords) {
      if (!(c.tones.length && c.d > 0 && [...c.tones, c.bass, c.key].every((x) => Number.isInteger(x) && x >= 0 && x < 12) && c.scale.every((x) => x >= 0 && x < 12))) throw new Error(`bad chord ${JSON.stringify(c)}`);
      for (const t of c.tones) if (!c.scale.includes((t - c.key + 12) % 12)) throw new Error(`chord tone outside its scale ${JSON.stringify(c)}`);
    }
  },
  timing: (t: Timing) => expect(t.tempo.every((x) => x.bpm >= 10 && x.bpm <= 400)).toBe(true),
  settings: (s) => expect(typeof s).toBe('object'),
};

function randomParams(def: NodeDef, r: Rng) {
  const p = defaultParams(def);
  for (const [k, d] of Object.entries(def.params)) if ((NUMERIC.has(d.kind) || d.kind === 'choice' || d.kind === 'bool') && r.chance(0.6)) p[k] = driveParam(d, r.next(), 'fit');
  return p;
}
/** Messages that tell the user what to do are fine; crashes are not. */
const FRIENDLY = /^(That makes|Connect|Type|The rhythm is empty|There are no notes|Formula:)/;

describe('every node', () => {
  for (const def of allDefs()) {
    it(`${def.type} works out of the box and with odd settings`, () => {
      const slow = def.type === 'abundant';
      const tries: [Record<string, unknown>, boolean][] = [[{}, false], [{}, true]];
      const r = new Rng(42);
      for (let i = 0; i < (slow ? 3 : 60); i++) tries.push([randomParams(def, r), r.chance(0.5)]);
      tries.forEach(([params, optional], i) => {
        const g = harness(def, params, optional);
        const res = new Evaluator().run(g, ['it']).get('it')!;
        if (res.error) {
          if (i > 1 && FRIENDLY.test(res.error)) return;
          throw new Error(`${res.error} with ${JSON.stringify(params)} optional=${optional}`);
        }
        for (const [port, d] of Object.entries(def.outputs)) {
          if (res.out[port] === undefined) throw new Error(`no output ${port}`);
          try {
            CHECK[d.type](res.out[port]);
          } catch (e) {
            throw new Error(`${port}: ${(e as Error).message} with ${JSON.stringify(params)} optional=${optional}`);
          }
        }
        if (i < 3) expect(JSON.stringify(new Evaluator().run(g, ['it']).get('it')!.out)).toBe(JSON.stringify(res.out));
      });
    });
  }
  it('has plain descriptions', () => {
    for (const d of allDefs()) {
      expect(d.blurb.length, d.type).toBeGreaterThan(15);
      expect(d.blurb.length, d.type).toBeLessThan(130);
      if (d.pass) expect(d.inputs[d.pass[0]].type).toBe(d.outputs[d.pass[1]].type);
    }
    expect(allDefs().length).toBeGreaterThan(70);
  });
  it('lets numbers into notes, but not nonsense', () => {
    expect(canConvert('number', 'numbers')).toBe(true);
    expect(canConvert('settings', 'notes')).toBe(false);
  });
});

describe('graph', () => {
  const g = () => ({
    nodes: [mk('s', 'seed', { value: 'hello' }), mk('c', 'chordwalk'), mk('m', 'melody'), mk('i', 'instrument', { program: 73 }), mk('o', 'output')],
    edges: [
      { id: '1', from: 's', fromPort: 'out', to: 'c', toPort: 'seed' },
      { id: '2', from: 's', fromPort: 'out', to: 'm', toPort: 'seed' },
      { id: '3', from: 'c', fromPort: 'out', to: 'm', toPort: 'h' },
      { id: '4', from: 'm', fromPort: 'out', to: 'i', toPort: 'notes' },
      { id: '5', from: 'i', fromPort: 'out', to: 'o', toPort: 'tracks' },
    ] as GEdge[],
  });
  it('makes a song and only re-runs what changed', () => {
    const ev = new Evaluator();
    const doc = g();
    const a = ev.run(doc);
    const song = a.get('o')!.out.song as Song;
    expect(song.tracks).toHaveLength(1);
    expect(song.tracks[0].program).toBe(73);
    expect(a.get('m')!.driven.seed).toBe(99162322);
    doc.nodes[3].params.vol = 0.2;
    const b = ev.run(doc);
    expect(b.get('m')).toBe(a.get('m'));
    expect(b.get('i')).not.toBe(a.get('i'));
  });
  it('reports loops and missing wires instead of failing', () => {
    const doc = g();
    doc.edges = [{ id: 'x', from: 'c', fromPort: 'out', to: 'm', toPort: 'h' }];
    expect(new Evaluator().run(doc).get('i')!.error).toMatch(/Connect something/);
    expect(wouldLoop(doc, 'm', 'c')).toBe(true);
    expect(wouldLoop(doc, 'c', 'i')).toBe(false);
  });
  it('spreads 0–1 numbers over a parameter and takes other numbers as they are', () => {
    const doc = { nodes: [mk('n', 'number', { value: 0.5 }), mk('q', 'sequence', { which: 'Primes', n: 4 }), mk('m', 'measure'), mk('t', 'tempo'), mk('u', 'tempo')], edges: [{ id: 'a', from: 'n', fromPort: 'out', to: 't', toPort: 'bpm' }, { id: 'b', from: 'q', fromPort: 'out', to: 'm', toPort: 'x' }, { id: 'c', from: 'm', fromPort: 'n', to: 'u', toPort: 'beatsPerBar' }] as GEdge[] };
    const r = new Evaluator().run(doc);
    expect(r.get('t')!.driven.bpm).toBe(135);
    expect(r.get('u')!.driven.beatsPerBar).toBe(4);
  });
});

it('formulas', () => {
  const f = (s: string, i = 0) => compile(s, ['i'])([i]);
  expect(f('1 + 2 * 3 ^ 2')).toBe(19);
  expect(f('-2 ^ 2')).toBe(-4);
  expect(f('(i*i + 3) % 7', 5)).toBe(0);
  expect(f('i > 2 ? max(1, i) : 0', 4)).toBe(4);
  expect(() => compile('constructor(1)', ['i'])).toThrow(/no function/);
  expect(() => compile('2 +', ['i'])).toThrow(/missing/);
});
