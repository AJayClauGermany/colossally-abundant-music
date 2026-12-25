/** What travels along the wires, in words. The one place that names and explains each kind. */
import { getDef, inputType, type NodeDef, type ParamDef } from '../core/graph';
import type { Preview } from '../core/preview';
import type { PortType } from '../core/types';
import type { App } from '../state/app.svelte';

export const WIRES: Record<PortType, { name: string; shape: string; what: string; fits: string }> = {
  number: { name: 'Number', shape: 'dot', what: 'One value. It turns a knob for you.', fits: 'Fits any knob with a socket.' },
  numbers: { name: 'Numbers', shape: 'diamond', what: 'A list of values, one after another. It can become a tune, a rhythm or loudness.', fits: 'Also fits a plain knob, which then takes the first one.' },
  grid: { name: 'Grid', shape: 'square', what: 'Cells that are on or off. Left to right is time, up is higher.', fits: 'Turn it into notes, drums or rhythm.' },
  rhythm: { name: 'Rhythm', shape: 'three bars', what: 'When things happen and how long they last. It has no notes of its own.', fits: 'Give it to anything that plays.' },
  notes: { name: 'Notes', shape: 'pill', what: 'Music you can hear. Press play on the node to listen.', fits: 'Send it on to change it, or to Listen to hear it in the song.' },
  harmony: { name: 'Chords', shape: 'triangle', what: 'Which notes sound good together, moment by moment. Silent until something plays it.', fits: 'Give the same chords to several parts and they will always agree.' },
  timing: { name: 'Tempo', shape: 'ring', what: 'How fast the song goes, and where its sections are.', fits: 'Goes into Listen.' },
  settings: { name: 'Settings', shape: 'hollow square', what: 'Changes for the Abundant Music node.', fits: 'Several can go into it at once.' },
};
export const WIRE_TYPES = Object.keys(WIRES) as PortType[];

const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const round = (x: number) => String(Math.round(x * 100) / 100);
/** What is flowing right now, in a few words. */
export function flowing(p: Preview | undefined): string {
  if (!p) return '';
  switch (p.type) {
    case 'number': return round(p.x);
    case 'numbers': return p.n ? `${p.xs.slice(0, 6).map(round).join('  ')}${p.n > 6 ? ` … (${p.n})` : ''}` : 'nothing yet';
    case 'grid': return `${p.w} steps by ${p.h} rows`;
    case 'rhythm': return `${some(p.n, 'hit')} in ${some(Math.round(p.len * 100) / 100, 'beat')}`;
    case 'notes': return `${some(p.n, 'note')} in ${some(Math.round(p.len * 100) / 100, 'beat')}`;
    case 'harmony': return `${p.chords.slice(0, 5).map((c) => c.name).join('  ')}${p.n > 5 ? ' …' : ''}`;
    case 'timing': return `${Math.round(p.bpm[0]?.[1] ?? 0)} bpm${p.sections ? `, ${some(p.sections, 'section')}` : ''}`;
    default: return some(p.n, 'setting');
  }
}
export const nodeName = (app: App, id: string) => {
  const n = app.nodes.get(id);
  return n ? (n.title ?? getDef(n.type)?.name ?? n.type) : '';
};
export const inputLabel = (def: NodeDef | undefined, port: string) => (def?.inputs[port] ?? def?.params[port])?.label ?? port;
export const portType = (app: App, id: string, port: string, out: boolean): PortType | undefined => {
  const def = getDef(app.nodes.get(id)?.type ?? '');
  return def && ((out ? def.outputs[port]?.type : inputType(def, port)) ?? undefined);
};
/** A knob's value the way people would say it. */
export function valueWords(d: ParamDef, v: unknown): string {
  if (typeof v === 'number') return d.unit === '%' ? `${Math.round(v * 100)}%` : round(v);
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'string') return v.length > 24 ? `${v.slice(0, 24)}…` : v;
  return '';
}
