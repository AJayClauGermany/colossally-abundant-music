/** The one shared state of the page: the document, its results, and what is playing. */
import '../core/nodes';
import { addNode, canLink, link, pack, paramOf, paste, patchNode, readDoc, remove, setParam, slim, splice, takeApart, tidy, unpack, vary, type Link, type VaryOptions } from '../core/doc';
import { getDef, type Doc, type GEdge, type GNode, type TrackMix } from '../core/graph';
import { abundantDoc, blankDoc } from '../core/presets';
import { addSong, exportMidi, filesOf, fold, importMidi, levelsOf, openUp, packedFile, readLink, type Source } from '../core/songs';
import { compare, type Comparison } from '../core/compare';
import { downstream, upstream } from '../core/wrangle';
import type { Preview } from '../core/preview';
import type { PortType, Song, Track } from '../core/types';
import { Player, type PlayerState } from '../audio/player';
import type { NodeInfo } from './engine.worker';
import { fromAbundantFile } from './files';
import { keep, takeIn } from './shelf';
import { EngineClient } from './worker-client';

export type View = 'song' | 'nodes' | 'explore';
export type Dialog = null | 'start' | 'export' | 'help' | 'settings';
export interface Saved {
  id: string;
  name: string;
  at: number;
  data: string;
}
/** What the last edit did to the song, with the old version kept so it can be heard again. */
export interface Change {
  diff: Comparison | null;
  /** Said instead of a comparison, when there is nothing to compare */ text?: string;
  before: Song | null;
  /** Counts up, so the readout knows it is a new one */ n: number;
}
interface Snapshot {
  doc: Doc;
  tag: string;
  at: number;
}

const store = {
  get<T>(k: string, or: T): T {
    try {
      const s = localStorage.getItem(`cam.${k}`);
      return s === null ? or : (JSON.parse(s) as T);
    } catch {
      return or;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(`cam.${k}`, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};

export class App {
  doc = $state.raw<Doc>(abundantDoc());
  view = $state<View>('song');
  /** Which picture the Song page shows, and which of them have the page to themselves */ look = $state(store.get('look', 'petals'));
  wide = $state.raw<Record<string, boolean>>(store.get('wide', { timeline: true }));
  /** Pixels per beat in the timeline. 0 fits the whole song. */ zoom = $state(store.get('zoom', 0));
  dialog = $state<Dialog>(null);
  /** Which Abundant Music node the settings window is open for */ settingsFor = $state<string | null>(null);
  selection = $state.raw<string[]>([]);
  info = $state.raw<Record<string, NodeInfo>>({});
  previews = $state.raw<Record<string, Record<string, Preview>>>({});
  /** The finished piece */ song = $state.raw<Song | null>(null);
  /** What the player has loaded: the song, or a single node being listened to */ heard = $state.raw<Song | null>(null);
  listening = $state.raw<{ node: string; port?: string; /** A variation being tried out instead of a node */ trial?: Song; label?: string; /** Playing the version before the last edit */ before?: boolean } | null>(null);
  /** For every track of the song, the nodes its notes went through */ makers = $state.raw<string[][]>([]);
  busy = $state(false);
  player = $state<PlayerState>({ playing: false, loading: null });
  beat = $state(0);
  volume = $state(store.get('volume', 0.85));
  repeat = $state(store.get('repeat', false));
  loop = $state.raw<[number, number] | null>(null);
  mixerOpen = $state(false);
  toast = $state<{ text: string; undo?: boolean } | null>(null);
  theme = $state<'auto' | 'light' | 'dark'>(store.get('theme', 'auto'));
  systemDark = $state(matchMedia('(prefers-color-scheme: dark)').matches);
  library = $state.raw<Saved[]>(store.get('library', []));
  seeds = $state.raw<string[]>(store.get('seeds', []));
  /** A wire that would take the node being dragged */ hotWire = $state<string | null>(null);
  /** A menu is open over the canvas and has the keyboard */ popup = $state(false);
  /** The loose end of the wire being dragged */ wiring = $state.raw<{ id: string; port: string; out: boolean; type: PortType } | null>(null);
  /** The kind of wire pointed at in the key, so its wires stand out */ litWire = $state<PortType | null>(null);
  /** Nodes whose result the last edit changed, with how many steps from the edit they are */ ripple = $state.raw<{ n: number; far: Map<string, number> }>({ n: 0, far: new Map() });
  change = $state.raw<Change | null>(null);
  showChanges = $state(store.get('changes', true));
  /** Bumped when the canvas should show everything again. */ fit = $state(0);

  private past = $state.raw<Snapshot[]>([]);
  private future = $state.raw<Doc[]>([]);
  readonly nodes = $derived(new Map(this.doc.nodes.map((n) => [n.id, n])));
  readonly wired = $derived(new Map(this.doc.edges.map((e) => [`${e.to}.${e.toPort}`, e])));
  readonly dark = $derived(this.theme === 'auto' ? this.systemDark : this.theme === 'dark');
  readonly canUndo = $derived(this.past.length > 0);
  readonly canRedo = $derived(this.future.length > 0);
  readonly composer = $derived(this.doc.nodes.find((n) => n.type === 'abundant'));
  readonly problems = $derived(this.doc.nodes.filter((n) => this.info[n.id]?.error));

  /** Everything the chosen nodes feed. */
  readonly fed = $derived(this.selection.length && this.selection.length < 4 ? downstream(this.doc, this.selection) : new Map<string, number>());
  private before: Song | null = null;
  /** The knob that was turned last, for saying why nothing happened */ private touched = '';
  private rippled = 0;

  readonly engine = new EngineClient();
  readonly audio = new Player();
  private running = false;
  private again = false;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.audio.onstate = (s) => (this.player = s);
    this.audio.setVolume(this.volume ** 1.5);
    this.audio.repeat = this.repeat;
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => (this.systemDark = e.matches));
    const draw = () => {
      const b = this.audio.position;
      if (Math.abs(b - this.beat) > 0.004) this.beat = b;
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    this.openStart();
    addEventListener('hashchange', () => this.openHash() && (location.hash = ''));
  }

  // ---------------------------------------------------------------- opening and saving

  private openHash(): boolean {
    const h = new URLSearchParams(location.hash.slice(1));
    try {
      const packed = h.get('song');
      if (packed) {
        this.open(unpack(packed));
        return true;
      }
      const seed = h.get('seed');
      if (seed !== null) {
        this.open(abundantDoc(seed));
        return true;
      }
    } catch {
      this.say('That link is damaged, so it could not be opened');
    }
    return false;
  }
  private openStart() {
    if (!this.openHash()) {
      const saved = store.get<unknown>('doc', null);
      let d = abundantDoc();
      if (saved) {
        try {
          d = readDoc(saved);
        } catch {
          /* start fresh */
        }
      }
      this.doc = d;
      this.evaluate();
    } else history.replaceState(null, '', location.pathname + location.search);
    this.view = store.get('view', 'song');
  }
  setView(v: View) {
    this.view = v;
    store.set('view', v);
  }
  setLook(id: string) {
    this.look = id;
    store.set('look', id);
  }
  setWide(on: boolean) {
    this.wide = { ...this.wide, [this.look]: on };
    store.set('wide', this.wide);
  }
  setZoom(z: number) {
    this.zoom = z;
    store.set('zoom', z);
  }
  /** Swaps in a whole new document. */
  open(doc: Doc, keepPast = false) {
    if (keepPast) this.commit(doc);
    else {
      this.past = [];
      this.future = [];
      this.doc = doc;
      this.evaluate();
    }
    this.selection = [];
    this.before = null;
    this.change = null;
    this.loop = this.audio.loop = null;
    this.stopListening(false);
    this.audio.stop();
    this.fit++;
  }
  save(name = this.doc.name) {
    this.doc = { ...this.doc, name };
    const old = this.library.find((s) => s.name === name);
    const item: Saved = { id: old?.id ?? crypto.randomUUID(), name, at: Date.now(), data: pack(this.doc) };
    const next = [item, ...this.library.filter((s) => s !== old)];
    if (!store.set('library', next)) return this.say('Your browser’s storage is full. Delete a saved song or export this one.');
    this.library = next;
    this.say(`Saved “${name}”`);
  }
  forget(id: string) {
    this.library = this.library.filter((s) => s.id !== id);
    store.set('library', this.library);
  }
  openSaved(s: Saved) {
    this.open(unpack(s.data), true);
    this.say(`Opened “${s.name}”`, true);
  }
  shareLink(): string {
    const d = this.doc;
    const base = location.origin + location.pathname;
    const plain = d.nodes.length === 3 && this.composer && !Object.keys((paramOf(this.composer, 'settings') as object) ?? {}).length && !Object.keys(d.mix).length;
    const seed = d.nodes.find((n) => n.type === 'seed');
    if (plain && seed && d.nodes.some((n) => n.type === 'output' && !Object.keys(slim(d).nodes.find((x) => x.id === n.id)!.params).length)) return `${base}#seed=${encodeURIComponent(paramOf(seed, 'value'))}`;
    return `${base}#song=${pack(d)}`;
  }
  /** MIDI files the song needs that a link can only name */
  readonly named = $derived(filesOf(this.doc));

  // ---------------------------------------------------------------- songs as sources

  /** Reads a MIDI file, a project, or a song of the original site, as something to put into a node. */
  private async read(f: File): Promise<{ src: Source; doc?: Doc }> {
    const name = f.name.replace(/\.[^.]+$/, '');
    if (/\.midi?$/i.test(f.name)) {
      const src = importMidi(new Uint8Array(await f.arrayBuffer()), name);
      if ('file' in src && !keep(src.file)) this.say('Your browser’s storage is full, so this file is only here until you close the page');
      return 'link' in src ? { src, doc: unpack(src.link) } : { src };
    }
    let x: unknown;
    try {
      x = JSON.parse(await f.text());
    } catch {
      throw new Error('That file could not be read. Try a song saved here, a MIDI file, or an Abundant Music song.');
    }
    const am = fromAbundantFile(x);
    takeIn((x as { files?: unknown }).files);
    const doc = am ? { ...abundantDoc(am.seed, am.settings), name: am.name || name } : readDoc(x);
    return { src: { link: pack(doc), name: doc.name }, doc };
  }
  /** Turns a file into a source for a node, or says what is wrong with it. */
  async sourceOf(f: File): Promise<Source | null> {
    try {
      return (await this.read(f)).src;
    } catch (e) {
      this.say((e as Error).message);
      return null;
    }
  }
  /** Fills a node with a song. The same file again may only bring back what was missing. */
  setSource(id: string, src: Source) {
    const old = this.param(id, 'src') as Source | null;
    const lost = old && 'file' in old && this.info[id]?.error ? old : null;
    this.set(id, 'src', src);
    if (lost && 'file' in src && lost.file === src.file) this.evaluate();
    else if (lost) this.say(`This is not the same music as “${lost.name}” was, so the song may sound different`, true);
  }
  /** Puts a song on the canvas as a node. */
  addSource(src: Source, x: number, y: number) {
    const [d, id] = addSong(this.doc, src, x, y);
    this.commit(d);
    this.selection = [id];
    this.say(d.edges.length > this.doc.edges.length || d.edges.some((e) => e.from === id) ? `“${src.name}” is on the canvas and wired up` : `“${src.name}” is on the canvas. Wire any part of it into your song.`, true);
  }
  /** Opens a file as the whole song. */
  async openFile(f: File): Promise<boolean> {
    try {
      const { src, doc } = await this.read(f);
      const midi = 'file' in src || /\.midi?$/i.test(f.name);
      this.open(doc ?? { ...addSong(blankDoc(), src, -340, 0)[0], name: src.name }, true);
      this.say(!midi ? `Opened “${doc!.name}”` : doc ? 'This file remembers how it was made, so here is the whole graph, ready to change' : `Opened “${src.name}”. Its notes stay in this browser.`, true);
      return true;
    } catch (e) {
      this.say((e as Error).message);
      return false;
    }
  }
  /** Opens a pasted link as the whole song. */
  openLink(text: string): boolean {
    const src = readLink(text);
    if (!src || !('link' in src)) return false;
    this.open(unpack(src.link), true);
    this.say(`Opened “${src.name}”`, true);
    return true;
  }
  /** Everything before Listen becomes one node. */
  fold() {
    this.commit(fold(this.doc));
    this.selection = [];
    this.fit++;
    this.say('Your song is now one node. Add others next to it, or open it up again.', true);
  }
  /** Swaps a song for the nodes it is made of. */
  openUp(id: string) {
    const d = openUp(this.doc, id);
    const stays = d.nodes.some((n) => n.id === id);
    this.commit(d);
    this.selection = [];
    this.fit++;
    this.say(stays ? 'Opened up. The folded node stays for the wires that take a single part.' : 'Opened up. These are the nodes that make it.', true);
  }
  /** The song as a MIDI file that can find its way back here. */
  midi(song: Song, title: string): Uint8Array {
    return exportMidi(song, title, this.doc);
  }
  /** The project as text, with the notes of any MIDI file it uses. */
  project(): string {
    const files = Object.fromEntries(this.named.flatMap((f) => (packedFile(f.id) ? [[f.id, packedFile(f.id)!]] : [])));
    return JSON.stringify({ ...slim(this.doc), ...(Object.keys(files).length ? { files } : {}) });
  }
  say(text: string, undo = false) {
    clearTimeout(this.toastTimer);
    this.toast = { text, undo };
    this.toastTimer = setTimeout(() => (this.toast = null), undo ? 7000 : 4000);
  }

  // ---------------------------------------------------------------- editing

  /** Every change goes through here. Quick changes with the same tag share one undo step. */
  commit(doc: Doc, tag = '') {
    if (doc === this.doc) return;
    const now = Date.now();
    const last = this.past[this.past.length - 1];
    const sameStep = !!tag && last?.tag === tag && now - last.at < 1200;
    if (!sameStep) this.past = [...this.past.slice(-150), { doc: this.doc, tag, at: now }];
    else last.at = now;
    this.future = [];
    const music = doc.nodes !== this.doc.nodes || doc.edges !== this.doc.edges;
    // One drag of a slider is one change, so it is compared with the song from before the drag.
    if (music && !sameStep) this.before = this.song;
    this.touched = music && tag.includes('.') ? tag.slice(0, tag.indexOf('.')) : '';
    this.doc = doc;
    if (music) this.evaluate();
    else this.autosave();
  }
  undo() {
    const last = this.past[this.past.length - 1];
    if (!last) return;
    this.past = this.past.slice(0, -1);
    this.future = [...this.future, this.doc];
    this.doc = last.doc;
    this.before = this.song;
    this.touched = '';
    this.toast = null;
    this.evaluate();
    this.applyMix();
  }
  redo() {
    const next = this.future[this.future.length - 1];
    if (!next) return;
    this.future = this.future.slice(0, -1);
    this.past = [...this.past, { doc: this.doc, tag: '', at: 0 }];
    this.doc = next;
    this.before = this.song;
    this.touched = '';
    this.evaluate();
    this.applyMix();
  }
  param(id: string, key: string): any {
    const n = this.nodes.get(id);
    return n && paramOf(n, key);
  }
  set(id: string, key: string, value: unknown) {
    this.commit(setParam(this.doc, id, key, value), `${id}.${key}`);
  }
  patch(id: string, patch: Partial<GNode>, tag = '') {
    this.commit(patchNode(this.doc, id, patch), tag);
  }
  add(type: string, x: number, y: number, params: Record<string, unknown> = {}): GNode {
    const [d, n] = addNode(this.doc, type, x, y, params);
    this.commit(d);
    this.selection = [n.id];
    return n;
  }
  /** Adds a node and wires it to a loose cable end. */
  addLinked(type: string, x: number, y: number, make: (id: string) => Link) {
    const [d, n] = addNode(this.doc, type, x, y);
    this.commit(link(d, make(n.id)));
    this.selection = [n.id];
  }
  /** Drops a node onto a wire: a new one by type, or one already on the canvas that has moved there. */
  addOnWire(wire: string, type: string, x: number, y: number) {
    const [d, n] = addNode(this.doc, type, x, y);
    this.commit(splice(d, wire, n.id));
    this.selection = [n.id];
  }
  moveOntoWire(wire: string, id: string, at: { x: number; y: number }) {
    this.commit(splice(patchNode(this.doc, id, { x: Math.round(at.x), y: Math.round(at.y) }), wire, id));
  }
  link(l: Link) {
    if (canLink(this.doc, l)) this.commit(link(this.doc, l));
  }
  remove(nodes: string[], edges: string[] = []) {
    if (!nodes.length && !edges.length) return;
    this.commit(remove(this.doc, nodes, edges));
    this.selection = this.selection.filter((id) => !nodes.includes(id));
    if (this.listening && nodes.includes(this.listening.node)) this.stopListening();
  }
  move(at: Record<string, { x: number; y: number }>) {
    this.commit({ ...this.doc, nodes: this.doc.nodes.map((n) => (at[n.id] ? { ...n, x: Math.round(at[n.id].x), y: Math.round(at[n.id].y) } : n)) });
  }
  tidy() {
    this.commit(tidy(this.doc));
    this.fit++;
  }
  duplicate(ids = this.selection) {
    const [d, made] = paste(this.doc, this.doc.nodes.filter((n) => ids.includes(n.id)), this.doc.edges);
    this.commit(d);
    this.selection = made;
  }
  paste(text: string) {
    try {
      const c = JSON.parse(text) as { cam: GNode[]; edges: GEdge[] };
      if (!Array.isArray(c.cam)) return false;
      const clean = readDoc({ nodes: c.cam, edges: c.edges });
      const [d, made] = paste(this.doc, clean.nodes, clean.edges);
      this.commit(d);
      this.selection = made;
      return true;
    } catch {
      return false;
    }
  }
  copyText(): string {
    const ids = new Set(this.selection);
    return JSON.stringify({ cam: this.doc.nodes.filter((n) => ids.has(n.id)), edges: this.doc.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) });
  }
  takeApart(id: string) {
    this.commit(takeApart(this.doc, id));
    this.fit++;
    this.say('Every part now has its own wire. Drop any node onto one.', true);
  }
  /** Rolls new dice for some nodes, or for the whole piece when none are given. */
  roll(ids?: string | string[]) {
    const only = ids === undefined ? null : new Set(Array.isArray(ids) ? ids : [ids]);
    const big = () => 1 + Math.floor(Math.random() * 999999);
    const free = (n: GNode, k: string) => !this.wired.has(`${n.id}.${k}`);
    this.commit({
      ...this.doc,
      nodes: this.doc.nodes.map((n) => {
        if (only ? !only.has(n.id) : n.locked) return n;
        const p = { ...n.params };
        for (const [k, d] of Object.entries(getDef(n.type)?.params ?? {})) if (free(n, k) && (d.kind === 'seed' || (n.type === 'seed' && k === 'value'))) p[k] = n.type === 'seed' ? String(big()) : big();
        return { ...n, params: p };
      }),
    });
  }
  vary(seed: number, o: VaryOptions) {
    return vary(this.doc, seed, o);
  }
  /** Where the main seed of the piece lives. */
  readonly mainSeed = $derived.by((): { id: string; key: string } | null => {
    const c = this.composer;
    if (c) {
      const w = this.wired.get(`${c.id}.seed`);
      if (!w) return { id: c.id, key: 'seed' };
      const src = this.nodes.get(w.from);
      if (src?.type === 'seed') return { id: src.id, key: 'value' };
    }
    const s = this.doc.nodes.find((n) => n.type === 'seed');
    return s ? { id: s.id, key: 'value' } : null;
  });
  setSeed(text: string) {
    const m = this.mainSeed;
    if (!m) return;
    const old = String(this.param(m.id, m.key));
    if (old === text) return;
    this.rememberSeed(old);
    this.rememberSeed(text);
    this.set(m.id, m.key, m.key === 'value' ? text : Math.abs(parseInt(text, 10)) || 0);
  }
  rememberSeed(s: string) {
    if (!s || this.seeds[0] === s) return;
    this.seeds = [s, ...this.seeds.filter((x) => x !== s)].slice(0, 40);
    store.set('seeds', this.seeds);
  }

  // ---------------------------------------------------------------- running the graph

  private autosave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => store.set('doc', slim(this.doc)), 400);
  }
  evaluate() {
    this.autosave();
    if (this.running) {
      this.again = true;
      return;
    }
    void this.evalLoop();
  }
  private async evalLoop() {
    this.running = true;
    // An edit always brings you back to the song you are editing.
    if (this.listening?.before) this.listening = null;
    const slow = setTimeout(() => (this.busy = true), 150);
    do {
      this.again = false;
      const doc = this.doc;
      const r = await this.engine.ask({ op: 'eval', doc: { nodes: doc.nodes, edges: doc.edges } });
      if (r.error || !r.nodes) {
        this.say(r.error ?? 'Something went wrong while composing');
        break;
      }
      const pv: typeof this.previews = {};
      for (const [id, n] of Object.entries(r.nodes)) pv[id] = n.previews ?? this.previews[id] ?? {};
      this.previews = pv;
      this.spread(this.info, r.nodes);
      this.info = r.nodes;
      this.makers = r.makers ?? [];
      this.explain(r.song);
      if (r.song !== undefined) {
        const was = this.song;
        this.song = r.song;
        // A loop around a section that no longer exists would only confuse.
        const l = this.loop;
        const around = (s: Song | null) => !!l && !!s?.timing.sections.some((x) => x.t === l[0] && x.t + x.d === l[1]);
        if (l && (l[1] > (this.song?.len ?? 0) || (around(was) && !around(this.song)))) this.setLoop(null);
      }
      if (this.listening) await this.hearNode();
      else if (r.song !== undefined) {
        this.heard = this.song;
        await this.audio.setSong(this.song, this.levels);
      }
    } while (this.again);
    clearTimeout(slow);
    this.busy = false;
    this.running = false;
  }

  /** Notes which nodes gave a different result, so the canvas can show the change travelling along the wires. */
  private spread(old: Record<string, NodeInfo>, now: Record<string, NodeInfo>) {
    const moved = Object.keys(now).filter((id) => old[id] && old[id].key !== now[id].key);
    // Not on every tick of a slider: that would be a flicker, not an explanation.
    if (!moved.length || performance.now() - this.rippled < 900) return;
    this.rippled = performance.now();
    const set = new Set(moved);
    const starts = moved.filter((id) => !this.doc.edges.some((e) => e.to === id && set.has(e.from)));
    const far = downstream(this.doc, starts);
    this.ripple = { n: this.ripple.n + 1, far: new Map(moved.map((id) => [id, far.get(id) ?? 0])) };
  }
  /** Works out what the last edit did to the song. */
  private explain(song: Song | null | undefined) {
    const n = (this.change?.n ?? 0) + 1;
    if (song && this.before && song !== this.before) this.change = { diff: compare(this.before, song), before: this.before, n };
    else if (song === undefined && this.touched && this.before === this.song && this.nodes.has(this.touched) && !this.info[this.touched]?.error) {
      const out = this.doc.nodes.filter((x) => x.type === 'output').map((x) => x.id);
      const heard = out.includes(this.touched) || upstream(this.doc, out).has(this.touched);
      if (this.nodes.get(this.touched)?.type !== 'note') this.change = { diff: null, text: heard ? 'This made no difference here. Try a bigger change, or another seed.' : 'This node is not wired up to Listen yet, so the song stays the same.', before: null, n };
    } else if (song !== undefined) this.change = null;
    this.touched = '';
  }
  setShowChanges(on: boolean) {
    this.showChanges = on;
    store.set('changes', on);
  }
  /** Swaps between the song as it is and as it was before the last edit, without losing the place. */
  async hearBefore(on: boolean) {
    const c = this.change;
    if (!c?.before || !c.diff) return;
    this.listening = on ? { node: '', trial: c.before, label: 'the version before your change', before: true } : null;
    this.heard = on ? c.before : this.song;
    await this.audio.setSong(this.heard, this.levels);
    if (!this.player.playing) await this.audio.play(Math.max(0, Math.floor((c.diff.first - 2) / 4) * 4));
  }

  // ---------------------------------------------------------------- listening

  private async hearNode() {
    const l = this.listening;
    if (!l) return;
    if (l.trial) {
      this.heard = l.trial;
      return this.audio.setSong(l.trial, this.levels);
    }
    const r = await this.engine.ask({ op: 'listen', doc: { nodes: this.doc.nodes, edges: this.doc.edges }, node: l.node, port: l.port });
    if (this.listening !== l) return;
    if (r.error || !r.song) {
      this.say(r.error ?? 'There is nothing to hear from this node');
      this.stopListening();
      return;
    }
    this.heard = r.song;
    await this.audio.setSong(r.song, (t) => ({ vol: t.vol, pan: t.pan }));
  }
  /** Plays just what one node makes. */
  async listen(node: string, port?: string) {
    if (this.listening?.node === node && this.listening.port === port) return this.stopListening();
    this.listening = { node, port };
    const was = this.player.playing;
    if (was) this.audio.pause();
    await this.hearNode();
    if (this.listening) await this.audio.play(0);
  }
  /** Plays a finished variation without touching the document. */
  async tryOut(id: string, label: string, song: Song) {
    if (this.listening?.node === id) return this.stopListening();
    if (this.player.playing) this.audio.pause();
    this.listening = { node: id, trial: song, label };
    await this.hearNode();
    await this.audio.play(0);
  }
  stopListening(back = true) {
    if (!this.listening) return;
    this.listening = null;
    this.audio.stop();
    this.heard = this.song;
    if (back) void this.audio.setSong(this.song, this.levels);
  }
  toggle() {
    if (this.player.playing) this.audio.pause();
    else if (this.heard) void this.audio.play();
    else this.say('Nothing is plugged into Listen yet');
  }
  setVolume(v: number) {
    this.volume = v;
    this.audio.setVolume(v ** 1.5);
    store.set('volume', v);
  }
  setRepeat(on: boolean) {
    this.repeat = this.audio.repeat = on;
    store.set('repeat', on);
  }
  setLoop(l: [number, number] | null) {
    this.loop = this.audio.loop = l;
    if (l && (this.beat < l[0] || this.beat > l[1])) this.audio.seek(l[0]);
  }
  setTheme(t: 'auto' | 'light' | 'dark') {
    this.theme = t;
    store.set('theme', t);
  }

  // ---------------------------------------------------------------- mixing

  /** What a track's fader ends up at, with solos and mutes taken into account. */
  levels = (t: Track): { vol: number; pan: number } => levelsOf(this.doc.mix, t);
  setMix(id: string, patch: TrackMix) {
    const cur = { ...this.doc.mix[id], ...patch };
    for (const k of Object.keys(cur) as (keyof TrackMix)[]) if (cur[k] === undefined || cur[k] === false) delete cur[k];
    const mix = { ...this.doc.mix, [id]: cur };
    if (!Object.keys(cur).length) delete mix[id];
    this.commit({ ...this.doc, mix }, `mix.${id}`);
    this.applyMix();
  }
  resetMix() {
    this.commit({ ...this.doc, mix: {} });
    this.applyMix();
  }
  private applyMix() {
    if (!this.listening) this.audio.setLevels(this.levels);
  }
}

export const app = new App();
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as unknown as { app: App }).app = app;
