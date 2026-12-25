/** Right-button gestures from Blender's Node Wrangler: drag between nodes to wire them, or across wires to cut them. */
import { canLink } from '../../core/doc';
import { between, lazyConnect, merge, type Offer } from '../../core/wrangle';
import { getDef } from '../../core/graph';
import { app } from '../../state/app.svelte';
import { inputLabel } from '../wires';

export interface Gesture {
  kind: 'wire' | 'pick' | 'cut' | 'join';
  from: string | null;
  over: string | null;
  points: [number, number][];
  /** What would happen if you let go now */ text: string;
  /** Wires crossed so far */ hit: string[];
}
const NAMES = { wire: 'connect', pick: 'choose sockets', cut: 'cut wires', join: 'join' };

export const nodeAt = (x: number, y: number): string | null => {
  for (const el of document.elementsFromPoint(x, y)) {
    const n = el.closest<HTMLElement>('.svelte-flow__node');
    if (n?.dataset.id && app.nodes.get(n.dataset.id)?.type !== 'note') return n.dataset.id;
  }
  return null;
};
const label = (o: Offer) => `${getDef(app.nodes.get(o.from)!.type)!.outputs[o.fromPort].label} → ${inputLabel(getDef(app.nodes.get(o.to)!.type), o.toPort)}${o.replaces ? ', replacing its wire' : ''}`;

/** The best wire between two nodes, whichever way it runs. */
export const bestWire = (a: string, b: string): Offer | null => between(app.doc, a, b)[0] ?? null;
export const allWires = (a: string, b: string) => between(app.doc, a, b);
export { label as wireLabel };

function crossed([ax, ay]: [number, number], [bx, by]: [number, number], pane: HTMLElement): string[] {
  const r: string[] = [];
  for (const g of pane.querySelectorAll<SVGGElement>('.svelte-flow__edge')) {
    const path = g.querySelector<SVGPathElement>('.svelte-flow__edge-path');
    const m = path?.getScreenCTM();
    if (!path || !m || !g.dataset.id) continue;
    const box = path.getBoundingClientRect();
    if (Math.max(ax, bx) < box.left - 2 || Math.min(ax, bx) > box.right + 2 || Math.max(ay, by) < box.top - 2 || Math.min(ay, by) > box.bottom + 2) continue;
    const len = path.getTotalLength();
    const n = Math.max(8, Math.min(40, Math.ceil(len / 24)));
    let p = path.getPointAtLength(0).matrixTransform(m);
    for (let i = 1; i <= n; i++) {
      const q = path.getPointAtLength((len * i) / n).matrixTransform(m);
      const side = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
      if (side(ax, ay, bx, by, p.x, p.y) * side(ax, ay, bx, by, q.x, q.y) < 0 && side(p.x, p.y, q.x, q.y, ax, ay) * side(p.x, p.y, q.x, q.y, bx, by) < 0) {
        r.push(g.dataset.id);
        break;
      }
      p = q;
    }
  }
  return r;
}

/** Follows one right-button drag. `show` gets every step, `menu` a plain click, `pick` the two nodes when sockets are chosen by hand. */
export function follow(e: PointerEvent, pane: HTMLElement, on: { show: (g: Gesture | null) => void; menu: (x: number, y: number) => void; pick: (a: string, b: string, x: number, y: number) => void }) {
  const cmd = e.ctrlKey || e.metaKey;
  const kind: Gesture['kind'] = cmd && e.shiftKey ? 'join' : cmd ? 'cut' : e.shiftKey ? 'pick' : 'wire';
  const from = nodeAt(e.clientX, e.clientY);
  const g: Gesture = { kind, from, over: null, points: [[e.clientX, e.clientY]], text: '', hit: [] };
  let moved = false;
  const end = () => {
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', esc, true);
    on.show(null);
  };
  const move = (m: PointerEvent) => {
    const at: [number, number] = [m.clientX, m.clientY];
    const last = g.points[g.points.length - 1];
    if (!moved && Math.hypot(at[0] - last[0], at[1] - last[1]) < 6) return;
    moved = true;
    if (kind === 'cut') {
      if (Math.hypot(at[0] - last[0], at[1] - last[1]) < 5) return;
      for (const id of crossed(last, at, pane)) if (!g.hit.includes(id)) g.hit.push(id);
      g.points.push(at);
      g.text = g.hit.length ? `Cut ${g.hit.length} ${g.hit.length === 1 ? 'wire' : 'wires'}` : '';
    } else if (from) {
      g.points = [g.points[0], at];
      const over = nodeAt(...at);
      g.over = over === from ? null : over;
      if (!g.over) g.text = `Drag to another node to ${NAMES[kind]}`;
      else if (kind === 'join') g.text = merge(app.doc, [from, g.over], 'mix')[1].length ? 'Join these two' : 'These two cannot be joined';
      else {
        const o = bestWire(from, g.over);
        g.text = !o ? 'Nothing fits between these two' : kind === 'pick' ? 'Let go to choose the sockets' : label(o);
      }
    }
    on.show({ ...g });
  };
  const up = (u: PointerEvent) => {
    end();
    if (!moved) return kind === 'wire' ? on.menu(u.clientX, u.clientY) : undefined;
    if (kind === 'cut') return app.remove([], g.hit);
    if (!from || !g.over) return;
    if (kind === 'pick') return allWires(from, g.over).length ? on.pick(from, g.over, u.clientX, u.clientY) : app.say('Nothing fits between these two');
    if (kind === 'join') {
      const [d, made] = merge(app.doc, [from, g.over], 'mix');
      if (!made.length) return app.say('These two make different kinds of things, so they cannot be joined');
      app.commit(d);
      app.selection = made;
      return;
    }
    const o = bestWire(from, g.over);
    if (!o || !canLink(app.doc, o)) return app.say('Nothing fits between these two');
    app.commit(lazyConnect(app.doc, from, g.over)[0]);
  };
  const cancel = () => end();
  const esc = (k: KeyboardEvent) => {
    if (k.key !== 'Escape') return;
    k.stopPropagation();
    end();
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('keydown', esc, true);
}
