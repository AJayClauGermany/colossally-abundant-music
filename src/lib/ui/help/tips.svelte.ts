/**
 * Hover help. Anything on the page can carry a tip: a short line first, and more if you keep looking.
 * One listener watches the whole page, so hundreds of knobs cost nothing.
 */
import type { Attachment } from 'svelte/attachments';
import type { PortType } from '../../core/types';

export interface Tip {
  title?: string;
  /** Small word next to the title, such as “needed” */ tag?: string;
  /** What it is, in one line. */ text?: string;
  /** What happens at each end of the knob. */ ends?: [low: string, high: string];
  /** Shown after a moment. */ more?: string;
  /** Something to try. Shown after a moment. */ tryIt?: string;
  /** Socket shape and colour next to the title. */ port?: PortType;
  /** Other kinds of wire that fit as well. */ also?: PortType[];
  /** Label and value pairs. */ facts?: [string, string][];
  /** Which parts of the song it moves, 0..1. Shown after a moment. */ moves?: [string, number][];
  /** Shortcut, ready to show. */ keys?: string;
  /** Where to stand, so the tip does not cover what it is about. */ side?: 'left' | 'right';
}
type Source = () => Tip | string | null | undefined;

const own = new WeakMap<Element, Source>();
const finders: [selector: string, find: (el: Element) => Tip | null][] = [];
const WAIT = 420;
const LONGER = 1100;

class Tips {
  on = $state(read());
  /** What is being explained, and where it is on screen. */
  now = $state.raw<{ el: Element; get: Source; box: DOMRect } | null>(null);
  /** The longer version is showing. */ full = $state(false);
  private el: Element | null = null;
  private timer = 0;
  private second = 0;
  private closed = 0;
  /** Clicked, so it needs no explaining until the pointer has been somewhere else */ private done: Element | null = null;

  constructor() {
    window.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && !e.buttons && this.over(e.target as Element, e), { passive: true });
    // Scrolling hides a tip. The next move brings it back, even when the pointer never left.
    window.addEventListener('pointermove', (e) => !this.el && e.pointerType === 'mouse' && !e.buttons && this.over(e.target as Element, e), { passive: true });
    window.addEventListener('pointerdown', (e) => {
      this.hide();
      this.done = this.find(e.target as Element)?.[0] ?? null;
      if (e.pointerType !== 'mouse') this.press(e);
    }, { capture: true, passive: true });
    for (const t of ['wheel', 'scroll', 'blur'] as const) addEventListener(t, () => this.hide(), { capture: true, passive: true });
    window.addEventListener('keydown', (e) => !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && this.hide(), true);
    document.addEventListener('pointerleave', () => this.hide());
    window.addEventListener('focusin', (e) => {
      const t = e.target as Element;
      if (t.matches?.(':focus-visible') && !t.matches('input:not([type=range]):not([type=checkbox]), textarea')) this.over(t);
    });
  }
  setOn(on: boolean) {
    this.on = on;
    try {
      localStorage.setItem('cam.tips', JSON.stringify(on));
    } catch {
      /* only a preference */
    }
    if (!on) this.hide();
  }
  private find(from: Element | null): [Element, Source] | null {
    for (let el = from; el; el = el.parentElement) {
      const s = own.get(el);
      if (s) return [el, s];
      for (const [sel, f] of finders) if (el.matches(sel)) return [el, () => f(el!)];
    }
    return null;
  }
  private over(target: Element, at?: PointerEvent) {
    if (!this.on) return;
    const hit = this.find(target);
    if (hit && hit[0] === this.done) return;
    this.done = null;
    if (hit?.[0] === this.el) return;
    this.hide();
    if (!hit) return;
    this.el = hit[0];
    // Moving along a row of knobs should not mean waiting again at each one.
    this.timer = window.setTimeout(() => this.show(hit, false, at), performance.now() - this.closed < 500 ? 90 : WAIT);
  }
  private press(e: PointerEvent) {
    const hit = this.on && this.find(e.target as Element);
    if (!hit) return;
    this.el = hit[0];
    this.timer = window.setTimeout(() => this.show(hit, true), 520);
    const stop = (m: PointerEvent) => {
      if (m.type === 'pointermove' && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 9) return;
      clearTimeout(this.timer);
      for (const t of ['pointermove', 'pointerup', 'pointercancel'] as const) removeEventListener(t, stop, true);
    };
    for (const t of ['pointermove', 'pointerup', 'pointercancel'] as const) addEventListener(t, stop, true);
  }
  private show([el, get]: [Element, Source], full: boolean, at?: PointerEvent) {
    if (!el.isConnected || !get()) return;
    // A wire's box is mostly empty space, so its tip goes where the pointer is.
    const box = at && el instanceof SVGElement ? new DOMRect(at.clientX - 6, at.clientY - 6, 12, 12) : el.getBoundingClientRect();
    this.full = full;
    this.now = { el, get, box };
    if (!full) this.second = window.setTimeout(() => (this.full = true), LONGER);
  }
  hide() {
    clearTimeout(this.timer);
    clearTimeout(this.second);
    this.el = null;
    if (!this.now) return;
    this.closed = performance.now();
    // Scroll and blur can fire while the page is being redrawn, when nothing may change yet.
    const was = this.now;
    queueMicrotask(() => this.now === was && (this.now = null));
  }
}
function read(): boolean {
  try {
    return localStorage.getItem('cam.tips') !== 'false';
  } catch {
    return true;
  }
}
export const tips = new Tips();

/** Gives an element a tip: `<button {@attach tip('Undo')}>`, or a function for one that changes. */
export const tip = (t: Tip | string | undefined | Source): Attachment => (el) => {
  own.set(el, typeof t === 'function' ? t : () => t);
  return () => own.delete(el);
};
/** Tips for elements this app does not draw itself, such as sockets and wires. */
export function tipFor(selector: string, find: (el: Element) => Tip | null) {
  const f: (typeof finders)[number] = [selector, find];
  finders.push(f);
  return () => void finders.splice(finders.indexOf(f), 1);
}
