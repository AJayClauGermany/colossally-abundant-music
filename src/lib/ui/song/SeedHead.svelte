<script lang="ts">
  /** The whole song as a sunflower head: one floret per note, growing outwards in the order they are played. */
  import { untrack } from 'svelte';
  import { DRUMS, GM } from '../../core/gm';
  import { noteName } from '../../core/theory';
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  let { song, live = false, max = 2600 }: { song: Song | null; live?: boolean; max?: number } = $props();
  let box = $state<HTMLCanvasElement>();
  let size = $state(0);
  let tip = $state<{ x: number; y: number; text: string } | null>(null);
  const ANGLE = Math.PI * (3 - Math.sqrt(5));

  const dots = $derived.by(() => {
    if (!song) return [];
    const all = song.tracks.flatMap((t, i) => t.notes.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v, i })));
    all.sort((a, b) => a.t - b.t || a.p - b.p);
    const step = Math.max(1, all.length / max);
    return step === 1 ? all : Array.from({ length: Math.floor(all.length / step) }, (_, k) => all[Math.floor(k * step)]);
  });
  const spread = $derived(size / 2 / Math.sqrt(Math.max(dots.length, 30) + 6) / 1.02);
  const at = (i: number, s: number) => {
    const r = s * Math.sqrt(i + 0.5);
    return [size / 2 + r * Math.cos(i * ANGLE), size / 2 + r * Math.sin(i * ANGLE)] as const;
  };
  const radius = (d: { d: number; v: number; i: number }, s: number) => s * (song!.tracks[d.i].drums ? 0.42 : 0.5 + 0.3 * Math.min(1, d.d / 2)) * (0.72 + 0.4 * d.v);

  let full: HTMLCanvasElement | null = null;
  let faint: HTMLCanvasElement | null = null;
  function layer(alpha: number, s: number, k: number, dark: boolean) {
    const c = document.createElement('canvas');
    c.width = c.height = size * k;
    const x = c.getContext('2d')!;
    x.scale(k, k);
    x.globalAlpha = alpha;
    song!.tracks.forEach((_, i) => {
      x.fillStyle = trackColor(i, dark);
      x.beginPath();
      dots.forEach((d, n) => {
        if (d.i !== i) return;
        const [a, b] = at(n, s);
        const r = radius(d, s);
        x.moveTo(a + r, b);
        x.arc(a, b, r, 0, 7);
      });
      x.fill();
    });
    return c;
  }
  let version = $state(0);
  $effect(() => {
    if (!size || !song) return;
    const k = Math.min(2, devicePixelRatio || 1);
    full = layer(1, spread, k, app.dark);
    faint = live ? layer(0.26, spread, k, app.dark) : null;
    untrack(() => version++);
  });
  /** Number of notes that have started by this beat. */
  function upTo(beat: number) {
    let a = 0;
    let b = dots.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (dots[m].t <= beat) a = m + 1;
      else b = m;
    }
    return a;
  }
  $effect(() => {
    void version;
    const c = box;
    if (!c || !size) return;
    const k = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(size * k)) c.width = c.height = Math.round(size * k);
    const x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    if (!song || !full) return;
    const beat = live ? app.beat : 0;
    if (!live || (!app.player.playing && beat < 0.01)) return void x.drawImage(full, 0, 0);
    x.drawImage(faint!, 0, 0);
    const n = upTo(beat);
    const s = spread;
    x.save();
    x.beginPath();
    const rim = Math.max(0, Math.sqrt(n) - 1.6);
    x.arc((size * k) / 2, (size * k) / 2, s * rim * k, 0, 7);
    x.clip();
    x.drawImage(full, 0, 0);
    x.restore();
    x.scale(k, k);
    // Florets on the rim are drawn one by one, so none is cut in half.
    for (let i = Math.max(0, Math.floor((rim - 0.9) ** 2 * +(rim > 0.9))); i < n; i++) {
      const [a, b] = at(i, s);
      x.fillStyle = trackColor(dots[i].i, app.dark);
      x.beginPath();
      x.arc(a, b, radius(dots[i], s), 0, 7);
      x.fill();
    }
    const drumHold = 0.18;
    for (let i = n - 1; i >= 0 && i > n - 160; i--) {
      const d = dots[i];
      const drums = song.tracks[d.i].drums;
      const left = (d.t + (drums ? drumHold : d.d) - beat) / (drums ? drumHold : Math.max(0.25, d.d));
      if (left <= 0) continue;
      const [a, b] = at(i, s);
      const r = radius(d, s);
      x.fillStyle = trackColor(d.i, app.dark);
      x.globalAlpha = 0.25 * left + 0.08;
      x.beginPath();
      x.arc(a, b, r * (2.2 + 2.2 * left), 0, 7);
      x.fill();
      x.globalAlpha = 1;
      x.beginPath();
      x.arc(a, b, r * (1 + 0.7 * left), 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
  });
  function near(e: PointerEvent) {
    const r = box!.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const i0 = (Math.hypot(mx - size / 2, my - size / 2) / spread) ** 2;
    const span = 40 + 4 * Math.sqrt(i0);
    let best = -1;
    let bd = (spread * 1.6) ** 2;
    for (let i = Math.max(0, Math.floor(i0 - span)); i < Math.min(dots.length, i0 + span); i++) {
      const [a, b] = at(i, spread);
      const q = (a - mx) ** 2 + (b - my) ** 2;
      if (q < bd) ((bd = q), (best = i));
    }
    return best;
  }
  function hover(e: PointerEvent) {
    const i = near(e);
    if (i < 0 || !song) return void (tip = null);
    const d = dots[i];
    const t = song.tracks[d.i];
    const s = song.timing.sections.findLast((x) => x.t <= d.t);
    const sec = app.audio.seconds(d.t);
    const [x, y] = at(i, spread);
    tip = { x, y, text: `${t.drums ? DRUMS[d.p] ?? 'Drum' : `${noteName(d.p)} ${t.name === GM[t.program] ? t.name : t.name.toLowerCase()}`}, ${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}${s ? `, ${s.name}` : ''}` };
  }
</script>

<div class="head" bind:clientWidth={size}>
  {#if live}
    <canvas bind:this={box} style:width="{size}px" style:height="{size}px" aria-label="Every note in the song. Click one to play from there." onpointermove={hover} onpointerleave={() => (tip = null)} onpointerdown={(e) => { const i = near(e); if (i >= 0) { app.audio.seek(dots[i].t); if (!app.player.playing) void app.audio.play(dots[i].t); } }}></canvas>
    {#if tip}<span class={['tip', { low: tip.y < 40 }]} style:left="{Math.max(80, Math.min(size - 80, tip.x))}px" style:top="{tip.y}px">{tip.text}</span>{/if}
  {:else}<canvas bind:this={box} style:width="{size}px" style:height="{size}px" aria-hidden="true"></canvas>{/if}
</div>

<style>
  .head { position: relative; width: 100%; aspect-ratio: 1; }
  canvas { display: block; }
  .tip { position: absolute; translate: -50% calc(-100% - 12px); padding: 4px 9px; border-radius: 7px; background: var(--ink); color: var(--panel); font-size: 12px; white-space: nowrap; pointer-events: none; }
  .tip.low { translate: -50% 16px; }
</style>
