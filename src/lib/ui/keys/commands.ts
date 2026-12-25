/**
 * Everything that has a shortcut, in one list. The shortcuts themselves, the quick menu, the hints in tooltips and the
 * page in Help are all made from it. Keys follow Blender and its Node Wrangler wherever the two overlap.
 */
import { formatForDisplay, type RegisterableHotkeyChord } from '@tanstack/svelte-hotkeys';
import { getDef } from '../../core/graph';
import { connectAll, detach, merge, swapLinks, unused, upstream, downstream, type Merge } from '../../core/wrangle';
import { app } from '../../state/app.svelte';
import { LOOKS } from '../views/views';

export interface Command {
  id: string;
  name: string;
  /** The first one is shown; the rest work too. */ keys?: RegisterableHotkeyChord[];
  group: 'Everywhere' | 'Song page' | 'Add and remove' | 'Wire up' | 'Listen and try' | 'Select and look';
  /** Works on every page rather than only on the canvas */ anywhere?: boolean;
  /** Works only while the song is on screen */ song?: boolean;
  /** What it needs, for greying it out */ can?: () => boolean;
  /** Holding the key does it again and again */ repeat?: boolean;
  /** One line for the quick menu and Help */ about?: string;
  run: () => void;
}
/** Things only the canvas can do, filled in while it is open. */
export const canvas: { add?: () => void; replace?: () => void; menu?: () => void; remove?: () => void; focus?: () => void; list?: () => void; side?: () => void } = {};

const chosen = () => app.selection.filter((id) => app.nodes.has(id));
const some = (n: number) => () => chosen().length >= n;
const one = () => (chosen().length === 1 ? app.nodes.get(chosen()[0]) : undefined);
const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function toggle(key: 'bypass' | 'locked', ids = chosen()) {
  const list = ids.filter((id) => app.nodes.get(id)!.type !== 'note' && (key !== 'bypass' || getDef(app.nodes.get(id)!.type)?.pass));
  if (!list.length) return app.say(key === 'bypass' ? 'Only nodes that change something can be skipped' : 'Choose a node first');
  const on = !list.every((id) => app.nodes.get(id)![key]);
  app.commit({ ...app.doc, nodes: app.doc.nodes.map((n) => (list.includes(n.id) ? { ...n, [key]: on || undefined } : n)) });
}
function wire(replace: boolean) {
  const [d, n] = connectAll(app.doc, chosen(), replace);
  if (!n) return app.say(replace ? 'These nodes have nothing that fits together' : 'No free socket fits. Shift J replaces the wires that are there.');
  app.commit(d);
  app.say(`Made ${many(n, 'wire')}`, true);
}
function join(how: Merge) {
  const [d, made] = merge(app.doc, chosen(), how);
  if (!made.length) return app.say('Choose two or more nodes that make the same kind of thing');
  app.commit(d);
  app.selection = made;
}
function grow(way: typeof upstream) {
  app.selection = [...new Set([...chosen(), ...way(app.doc, chosen()).keys()])];
}
function turn(by: number) {
  const at = LOOKS.findIndex((l) => l.id === app.look);
  app.setLook(LOOKS[(at + by + LOOKS.length) % LOOKS.length].id);
}
/** Steps through the main choice of a node, such as the style of a drum beat. */
function step(by: number) {
  const n = one();
  const def = n && getDef(n.type);
  const found = Object.entries(def?.params ?? {}).find(([k, d]) => ['choice', 'program'].includes(d.kind) && !app.wired.has(`${n!.id}.${k}`) && (!d.when || d.when({ ...Object.fromEntries(Object.entries(def!.params).map(([x, y]) => [x, y.def])), ...n!.params })));
  if (!n || !found) return app.say('This node has no list of choices to step through');
  const [k, d] = found;
  const list = d.kind === 'program' ? Array.from({ length: 128 }, (_, i) => i) : d.options!.map((o) => (typeof o === 'string' ? o : o[0]));
  const at = list.indexOf((n.params[k] ?? d.def) as never);
  app.set(n.id, k, list[(at + by + list.length) % list.length]);
}

export const COMMANDS: Command[] = [
  { id: 'play', name: 'Play or pause', keys: ['Space'], group: 'Everywhere', anywhere: true, run: () => app.toggle() },
  { id: 'undo', name: 'Undo', keys: ['Mod+Z'], group: 'Everywhere', anywhere: true, repeat: true, can: () => app.canUndo, run: () => app.undo() },
  { id: 'redo', name: 'Redo', keys: ['Mod+Shift+Z', 'Mod+Y'], group: 'Everywhere', anywhere: true, repeat: true, can: () => app.canRedo, run: () => app.redo() },
  { id: 'save', name: 'Save', keys: ['Mod+S'], group: 'Everywhere', anywhere: true, run: () => app.save() },
  { id: 'compare', name: 'Hear before and after', keys: ['C'], group: 'Everywhere', anywhere: true, about: 'Swaps between the song as it is and as it was before your last change', can: () => !!app.change?.before, run: () => void app.hearBefore(!app.listening?.before) },
  { id: 'help', name: 'Help', keys: ['?', 'F1'], group: 'Everywhere', anywhere: true, run: () => (app.dialog = 'help') },

  { id: 'look', name: 'Next picture', keys: ['V'], group: 'Song page', song: true, about: 'Petals, timeline, spiral and so on', run: () => turn(1) },
  { id: 'lookback', name: 'Previous picture', keys: ['Shift+V'], group: 'Song page', song: true, run: () => turn(-1) },
  { id: 'wide', name: 'Show or hide the settings', keys: ['W'], group: 'Song page', song: true, about: 'Gives the picture the whole page', run: () => app.setWide(!app.wide[app.look]) },

  { id: 'add', name: 'Add a node', keys: ['Shift+A', '/'], group: 'Add and remove', run: () => canvas.add?.() },
  { id: 'replace', name: 'Swap for another kind', keys: ['Shift+S'], group: 'Add and remove', about: 'Keeps the wires and knobs that still fit', can: () => !!one() && one()!.type !== 'note', run: () => canvas.replace?.() },
  { id: 'copy', name: 'Copy in place', keys: ['Shift+D', 'Mod+D'], group: 'Add and remove', can: some(1), run: () => app.duplicate() },
  { id: 'remove', name: 'Delete', keys: ['X', 'Delete', 'Backspace'], group: 'Add and remove', about: 'Nodes and wires. Closes the gap when a node sits in the middle of a wire.', run: () => canvas.remove?.() },
  { id: 'clean', name: 'Delete unused nodes', keys: ['Alt+X'], group: 'Add and remove', about: 'Everything that never reaches Listen', run: () => {
    const ids = unused(app.doc);
    if (!ids.length) return app.say('Every node is in use');
    app.remove(ids);
    app.say(`Deleted ${many(ids.length, 'unused node')}`, true);
  } },
  { id: 'options', name: 'More or fewer options', keys: ['H'], group: 'Add and remove', can: some(1), run: () => {
    const ids = chosen();
    const on = !ids.every((id) => app.nodes.get(id)!.expanded);
    app.commit({ ...app.doc, nodes: app.doc.nodes.map((n) => (ids.includes(n.id) ? { ...n, expanded: on || undefined } : n)) });
  } },

  { id: 'wire', name: 'Wire the chosen nodes together', keys: ['J', 'F'], group: 'Wire up', about: 'From left to right. Press it again for the next wire that fits.', can: some(2), run: () => wire(false) },
  { id: 'rewire', name: 'Wire together, replacing wires', keys: ['Shift+J', 'Shift+F'], group: 'Wire up', can: some(2), run: () => wire(true) },
  { id: 'swap', name: 'Swap wires', keys: ['Alt+S'], group: 'Wire up', about: 'Two nodes trade places. One node trades its two inputs.', can: some(1), run: () => {
    const d = swapLinks(app.doc, chosen());
    if (d === app.doc) app.say('There is nothing to swap here');
    else app.commit(d);
  } },
  { id: 'unplug', name: 'Unplug', keys: ['Alt+D'], group: 'Wire up', about: 'Takes every wire off the chosen nodes', can: some(1), run: () => app.commit(detach(app.doc, chosen())) },
  { id: 'mix', name: 'Join: mix', keys: ['Control+Alt+0'], group: 'Wire up', about: 'Blends numbers, layers notes, alternates rhythms', can: some(2), run: () => join('mix') },
  { id: 'plus', name: 'Join: add', keys: ['Control+Alt+=', 'Control+Alt+A'], group: 'Wire up', can: some(2), run: () => join('add') },
  { id: 'minus', name: 'Join: subtract', keys: ['Control+Alt+-'], group: 'Wire up', can: some(2), run: () => join('subtract') },
  { id: 'times', name: 'Join: multiply', keys: ['Control+Alt+8'], group: 'Wire up', can: some(2), run: () => join('multiply') },

  { id: 'hear', name: 'Listen to just this', keys: ['P'], group: 'Listen and try', can: some(1), run: () => hear(chosen()[0]) },
  { id: 'skip', name: 'Skip or use again', keys: ['M'], group: 'Listen and try', about: 'Hear the song without a node, while it stays in place', can: some(1), run: () => toggle('bypass') },
  { id: 'roll', name: 'Roll the chosen nodes', keys: ['R'], group: 'Listen and try', can: some(1), run: () => app.roll(chosen()) },
  { id: 'rollall', name: 'Roll everything', keys: ['Shift+R'], group: 'Listen and try', run: () => app.roll() },
  { id: 'lock', name: 'Lock or unlock', keys: ['K'], group: 'Listen and try', about: 'Dice leave a locked node alone', can: some(1), run: () => toggle('locked') },
  { id: 'next', name: 'Next choice', keys: ['Alt+ArrowDown'], group: 'Listen and try', about: 'Steps through styles, scales or instruments', repeat: true, can: () => !!one(), run: () => step(1) },
  { id: 'prev', name: 'Previous choice', keys: ['Alt+ArrowUp'], group: 'Listen and try', repeat: true, can: () => !!one(), run: () => step(-1) },

  { id: 'all', name: 'Select everything', keys: ['A', 'Mod+A'], group: 'Select and look', run: () => (app.selection = app.doc.nodes.map((n) => n.id)) },
  { id: 'none', name: 'Select nothing', keys: ['Alt+A', 'Escape'], group: 'Select and look', can: some(1), run: () => (app.selection = []) },
  { id: 'feeds', name: 'Select what feeds this', keys: ['L'], group: 'Select and look', can: some(1), run: () => grow(upstream) },
  { id: 'fed', name: 'Select what this changes', keys: ['Shift+L'], group: 'Select and look', can: some(1), run: () => grow(downstream) },
  { id: 'fit', name: 'See everything', keys: ['Home', '0'], group: 'Select and look', run: () => app.fit++ },
  { id: 'focus', name: 'Zoom to the chosen nodes', keys: ['.'], group: 'Select and look', can: some(1), run: () => canvas.focus?.() },
  { id: 'tidy', name: 'Tidy up', keys: ['Shift+T'], group: 'Select and look', run: () => app.tidy() },
  { id: 'list', name: 'Show or hide the node list', keys: ['T'], group: 'Select and look', run: () => canvas.list?.() },
  { id: 'side', name: 'Show or hide node details', keys: ['N'], group: 'Select and look', run: () => canvas.side?.() },
  { id: 'menu', name: 'Quick menu', keys: ['Shift+W'], group: 'Select and look', about: 'All of these, next to the pointer. A right-click opens it too.', run: () => canvas.menu?.() },
];
export const GROUPS = [...new Set(COMMANDS.map((c) => c.group))];
export const command = (id: string) => COMMANDS.find((c) => c.id === id)!;
/** The shortcut the way this computer writes it. */
export const keysOf = (id: string): string | undefined => {
  const k = command(id).keys?.[0];
  return k && show(k);
};
export const show = (k: RegisterableHotkeyChord) => formatForDisplay(k).replace('␣', 'Space');

/** Listens to a node; again moves on to its next output, and past the last one it stops. */
export function hear(id: string) {
  const n = app.nodes.get(id);
  const outs = Object.entries(getDef(n?.type ?? '')?.outputs ?? {}).filter(([, o]) => !['number', 'timing', 'settings'].includes(o.type)).map(([k]) => k);
  if (n?.type === 'output') {
    app.stopListening();
    return app.toggle();
  }
  if (!outs.length) return app.say('This node makes nothing you can hear on its own');
  const at = app.listening?.node === id ? outs.indexOf(app.listening.port ?? outs[0]) : -1;
  if (at === outs.length - 1) app.stopListening();
  else void app.listen(id, outs[at + 1]);
}
/** What the mouse can do with the right button, for Help. */
export const GESTURES: [string, string][] = [
  ['Right-drag, node to node', 'Wires the best match, no need to aim for sockets'],
  ['Shift right-drag', 'The same, but you choose the sockets'],
  ['Ctrl right-drag', 'Cuts every wire you cross'],
  ['Ctrl Shift right-drag', 'Joins two nodes'],
  ['Ctrl Shift click', 'Listens to a node, then to its next output'],
  ['Shift drag', 'Selects several nodes'],
  ['Double-click', 'Adds a node there'],
];
