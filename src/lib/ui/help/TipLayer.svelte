<script lang="ts">
  /** Draws whatever is being explained. It sits in the browser's top layer, so it also shows over open windows. */
  import { WIRES } from '../wires';
  import Socket from '../Socket.svelte';
  import { tips, type Tip } from './tips.svelte';
  const raw = $derived(tips.now?.get());
  const tip = $derived<Tip | null>(typeof raw === 'string' ? { text: raw } : (raw ?? null));
  const hasMore = $derived(!!tip && !!(tip.more || tip.tryIt || tip.moves?.length));
  const WORD = ['', 'a little', 'some', 'a lot'];

  function place(el: HTMLElement) {
    const now = tips.now;
    if (!now) return;
    el.showPopover?.();
    const go = () => {
      const { box } = now;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const side = tip?.side;
      let x = box.left + Math.min(box.width / 2, 150) - w / 2;
      let y = box.bottom + 9;
      if (side) {
        x = side === 'left' ? box.left - w - 12 : box.right + 12;
        if (x < 8) x = box.right + 12;
        if (x + w > innerWidth - 8) x = box.left - w - 12;
        y = box.top + box.height / 2 - 22;
        if (x < 8) ((x = 8), (y = box.bottom + 9));
      }
      if (y + h > innerHeight - 8) y = side ? innerHeight - h - 8 : box.top - h - 9;
      el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`;
      el.style.top = `${Math.max(8, y)}px`;
      el.style.visibility = 'visible';
    };
    go();
    // The longer version may not fit where the short one did.
    const ro = new ResizeObserver(go);
    ro.observe(el);
    return () => ro.disconnect();
  }
</script>

{#if tip && tips.now}
  {#key tips.now}
    <div class={['tip', { full: tips.full && hasMore }]} popover="manual" role="tooltip" {@attach place}>
      {#if tip.title || tip.keys}
        <div class="head">{#if tip.port}<Socket type={tip.port} />{/if}<b>{tip.title}</b>{#if tip.tag}<span class="tag">{tip.tag}</span>{/if}{#if tip.keys}<kbd>{tip.keys}</kbd>{/if}</div>
      {/if}
      {#if tip.text}<p>{tip.text}</p>{/if}
      {#if tip.ends}<div class="ends"><span>{tip.ends[0]}</span><i></i><span>{tip.ends[1]}</span></div>{/if}
      {#if tip.facts?.length}<dl>{#each tip.facts as [k, v], i (i)}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>{/if}
      {#if tip.also?.length}<div class="also"><span>Also takes</span>{#each tip.also as t (t)}<span class="one"><Socket type={t} size={10} />{WIRES[t].name}</span>{/each}</div>{/if}
      {#if tips.full}
        {#if tip.moves?.length}
          <div class="moves"><span class="cap">What it changes</span>{#each tip.moves as [name, n] (name)}<span class="move"><span class="dots" aria-hidden="true">{#each [1, 2, 3] as d (d)}<i class={{ on: d <= n }}></i>{/each}</span>{name}<span class="sr">{WORD[n]}</span></span>{/each}</div>
        {/if}
        {#if tip.more}<p class="more">{tip.more}</p>{/if}
        {#if tip.tryIt}<p class="try"><b>Try this.</b> {tip.tryIt}</p>{/if}
      {/if}
    </div>
  {/key}
{/if}

<style>
  .tip { position: fixed; inset: auto; margin: 0; visibility: hidden; width: max-content; max-width: min(300px, calc(100vw - 16px)); padding: 9px 12px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--raise); color: var(--ink); box-shadow: 0 2px 4px rgb(0 0 0 / 0.1), 0 10px 30px rgb(0 0 0 / 0.18); font-size: 13px; line-height: 1.4; pointer-events: none; overflow: visible; }
  .head { display: flex; align-items: center; gap: 7px; }
  .head b { font: 650 14px/1.25 var(--display); }
  .head + p { margin-top: 3px; }
  .tag { padding: 0 6px; border-radius: 4px; background: var(--sunk); color: var(--dim); font-size: 11px; line-height: 17px; white-space: nowrap; }
  kbd { margin-left: auto; padding: 0 6px; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 5px; font: 500 11.5px/18px var(--mono); color: var(--dim); white-space: nowrap; }
  p { margin: 0; }
  .ends { display: grid; grid-template-columns: auto minmax(24px, 1fr) auto; align-items: center; gap: 8px; margin-top: 7px; font-size: 12px; color: var(--dim); }
  .ends i { height: 5px; border-radius: 3px; background: linear-gradient(90deg, color-mix(in oklab, var(--sun), transparent 82%), var(--sun)); }
  dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 10px; margin: 7px 0 0; font-size: 12px; }
  dt { color: var(--dim); }
  dd { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  .also { display: flex; flex-wrap: wrap; gap: 3px 9px; margin-top: 7px; font-size: 12px; color: var(--dim); }
  .one { display: inline-flex; align-items: center; gap: 4px; }
  .moves { display: flex; flex-wrap: wrap; gap: 3px 12px; margin-top: 9px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 12px; }
  .cap { flex-basis: 100%; color: var(--dim); }
  .move { display: inline-flex; align-items: center; gap: 5px; }
  .dots { display: inline-flex; gap: 2px; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--line); }
  .dots i.on { background: var(--leaf); }
  .more { margin-top: 7px; font-size: 12.5px; color: var(--dim); }
  .try { margin-top: 8px; padding: 6px 9px; border-radius: 7px; background: color-mix(in oklab, var(--sun), var(--raise) 78%); font-size: 12.5px; }
  .full { animation: grow 0.16s ease-out; }
  @keyframes grow { from { opacity: 0.75; } }
</style>
