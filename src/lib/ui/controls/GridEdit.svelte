<script lang="ts">
  import type { Grid } from '../../core/types';
  let { value, onchange, driven = false, rowNames }: { value: Grid; onchange: (g: Grid) => void; driven?: boolean; rowNames?: string[] } = $props();
  let box = $state<HTMLCanvasElement>();
  let pen = 1;
  $effect(() => {
    const g = value;
    const c = box;
    if (!c) return;
    c.width = g.w * 12;
    c.height = g.h * 12;
    const x = c.getContext('2d')!;
    const css = getComputedStyle(c);
    const on = css.getPropertyValue('--w-grid');
    const off = css.getPropertyValue('--line');
    for (let i = 0; i < g.w * g.h; i++) {
      x.fillStyle = g.data[i] > 0.5 ? on : off;
      x.globalAlpha = g.data[i] > 0.5 ? 1 : (i % g.w) % 4 === 0 ? 0.75 : 0.45;
      x.fillRect((i % g.w) * 12 + 1, Math.floor(i / g.w) * 12 + 1, 10, 10);
    }
  });
  const at = (e: PointerEvent) => {
    const r = box!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * value.w);
    const y = Math.floor(((e.clientY - r.top) / r.height) * value.h);
    return x < 0 || y < 0 || x >= value.w || y >= value.h ? -1 : y * value.w + x;
  };
  function put(i: number) {
    if (i < 0 || driven || +(value.data[i] > 0.5) === pen) return;
    const data = value.data.slice();
    data[i] = pen;
    onchange({ ...value, data });
  }
  function resize(w: number, h: number) {
    w = Math.max(1, Math.min(128, w));
    h = Math.max(1, Math.min(48, h));
    onchange({ w, h, data: Array.from({ length: w * h }, (_, i) => (Math.floor(i / w) < value.h ? value.data[Math.floor(i / w) * value.w + ((i % w) % value.w)] : 0)) });
  }
</script>

<div class="wrap nodrag nopan">
  <div class="body">
    {#if rowNames}<div class="names">{#each Array.from({ length: value.h }, (_, i) => rowNames[i] ?? '') as n, i (i)}<span>{n}</span>{/each}</div>{/if}
    <canvas class={{ driven }} bind:this={box} style:aspect-ratio="{value.w} / {Math.max(value.h, value.w / 5)}" onpointerdown={(e) => { const i = at(e); if (i < 0) return; box!.setPointerCapture(e.pointerId); pen = value.data[i] > 0.5 ? 0 : 1; put(i); }} onpointermove={(e) => e.buttons && put(at(e))}></canvas>
  </div>
  {#if !driven}
    <div class="row">
      <span class="dim mono">{value.w} × {value.h}</span>
      <button class="mini" onclick={() => resize(value.w / 2, value.h)} aria-label="Half as wide">÷2</button>
      <button class="mini" onclick={() => resize(value.w * 2, value.h)} aria-label="Twice as wide">×2</button>
      {#if !rowNames}<button class="mini" onclick={() => resize(value.w, value.h - 1)} aria-label="One row fewer">−</button><button class="mini" onclick={() => resize(value.w, value.h + 1)} aria-label="One row more">+</button>{/if}
      <button class="mini" onclick={() => onchange({ ...value, data: value.data.map(() => 0) })}>Clear</button>
    </div>
  {/if}
</div>

<style>
  .body { display: flex; gap: 4px; }
  canvas { display: block; width: 100%; min-width: 0; border-radius: 6px; cursor: crosshair; touch-action: none; }
  canvas.driven { opacity: 0.75; cursor: default; }
  .names { display: flex; flex-direction: column; font-size: 10px; color: var(--dim); }
  .names span { flex: 1; display: grid; align-items: center; }
  .row { display: flex; align-items: center; gap: 3px; margin-top: 4px; font-size: 11.5px; }
  .row span { flex: 1; }
  .mini { border: 0; background: var(--sunk); border-radius: 5px; padding: 2px 7px; font-size: 11.5px; }
  .mini:hover { background: var(--line); }
</style>
