<script lang="ts">
  let { value, onchange, driven = false }: { value: number[]; onchange: (v: number[]) => void; driven?: boolean } = $props();
  let box = $state<HTMLDivElement>();
  let last = -1;
  function paint(e: PointerEvent) {
    if (driven || !box) return;
    const r = box.getBoundingClientRect();
    const i = Math.max(0, Math.min(value.length - 1, Math.floor(((e.clientX - r.left) / r.width) * value.length)));
    const v = Math.round(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) * 100) / 100;
    const next = value.slice();
    // Fill in the bars skipped by a fast drag.
    if (last >= 0 && Math.abs(i - last) > 1) {
      const from = next[last];
      const n = Math.abs(i - last);
      for (let k = 1; k <= n; k++) next[last + Math.sign(i - last) * k] = from + ((v - from) * k) / n;
    }
    next[i] = v;
    last = i;
    onchange(next);
  }
  const resize = (n: number) => onchange(Array.from({ length: Math.max(1, Math.min(128, n)) }, (_, i) => value[i % value.length]));
</script>

<div class="wrap nodrag nopan">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bars" bind:this={box} onpointerdown={(e) => { box!.setPointerCapture(e.pointerId); last = -1; paint(e); }} onpointermove={(e) => e.buttons && paint(e)} onpointerup={() => (last = -1)}>
    {#each value as v, i (i)}<i style:height="{Math.max(2, Math.min(1, v) * 100)}%"></i>{/each}
  </div>
  <div class="row">
    <span class="dim mono">{value.length} bars</span>
    <button class="mini" onclick={() => resize(value.length - 1)} aria-label="One bar fewer">−</button>
    <button class="mini" onclick={() => resize(value.length + 1)} aria-label="One bar more">+</button>
    <button class="mini" onclick={() => resize(value.length * 2)}>×2</button>
    <button class="mini" onclick={() => onchange(value.map(() => Math.round(Math.random() * 100) / 100))}>Random</button>
  </div>
</div>

<style>
  .bars { display: flex; align-items: flex-end; gap: 1px; height: 58px; padding: 2px; border-radius: 6px; background: var(--sunk); cursor: crosshair; touch-action: none; }
  i { flex: 1; min-width: 1px; background: var(--w-numbers); border-radius: 1.5px 1.5px 0 0; pointer-events: none; }
  .row { display: flex; align-items: center; gap: 3px; margin-top: 4px; font-size: 11.5px; }
  .row span { flex: 1; }
  .mini { border: 0; background: var(--sunk); border-radius: 5px; padding: 2px 7px; font-size: 11.5px; }
  .mini:hover { background: var(--line); }
</style>
