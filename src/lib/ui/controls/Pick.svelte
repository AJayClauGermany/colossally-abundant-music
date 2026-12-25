<script lang="ts">
  /** A list to choose from that says what every option means, and shows what it would do where it can. */
  import { tick } from 'svelte';
  import type { Choice } from '../../core/choices';
  import type { Preview } from '../../core/preview';
  import { app } from '../../state/app.svelte';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { drawPreview, pitchRange } from '../nodes/draw';
  let { options, value, label, onchange, normal, id, plain = false, disabled = false, tryAll }: {
    options: Choice[]; value: unknown; label: string; onchange: (v: string | number) => void;
    /** What it is set to unless someone changes it */ normal?: unknown;
    id?: string; /** Sits inside a knob’s own line */ plain?: boolean; disabled?: boolean;
    /** Works out a picture for each option */ tryAll?: () => Promise<(Preview | null)[]>;
  } = $props();
  const uid = $props.id();
  let open = $state(false);
  let q = $state('');
  let at = $state(0);
  let pics = $state.raw<(Preview | null)[]>([]);
  let button = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();
  const now = $derived(options.find((c) => c.value === value));
  const long = $derived(options.length > 14);
  const shown = $derived.by(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return options.flatMap((c, i) => (words.every((w) => `${c.label} ${c.group ?? ''} ${c.about ?? ''}`.toLowerCase().includes(w)) ? [{ ...c, pic: pics[i] }] : []));
  });
  const range = $derived(pitchRange(pics));

  async function show() {
    if (disabled || open) return;
    q = '';
    at = Math.max(0, options.findIndex((c) => c.value === value));
    open = true;
    app.popup = true;
    if (tryAll) void tryAll().then((p) => open && (pics = p.some((x) => JSON.stringify(x) !== JSON.stringify(p[0])) ? p : []));
    await tick();
    menu?.querySelector<HTMLElement>(matchMedia('(pointer: coarse)').matches ? '.list' : 'input, .list')?.focus({ preventScroll: true });
    see('center');
  }
  function hide(back = true) {
    if (!open) return;
    open = false;
    app.popup = false;
    if (back) button?.focus({ preventScroll: true });
  }
  $effect(() => () => void (open && (app.popup = false)));
  function choose(c?: Choice) {
    if (!c) return;
    hide();
    if (c.value !== value) onchange(c.value);
  }
  const see = (block: ScrollLogicalPosition = 'nearest') => void tick().then(() => menu?.querySelector('.at')?.scrollIntoView({ block }));
  let typed = '';
  let typing = 0;
  function key(e: KeyboardEvent) {
    e.stopPropagation();
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 6, PageUp: at - 6, Home: 0, End: shown.length - 1 }[e.key];
    if (go !== undefined && !(long && (e.key === 'Home' || e.key === 'End') && q)) {
      e.preventDefault();
      at = Math.max(0, Math.min(shown.length - 1, go));
      see();
    } else if (e.key === 'Enter' || (e.key === ' ' && !long)) {
      e.preventDefault();
      choose(shown[at]);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      hide();
    } else if (!long && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Typing the start of a name goes to it.
      clearTimeout(typing);
      typing = window.setTimeout(() => (typed = ''), 700);
      typed += e.key.toLowerCase();
      const i = options.findIndex((c) => c.label.toLowerCase().startsWith(typed));
      if (i >= 0) ((at = i), see());
    }
  }
  function place(el: HTMLElement) {
    el.showPopover();
    const b = button!.getBoundingClientRect();
    const w = Math.min(innerWidth - 16, Math.max(b.width, options.some((c) => c.about) ? 372 : 180));
    const below = innerHeight - b.bottom - 14;
    const above = b.top - 14;
    const up = below < Math.min(330, el.scrollHeight) && above > below;
    el.style.width = `${w}px`;
    el.style.maxHeight = `${Math.min(500, up ? above : below)}px`;
    el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, plain ? b.right - w : b.left))}px`;
    if (up) el.style.bottom = `${innerHeight - b.top + 5}px`;
    else el.style.top = `${b.bottom + 5}px`;
  }
  const picture = (p: Preview) => (c: HTMLCanvasElement) => {
    void app.dark;
    drawPreview(c, p, 3, range);
  };
</script>

<svelte:window onwheelcapture={(e) => open && !menu?.contains(e.target as Node) && hide(false)} onresize={() => hide(false)} />
<button bind:this={button} {id} type="button" class={['pick', plain ? 'plain' : 'field']} {disabled} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls="{uid}-list" aria-label="{label}: {now?.label ?? ''}"
  onclick={() => (open ? hide() : show())} onkeydown={(e) => { if ([' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.altKey) { e.preventDefault(); e.stopPropagation(); void show(); } }}><span>{now?.label ?? String(value ?? '')}</span><Icon name="chevron" size={plain ? 12 : 14} /></button>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div bind:this={menu} class="menu nodrag nopan nowheel" popover="auto" {@attach place} {@attach tip(() => null)} onkeydown={key} ontoggle={(e) => e.newState === 'closed' && hide(false)} onpointerdown={(e) => e.stopPropagation()} onclick={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()}>
    {#if long}<input class="field" bind:value={q} oninput={() => { at = 0; see(); }} placeholder="Search {options.length} {label.toLowerCase() === 'sound' ? 'sounds' : 'options'}" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="{uid}-list" aria-activedescendant="{uid}-{at}" autocomplete="off" spellcheck="false" />{/if}
    <div class="list scroll" id="{uid}-list" role="listbox" tabindex="-1" aria-label={label} aria-activedescendant="{uid}-{at}">
      {#each shown as c, i (c.value)}
        {#if c.group && c.group !== shown[i - 1]?.group}<h4>{c.group}</h4>{/if}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div class={['row', { at: i === at, on: c.value === value }]} id="{uid}-{i}" role="option" tabindex="-1" aria-selected={c.value === value} onpointermove={() => (at = i)} onclick={() => choose(c)}>
          <span class="words"><b>{c.label}{#if c.value === normal && options.length > 2}<em>normal</em>{/if}</b>{#if c.about}<small>{c.about}</small>{/if}</span>
          {#if c.pic?.type === 'harmony'}<span class="chords">{c.pic.chords.slice(0, 4).map((x) => x.name).join(' ')}</span>
          {:else if c.pic?.type === 'number'}<span class="chords mono">{Math.round(c.pic.x * 100) / 100}</span>
          {:else if c.pic}<canvas width="176" height="60" style:color="var(--w-{c.pic.type})" aria-hidden="true" {@attach picture(c.pic)}></canvas>{/if}
        </div>
      {:else}<p class="dim">Nothing fits “{q}”.</p>{/each}
    </div>
  </div>
{/if}

<style>
  .pick { display: flex; align-items: center; justify-content: space-between; gap: 6px; text-align: left; }
  .pick span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pick :global(svg) { flex: none; rotate: 90deg; color: var(--dim); }
  .field:hover:not(:disabled) { border-color: var(--dim); }
  .plain { flex: 1; min-width: 0; height: 26px; justify-content: flex-end; border: 0; background: none; padding: 0 6px 0 0; font-size: 12.5px; font-weight: 550; }
  .plain:disabled { opacity: 0.75; cursor: default; }
  .plain:focus-visible { outline-offset: -1px; }
  .menu { position: fixed; inset: auto; margin: 0; padding: 0; flex-direction: column; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); color: var(--ink); box-shadow: 0 2px 4px rgb(0 0 0 / 0.1), 0 14px 40px rgb(0 0 0 / 0.24); overflow: hidden; font-size: 13px; line-height: 1.35; cursor: default; }
  .menu:popover-open { display: flex; }
  .menu > input { flex: none; margin: 7px 7px 0; width: auto; }
  .list { min-height: 0; padding: 6px; outline: none; overscroll-behavior: contain; }
  h4 { margin: 8px 9px 2px; font: 600 12px var(--body); color: var(--dim); }
  .row { display: flex; align-items: center; gap: 12px; min-height: 32px; padding: 6px 9px; border-radius: 8px; cursor: pointer; }
  .row.at { background: var(--sunk); }
  .row.on { box-shadow: inset 3px 0 var(--sun-deep); }
  .words { flex: 1; min-width: 0; }
  b { display: block; font-weight: 600; }
  em { margin-left: 7px; padding: 0 5px; border-radius: 4px; background: var(--sunk); color: var(--dim); font: 500 11px/16px var(--body); }
  .row.at em { background: var(--raise); }
  small { display: block; font-size: 12.5px; color: var(--dim); text-wrap: pretty; }
  canvas { flex: none; width: 88px; height: 30px; }
  .chords { flex: none; max-width: 104px; text-align: right; font-size: 12px; font-weight: 600; color: var(--w-harmony); }
  .menu p { padding: 12px 10px; }
  @media (pointer: coarse) { .plain { min-height: 36px; } .row { min-height: 44px; } }
</style>
