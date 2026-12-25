import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { addNode, emptyDoc, link } from '../src/lib/core/doc';
import { allDefs, Evaluator, getDef, type Doc } from '../src/lib/core/graph';
import { connectAll, detach, dissolve, downstream, lazyConnect, merge, offers, replaceNode, swapLinks, unused, upstream } from '../src/lib/core/wrangle';

/** Builds a document from "id:type" names, 300 apart from left to right. */
function make(names: string, params: Record<string, Record<string, unknown>> = {}): Doc {
  let d = emptyDoc();
  names.split(' ').forEach((s, i) => ([d] = addNode(d, s.split(':')[1], i * 300, 0, params[s.split(':')[0]] ?? {}, s.split(':')[0])));
  return d;
}
const wires = (d: Doc) => d.edges.map((e) => `${e.from}.${e.fromPort}>${e.to}.${e.toPort}`).sort();
const wire = (d: Doc, ...list: string[]) => list.reduce((x, s) => {
  const [from, fromPort, to, toPort] = s.split(/[.>]/);
  const n = link(x, { from, fromPort, to, toPort });
  if (n === x) throw new Error(`no wire ${s}`);
  return n;
}, d);

describe('lazy connect', () => {
  it('finds the natural sockets', () => {
    expect(wires(lazyConnect(make('a:chordwalk b:melody'), 'a', 'b')[0])).toEqual(['a.out>b.h']);
    expect(wires(lazyConnect(make('a:random b:playnumbers'), 'a', 'b')[0])).toEqual(['a.out>b.x']);
    expect(wires(lazyConnect(make('a:seed b:random'), 'a', 'b')[0])).toEqual(['a.out>b.seed']);
    expect(wires(lazyConnect(make('a:abundant b:output'), 'a', 'b')[0])).toEqual(['a.all>b.tracks']);
  });
  it('takes the next free socket the second time and never repeats a wire', () => {
    let d = make('a:abundant b:output');
    for (let i = 0; i < 3; i++) [d] = lazyConnect(d, 'a', 'b');
    expect(new Set(wires(d)).size).toBe(3);
  });
  it('refuses loops and nodes that do not fit', () => {
    const d = wire(make('a:echo b:flip'), 'a.out>b.notes');
    expect(offers(d, 'b', 'a')).toEqual([]);
    expect(lazyConnect(make('a:tempo b:echo'), 'a', 'b')[1]).toBeNull();
  });
  it('chains a selection from left to right', () => {
    const [d, n] = connectAll(make('s:seed r:random p:playnumbers o:output'), ['o', 'p', 's', 'r']);
    expect(n).toBe(3);
    expect(wires(d)).toEqual(['p.out>o.tracks', 'r.out>p.x', 's.out>r.seed']);
  });
  it('prefers a free socket, and takes over a busy one rather than an odd one', () => {
    const two = wire(make('a:random b:random c:combine'), 'a.out>c.a');
    expect(wires(lazyConnect(two, 'b', 'c')[0])).toEqual(['a.out>c.a', 'b.out>c.bs']);
    const one = wire(make('a:random b:random c:measure'), 'a.out>c.x');
    expect(wires(lazyConnect(one, 'b', 'c')[0])).toEqual(['b.out>c.x']);
  });
  it('works backwards when nothing fits from left to right', () => {
    expect(wires(connectAll(make('p:playnumbers r:random'), ['p', 'r'])[0])).toEqual(['r.out>p.x']);
    expect(wires(connectAll(make('e:echo m:melody'), ['e', 'm'])[0])).toEqual(['m.out>e.notes']);
  });
  it('only pushes wires out of a chain when asked to', () => {
    const d = wire(make('a:random b:random c:measure'), 'a.out>c.x');
    expect(connectAll(d, ['b', 'c'])[1]).toBe(0);
    expect(wires(connectAll(d, ['b', 'c'], true)[0])).toEqual(['b.out>c.x']);
  });
});

describe('swapping', () => {
  it('trades what two nodes feed, and back again', () => {
    const d = wire(make('a:random b:walk c:playnumbers e:wave'), 'a.out>c.x', 'b.out>c.v');
    const s = swapLinks(d, ['a', 'b']);
    expect(wires(s)).toEqual(['a.out>c.v', 'b.out>c.x']);
    expect(wires(swapLinks(s, ['a', 'b']))).toEqual(wires(d));
  });
  it('trades the two inputs of one node', () => {
    const d = wire(make('a:random b:walk c:combine'), 'a.out>c.a', 'b.out>c.bs');
    expect(wires(swapLinks(d, ['c']))).toEqual(['a.out>c.bs', 'b.out>c.a']);
  });
  it('moves a single wire along', () => {
    const d = wire(make('a:random c:combine'), 'a.out>c.a');
    expect(wires(swapLinks(d, ['c']))).toEqual(['a.out>c.bs']);
    expect(wires(swapLinks(swapLinks(d, ['c']), ['c']))).toEqual(wires(d));
  });
  it('loses nothing when a wire cannot move', () => {
    const d = wire(make('a:random b:echo c:playnumbers e:output'), 'a.out>c.x', 'b.out>e.tracks');
    expect(swapLinks(d, ['a', 'b']).edges.length).toBe(2);
  });
});

it('finds what a node reaches and what is never heard', () => {
  const d = wire(make('s:seed r:random p:playnumbers o:output x:random y:reorder'), 's.out>r.seed', 'r.out>p.x', 'p.out>o.tracks', 'x.out>y.x');
  expect([...downstream(d, ['s'])]).toEqual([['r', 1], ['p', 2], ['o', 3]]);
  expect([...upstream(d, ['p']).keys()]).toEqual(['r', 's']);
  expect(unused(d)).toEqual(['x', 'y']);
  expect(unused(make('x:random'))).toEqual([]);
});

describe('merge', () => {
  it('uses the node that suits the signal', () => {
    const t = (names: string, how: 'mix' | 'add' | 'multiply') => {
      const [d, made] = merge(make(names), ['a', 'b'], how);
      const n = d.nodes.find((x) => x.id === made[0])!;
      return [n.type, n.params.op, d.edges.length];
    };
    expect(t('a:random b:walk', 'add')).toEqual(['combine', 'Add', 2]);
    expect(t('a:number b:number', 'multiply')).toEqual(['combine', 'Multiply', 2]);
    expect(t('a:automaton b:life', 'multiply')).toEqual(['gridmath', 'Both', 2]);
    expect(t('a:euclid b:pulse', 'add')).toEqual(['rhythmops', 'Layer', 2]);
    expect(t('a:chordwalk b:progression', 'mix')).toEqual(['chain-chords', undefined, 2]);
    expect(t('a:drawnotes b:drumbeat', 'mix')).toEqual(['layer', undefined, 2]);
  });
  it('chains when there are more than two, and gives up when nothing matches', () => {
    const [d, made] = merge(make('a:random b:walk c:wave'), ['a', 'b', 'c'], 'add');
    expect([made.length, d.edges.length]).toEqual([2, 4]);
    expect(merge(make('a:random b:drumbeat'), ['a', 'b'], 'mix')[1]).toEqual([]);
  });
  it('only names choices that exist', () => {
    for (const how of ['mix', 'add', 'subtract', 'multiply'] as const) for (const pair of ['a:random b:walk', 'a:automaton b:life', 'a:euclid b:pulse']) {
      const [d, made] = merge(make(pair), ['a', 'b'], how);
      for (const id of made) {
        const n = d.nodes.find((x) => x.id === id)!;
        expect(getDef(n.type)!.params.op.options).toContain(n.params.op);
      }
    }
  });
});

describe('replacing a node', () => {
  it('keeps wires and matching knobs', () => {
    const d = wire(make('s:seed r:random p:playnumbers', { r: { n: 24, lo: 0.2 } }), 's.out>r.seed', 'r.out>p.x');
    const x = replaceNode(d, 'r', 'fractal');
    expect(wires(x)).toEqual(wires(d));
    expect(x.nodes.find((n) => n.id === 'r')!.params).toMatchObject({ n: 24, lo: 0.2 });
    expect(wires(replaceNode(x, 'r', 'random'))).toEqual(wires(d));
  });
  it('survives every pair without breaking the graph', () => {
    const ev = new Evaluator();
    const base = wire(make('s:seed c:chordwalk m:melody e:echo o:output'), 's.out>m.seed', 'c.out>m.h', 'm.out>e.notes', 'e.out>o.tracks');
    for (const def of allDefs()) {
      if (def.type === 'output' || def.type === 'note' || def.type === 'abundant') continue;
      const d = replaceNode(base, 'e', def.type);
      expect(d.nodes.length).toBe(5);
      for (const e of d.edges) expect(getDef(d.nodes.find((n) => n.id === e.from)!.type)!.outputs[e.fromPort], def.type).toBeTruthy();
      ev.run(d);
    }
  });
});

it('takes nodes out and closes the gaps', () => {
  const d = wire(make('a:drawnotes b:echo c:flip o:output'), 'a.out>b.notes', 'b.out>c.notes', 'c.out>o.tracks');
  expect(wires(dissolve(d, ['b', 'c']))).toEqual(['a.out>o.tracks']);
  expect(wires(detach(d, ['b', 'c']))).toEqual(['b.out>c.notes']);
});
