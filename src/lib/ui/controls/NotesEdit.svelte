<script lang="ts">
  import { readMidi } from '../../core/midi';
  import { noteName } from '../../core/theory';
  import type { Clip } from '../../core/types';
  import { app } from '../../state/app.svelte';
  let { value, onchange }: { value: Clip; onchange: (c: Clip) => void } = $props();
  let box = $state<HTMLCanvasElement>();
  let drag: { i: number; t: number; p: number; mode: 'move' | 'size'; x: number; y: number; d: number } | null = null;
  const STEP = 0.25;
  const drawn = $derived(value.notes.length <= 400);
  const range = $derived.by(() => {
    const ps = value.notes.map((n) => n.p);
    const lo = Math.min(60, ...ps) - 3;
    const hi = Math.max(72, ...ps) + 3;
    return { lo, hi, n: hi - lo + 1 };
  });
  const W = 480;
  const H = 240;
  $effect(() => {
    const c = box;
    if (!c) return;
    const x = c.getContext('2d')!;
    const css = getComputedStyle(c);
    x.clearRect(0, 0, W, H);
    const h = H / range.n;
    for (let p = range.lo; p <= range.hi; p++) {
      const black = [1, 3, 6, 8, 10].includes(p % 12);
      x.globalAlpha = black ? 0.5 : p % 12 === 0 ? 0.28 : 0;
      x.fillStyle = css.getPropertyValue('--line');
      x.fillRect(0, (range.hi - p) * h, W, h);
    }
    x.globalAlpha = 0.6;
    for (let t = 0; t <= value.len; t++) x.fillRect((t / value.len) * W, 0, t % 4 === 0 ? 2 : 0.7, H);
    x.fillStyle = css.getPropertyValue('--w-notes');
    for (const n of value.notes) {
      x.globalAlpha = 0.45 + 0.55 * n.v;
      x.fillRect((n.t / value.len) * W + 0.5, (range.hi - n.p) * h + 0.5, Math.max(2, (n.d / value.len) * W - 1), Math.max(1.5, h - 1));
    }
  });
  function at(e: PointerEvent | MouseEvent) {
    const r = box!.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * value.len;
    const p = range.hi - Math.floor(((e.clientY - r.top) / r.height) * range.n);
    const i = value.notes.findLastIndex((n) => n.p === p && t >= n.t && t < n.t + n.d);
    return { t, p, i, edge: i >= 0 && (value.notes[i].t + value.notes[i].d - t) / value.len < 0.025 };
  }
  function down(e: PointerEvent) {
    if (!drawn || e.button) return;
    box!.setPointerCapture(e.pointerId);
    const a = at(e);
    let i = a.i;
    let notes = value.notes;
    if (i < 0) {
      notes = [...notes, { t: Math.max(0, Math.floor(a.t / STEP) * STEP), d: 1, p: a.p, v: 0.75 }];
      i = notes.length - 1;
      onchange({ ...value, notes });
    }
    drag = { i, t: notes[i].t, p: notes[i].p, d: notes[i].d, mode: a.i < 0 || a.edge ? 'size' : 'move', x: a.t, y: a.p };
  }
  function moveTo(e: PointerEvent) {
    if (!drag || !e.buttons) return;
    const a = at(e);
    const n = { ...value.notes[drag.i] };
    if (drag.mode === 'size') n.d = Math.max(STEP, Math.round((drag.d + a.t - drag.x) / STEP) * STEP);
    else {
      n.t = Math.max(0, Math.min(value.len - STEP, Math.round((drag.t + a.t - drag.x) / STEP) * STEP));
      n.p = Math.max(12, Math.min(115, drag.p + a.p - drag.y));
    }
    onchange({ ...value, notes: value.notes.map((m, i) => (i === drag!.i ? n : m)) });
  }
  async function file(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      const { clip } = readMidi(new Uint8Array(await f.arrayBuffer()));
      onchange(clip);
      app.say(`Opened ${f.name}: ${clip.notes.length} notes`);
    } catch (err) {
      app.say((err as Error).message);
    }
  }
  const resize = (len: number) => onchange({ ...value, len, notes: value.notes.filter((n) => n.t < len) });
</script>

<div class="nodrag nopan">
  <canvas bind:this={box} width={W} height={H} onpointerdown={down} onpointermove={moveTo} onpointerup={() => (drag = null)} ondblclick={(e) => { const i = at(e).i; if (i >= 0 && drawn) onchange({ ...value, notes: value.notes.filter((_, k) => k !== i) }); }} title="Click to add, drag to move, drag the right edge to stretch, double-click to remove"></canvas>
  <div class="row">
    <span class="dim">{value.notes.length} notes, {noteName(range.lo + 3)}–{noteName(range.hi - 3)}</span>
    <button class="mini" onclick={() => resize(Math.max(1, value.len / 2))}>÷2</button>
    <button class="mini" onclick={() => resize(value.len * 2)}>×2</button>
    <button class="mini" onclick={() => onchange({ len: value.len, notes: [] })}>Clear</button>
    <label class="mini">MIDI…<input class="sr" type="file" accept=".mid,.midi,audio/midi" onchange={file} /></label>
  </div>
</div>

<style>
  canvas { display: block; width: 100%; height: 116px; border-radius: 6px; background: var(--sunk); cursor: crosshair; touch-action: none; }
  .row { display: flex; align-items: center; gap: 3px; margin-top: 4px; font-size: 11.5px; }
  .row span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini { border: 0; background: var(--sunk); border-radius: 5px; padding: 2px 7px; font-size: 11.5px; cursor: pointer; }
  .mini:hover { background: var(--line); }
</style>
