import { describe, expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { amChoiceKeys, amChoices } from '../src/lib/core/abundant/choices';
import { amSchema } from '../src/lib/core/abundant/settings';
import { choiceKeys, choicesOf } from '../src/lib/core/choices';
import { allDefs, Evaluator, getDef, type GNode } from '../src/lib/core/graph';
import { tryOptions } from '../src/lib/core/options';
import type { Clip } from '../src/lib/core/types';

describe('every option says what it means', () => {
  it('in every list of every node', () => {
    const silent: string[] = [];
    for (const d of allDefs())
      for (const [k, p] of Object.entries(d.params)) {
        if (p.kind !== 'choice') continue;
        const list = choicesOf(d.type, k, p).filter((c) => !c.about);
        // Note names speak for themselves, and these two lists borrow the words of the settings they name.
        if (/key/i.test(k) && list.every((c) => /^[A-G][♯♭]?$/.test(c.label))) continue;
        if (['am-setting.what', 'am-seed.what'].includes(`${d.type}.${k}`)) continue;
        silent.push(...list.map((c) => `${d.type}.${k}: ${c.label}`));
      }
    expect(silent).toEqual([]);
  });
  it('has no words left over from renamed options', () => {
    const lost: string[] = [];
    for (const [id, lines] of Object.entries(choiceKeys.own)) {
      const [type, key] = [id.slice(0, id.lastIndexOf('.')), id.slice(id.lastIndexOf('.') + 1)];
      const def = getDef(type)?.params[key];
      const labels = def ? choicesOf(type, key, def).map((c) => c.label) : [];
      for (const l of Object.keys(lines)) if (!labels.includes(l) && !(id === 'snap.grid' && /2|Whole/.test(l))) lost.push(`${id}: ${l}`);
    }
    expect(lost).toEqual([]);
  });
  it('for every instrument and drum', () => {
    expect(choiceKeys.sounds).toBe(true);
    expect(choiceKeys.drums).toBe(true);
  });
  it('in every list of the Abundant Music settings', () => {
    for (const e of Object.keys(amSchema.enums)) expect(amChoices(e).filter((c) => !c.about).map((c) => `${e}: ${c.label}`)).toEqual([]);
    for (const [e, lines] of Object.entries(amChoiceKeys)) expect(Object.keys(lines).filter((l) => !amSchema.enums[e].some(([, n]) => n === l))).toEqual([]);
  });
});

describe('the words are true', () => {
  const chords: GNode = { id: 'h', type: 'progression', x: 0, y: 0, params: { preset: 'Drone' } };
  const play = (type: string, params: Record<string, unknown>, port = 'h') => new Evaluator().run({ nodes: [chords, { id: 'n', type, x: 0, y: 0, params }], edges: [{ id: 'e', from: 'h', fromPort: 'out', to: 'n', toPort: port }] }).get('n')!.out.out as Clip;
  const heights = (c: Clip, n: number) => c.notes.slice(0, n).map((x) => x.p);
  it('Alberti goes lowest, highest, middle, highest', () => {
    const [a, b, c, d] = heights(play('arp', { dir: 'Alberti', size: 3 }), 4);
    expect(a < c && c < b && b === d).toBe(true);
  });
  it('up, down, there and back, and inside out', () => {
    const up = heights(play('arp', { dir: 'Up', size: 5 }), 5);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(heights(play('arp', { dir: 'Down', size: 5 }), 5)).toEqual([...up].reverse());
    expect(heights(play('arp', { dir: 'Up and down', size: 5 }), 9)).toEqual([...up, ...up.slice(0, 4).reverse()]);
    const out = heights(play('arp', { dir: 'Inside out', size: 5 }), 5).map((p) => Math.abs(up.indexOf(p) - 2));
    expect(out).toEqual([0, 1, 1, 2, 2]);
  });
  it('reggae bass leaves the first beat empty, and off-beat chords fall between beats', () => {
    expect(play('bass', { style: 'Reggae' }).notes.some((n) => n.t % 4 === 0)).toBe(false);
    expect(play('playchords', { style: 'Off-beat' }).notes.every((n) => n.t % 1 === 0.5)).toBe(true);
  });
  it('tresillo is long, long, short, and the claves split three and two', () => {
    const hits = (which: string) => (new Evaluator().run({ nodes: [{ id: 'n', type: 'clave', x: 0, y: 0, params: { which } }], edges: [] }).get('n')!.out.out as { hits: { t: number }[] }).hits.map((h) => h.t);
    expect(hits('Tresillo')).toEqual([0, 0.75, 1.5]);
    expect(hits('Son clave 3-2').filter((t) => t < 2)).toHaveLength(3);
    expect(hits('Son clave 2-3').filter((t) => t < 2)).toHaveLength(2);
    expect(hits('Samba necklace')).toHaveLength(9);
    expect(hits('Cinquillo')).toHaveLength(5);
    expect(hits('West African bell')).toHaveLength(7);
    expect(hits('Charleston')).toEqual([0, 1.5]);
  });
});

describe('pictures of the options', () => {
  const doc = { nodes: [{ id: 'h', type: 'progression', x: 0, y: 0, params: {} }, { id: 'a', type: 'arp', x: 0, y: 0, params: { step: 0.5 } }] as GNode[], edges: [{ id: 'e', from: 'h', fromPort: 'out', to: 'a', toPort: 'h' }] };
  it('gives one for each, short enough to read', () => {
    const list = tryOptions(doc, 'a', 'dir');
    expect(list).toHaveLength(7);
    expect(list.every((p) => p?.type === 'notes' && p.len <= 8 && p.notes.length > 9)).toBe(true);
    expect(JSON.stringify(list[4])).not.toBe(JSON.stringify(list[0]));
  });
  it('shows nothing rather than an error when something is missing', () => {
    expect(tryOptions({ nodes: doc.nodes, edges: [] }, 'a', 'dir')).toEqual(Array(7).fill(null));
    expect(tryOptions(doc, 'gone', 'dir')).toEqual([]);
  });
  it('gives every drum a row of its own', () => {
    const list = tryOptions({ nodes: [{ id: 'd', type: 'drumbeat', x: 0, y: 0, params: {} }], edges: [] }, 'd', 'style');
    expect(list.every((p) => p?.type === 'notes' && p.notes.every((x, i) => i % 3 !== 2 || (x % 2 === 1 && x < 24)))).toBe(true);
  });
  it('leaves the document alone', () => expect(doc.nodes[1].params).toEqual({ step: 0.5 }));
});
