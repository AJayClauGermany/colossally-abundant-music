<script lang="ts">
  import { noteName } from '../../core/theory';
  import { tip, type Tip } from '../help/tips.svelte';
  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    whole?: boolean;
    unit?: string;
    /** What to say when someone points at it */ explain?: () => Tip;
    /** Set by a wire: shown but not editable */ driven?: boolean;
    onchange: (v: number) => void;
    def?: number;
  }
  let { label, value, min, max, step, whole = false, unit, explain, driven = false, onchange, def }: Props = $props();
  let typing = $state(false);
  let field = $state<HTMLInputElement>();
  // Whole ranges move in whole steps; others in about 200 steps.
  const s = $derived(step ?? (whole ? 1 : max - min <= 2 ? 0.01 : max - min <= 20 ? 0.05 : 0.5));
  const show = $derived.by(() => {
    if (unit === '%') return `${Math.round(value * 100)}%`;
    if (unit === 'pitch') return noteName(value);
    if (unit === 'semitones') return value > 0 ? `+${value}` : `${value}`;
    return `${Math.round(value * 1000) / 1000}`;
  });
  const at = $derived(Math.max(0, Math.min(1, (value - min) / (max - min || 1))));
  const zero = $derived(min < 0 && max > 0 ? -min / (max - min) : 0);
  function type(e: Event) {
    const raw = (e.currentTarget as HTMLInputElement).value.replace('%', '').replace(',', '.');
    let v = parseFloat(raw);
    typing = false;
    if (!Number.isFinite(v)) return;
    if (unit === '%') v /= 100;
    v = Math.min(max, Math.max(min, whole ? Math.round(v) : v));
    onchange(v);
  }
</script>

<div class={['fader nodrag nopan', { driven }]} {@attach tip(explain)}>
  <div class="fill" style:left="{Math.min(at, zero) * 100}%" style:right="{(1 - Math.max(at, zero)) * 100}%"></div>
  <span class="label">{label}</span>
  {#if typing}
    <!-- svelte-ignore a11y_autofocus -->
    <input bind:this={field} class="type mono" autofocus value={unit === '%' ? Math.round(value * 100) : Math.round(value * 1000) / 1000} aria-label="{label}, type a number" onblur={type} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') field?.blur(); if (e.key === 'Escape') typing = false; }} />
  {:else}
    <input type="range" {min} {max} step={s} {value} disabled={driven} aria-label={label} aria-valuetext={show} oninput={(e) => onchange(Number(e.currentTarget.value))} ondblclick={() => def !== undefined && onchange(def)} />
    <button class="value mono" disabled={driven} onclick={() => (typing = true)}>{show}</button>
  {/if}
</div>

<style>
  .fader { position: relative; display: flex; align-items: center; height: 26px; border-radius: 6px; background: var(--sunk); overflow: hidden; font-size: 12.5px; }
  .fill { position: absolute; inset-block: 0; background: color-mix(in oklab, var(--sun), transparent 45%); border-radius: 2px; }
  .driven .fill { background: color-mix(in oklab, var(--w-number), transparent 70%); }
  .label { position: relative; padding-left: 8px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; }
  input[type='range'] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; }
  .driven input[type='range'] { cursor: default; }
  .value { position: relative; z-index: 1; border: 0; background: none; padding: 0 8px; height: 100%; font-size: 12px; cursor: text; }
  .value:disabled { cursor: default; color: var(--dim); }
  .type { position: relative; z-index: 1; width: 72px; height: 100%; border: 0; padding: 0 8px; text-align: right; background: var(--raise); font-size: 12px; }
  .fader:focus-within { outline: 2px solid var(--leaf); outline-offset: 1px; }
  .fader :focus-visible { outline: none; }
  @media (pointer: coarse) { .fader { height: 34px; } }
</style>
