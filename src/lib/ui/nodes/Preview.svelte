<script lang="ts">
  import type { Preview } from '../../core/preview';
  import { app } from '../../state/app.svelte';
  let { preview, height = 44 }: { preview: Preview; height?: number } = $props();
  let box = $state<HTMLCanvasElement>();
  const W = 208;
  const len = $derived('len' in preview ? preview.len : 0);
  // Parts loop under the song, so the playhead wraps.
  const head = $derived(app.player.playing && len > 0 ? (app.beat % len) / len : -1);
  $effect(() => {
    const c = box;
    if (!c) return;
    void app.dark;
    const s = 2;
    const w = W * s;
    const h = height * s;
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!;
    const col = getComputedStyle(c).color;
    x.fillStyle = x.strokeStyle = col;
    const p = preview;
    if (p.type === 'numbers') {
      const lo = Math.min(0, ...p.xs);
      const hi = Math.max(...p.xs, lo + 1e-9);
      const bw = w / p.xs.length;
      p.xs.forEach((v, i) => {
        const y = ((v - lo) / (hi - lo)) * (h - 8);
        x.fillRect(i * bw + (bw > 5 ? 1 : 0), h - 2 - Math.max(3, y), Math.max(1, bw - (bw > 5 ? 2 : 0)), Math.max(3, y));
      });
    } else if (p.type === 'grid') {
      const k = Math.min(w / p.w, h / p.h);
      const cw = w / p.w;
      const ch = h / p.h;
      void k;
      for (let i = 0; i < p.data.length; i++) if (p.data[i]) x.fillRect((i % p.w) * cw, Math.floor(i / p.w) * ch, Math.max(1, cw - 0.8), Math.max(1, ch - 0.8));
    } else if (p.type === 'rhythm') {
      for (let i = 0; i < p.hits.length; i += 3) {
        const a = (p.hits[i] / p.len) * w;
        const d = (p.hits[i + 1] / p.len) * w;
        const v = p.hits[i + 2];
        x.globalAlpha = 0.28;
        x.fillRect(a, h * 0.55, Math.max(2, d - 2), h * 0.45 - 2);
        x.globalAlpha = 1;
        x.fillRect(a, h - 2 - (h - 6) * v, 4, (h - 6) * v);
      }
    } else if (p.type === 'notes') {
      let lo = 127;
      let hi = 0;
      for (let i = 2; i < p.notes.length; i += 3) {
        lo = Math.min(lo, p.notes[i]);
        hi = Math.max(hi, p.notes[i]);
      }
      const n = Math.max(8, hi - lo + 1);
      const nh = Math.max(2.5, (h - 8) / n);
      for (let i = 0; i < p.notes.length; i += 3) x.fillRect((p.notes[i] / p.len) * w, 4 + ((hi - p.notes[i + 2]) / n) * (h - 8), Math.max(2, (p.notes[i + 1] / p.len) * w - 1), nh);
    }
  });
</script>

<div class="pv" style:height="{height}px" style:color="var(--w-{preview.type})">
  {#if preview.type === 'number'}
    <span class="big mono">{Math.abs(preview.x) >= 1e6 ? preview.x.toLocaleString('en') : Math.round(preview.x * 1000) / 1000}</span>
  {:else if preview.type === 'harmony'}
    <div class="chords">{#each preview.chords.slice(0, 8) as c, i (i)}<span>{c.name}</span>{/each}{#if preview.n > 8}<span class="dim">+{preview.n - 8}</span>{/if}</div>
  {:else if preview.type === 'timing'}
    <span class="text">{preview.bpm.length ? `${Math.round(preview.bpm[0][1])} bpm` : ''}{preview.sections ? ` ${preview.sections} sections` : ''}</span>
  {:else if preview.type === 'settings'}
    <span class="text">{preview.n} {preview.n === 1 ? 'setting' : 'settings'}</span>
  {:else}
    <canvas bind:this={box}></canvas>
  {/if}
  {#if head >= 0}<i style:left="{head * 100}%"></i>{/if}
</div>

<style>
  .pv { position: relative; display: flex; align-items: center; border-radius: 6px; background: var(--sunk); overflow: hidden; }
  canvas { width: 100%; height: 100%; }
  .big { padding: 0 9px; font-size: 17px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; }
  .text { padding: 0 9px; font-weight: 600; }
  .chords { display: flex; flex-wrap: wrap; gap: 1px 9px; padding: 3px 9px; font-weight: 600; font-size: 12.5px; line-height: 1.4; max-height: 100%; overflow: hidden; }
  i { position: absolute; inset-block: 0; width: 1.5px; background: var(--ink); }
</style>
