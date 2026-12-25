<script lang="ts">
  /** One line after every edit: which parts changed, which stayed, and a way to hear the difference. */
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { keysOf } from '../keys/commands';
  let { inline = false }: { /** Sits inside a window instead of floating, and stays */ inline?: boolean } = $props();
  const change = $derived(app.change);
  const diff = $derived(change?.diff);
  const LEVEL: Record<string, number> = { little: 1, some: 2, lots: 3, new: 3, gone: 3 };
  const WORD: Record<string, string> = { little: 'a little', some: 'partly', lots: 'a lot', new: 'new part', gone: 'gone' };
  const moved = $derived(diff?.parts.filter((p) => p.kind !== 'same') ?? []);
  const same = $derived(diff?.parts.filter((p) => p.kind === 'same').map((p) => p.name) ?? []);
  const whole = $derived(!!diff && diff.parts.length > 1 && diff.parts.every((p) => ['lots', 'new', 'gone'].includes(p.kind)));
  const listen = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

  // Floating, it leaves by itself, but never while someone is reading it or comparing.
  let gone = $state(0);
  let held = $state(false);
  $effect(() => {
    if (inline || !change || held || app.listening?.before) return;
    const n = change.n;
    const t = setTimeout(() => (gone = n), change.diff ? 11000 : 6000);
    return () => clearTimeout(t);
  });
  const shown = $derived(!!change && (inline || (app.showChanges && gone !== change.n)));
</script>

{#if shown && change}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class={['note', { inline, song: app.view === 'song' && !app.wide[app.look] }]} role="status" onpointerenter={() => (held = true)} onpointerleave={() => (held = false)}>
    {#if !diff}<p>{change.text}</p>
    {:else if diff.same}<p>It sounds the same as before.</p>
    {:else}
      <div class="say">
        {#if whole}<span class="part"><b>Everything is different</b></span>
        {:else}
          {#each moved as p (p.name)}
            <span class="part" {@attach tip({ title: p.name, text: p.kind === 'new' || p.kind === 'gone' ? undefined : `${Math.max(1, Math.round(p.share * 100))}% of its notes are different.`, tag: WORD[p.kind] })}><i class="dot" style:background={p.track === undefined ? 'var(--dim)' : trackColor(p.track, app.dark)}></i><b>{p.name}</b><span class="dim">{WORD[p.kind]}</span><span class="lv" aria-hidden="true">{#each [1, 2, 3] as k (k)}<i class={{ on: k <= LEVEL[p.kind] }}></i>{/each}</span></span>
          {/each}
        {/if}
        {#each diff.facts as f (f.name)}{#if !whole || f.was}<span class="part"><b>{f.name}</b><span class="dim">{f.was && f.name !== 'Sections' ? `${f.was} → ${f.now}` : f.name === 'Sections' ? 'new order' : f.now}</span></span>{/if}{/each}
        {#if same.length && !whole}<span class="dim">Same: {same.length > 3 && !moved.length ? 'every note' : listen(same)}</span>{/if}
      </div>
    {/if}
    {#if diff && !diff.same}
      {#if diff.where.some((x) => x > 0)}
        <button class="where" aria-label="Go to where it first changes" {@attach tip({ title: 'Where it changed', text: 'The whole song from left to right. Click to go to the first change.' })} onclick={() => app.audio.seek(Math.max(0, diff.first - 1))}>{#each diff.where as v, i (i)}<i style:opacity={v ? 0.25 + 0.75 * v : 0.09}></i>{/each}</button>
      {/if}
      <button class="btn ab" aria-pressed={!!app.listening?.before} {@attach tip({ title: 'Before and after', text: 'Swaps between the old and the new version without losing your place.', keys: inline ? undefined : keysOf('compare') })} onclick={() => app.hearBefore(!app.listening?.before)}><Icon name={app.listening?.before ? 'undo' : 'ear'} size={15} />{app.listening?.before ? 'Hear after' : 'Hear before'}</button>
    {/if}
    {#if !inline}<button class="x" aria-label="Close" onclick={() => { if (app.listening?.before) void app.hearBefore(false); gone = change.n; held = false; }}><Icon name="close" size={14} /></button>{/if}
  </div>
{/if}

<style>
  .note { display: flex; align-items: center; gap: 14px; padding: 7px 8px 7px 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--panel); font-size: 13px; }
  .note:not(.inline) { position: fixed; left: 50%; bottom: calc(var(--dock) + 10px); translate: -50%; z-index: 28; width: max-content; max-width: min(940px, calc(100vw - 24px)); box-shadow: 0 8px 26px rgb(0 0 0 / 0.16); animation: in 0.18s ease-out; }
  /* On the Song page it stays under the picture, clear of the settings beside it. */
  .note.song:not(.inline) { left: calc((100vw - 440px) / 2); max-width: calc(100vw - 440px - 24px); }
  @keyframes in { from { opacity: 0; margin-bottom: -6px; } }
  .inline { padding-left: 10px; background: var(--sunk); border-color: transparent; }
  .say { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 2px 14px; }
  p { flex: 1; padding: 4px 0; }
  .part { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; max-width: 100%; overflow: hidden; }
  b { font-weight: 600; }
  .dot { width: 9px; height: 9px; border-radius: 50%; }
  .lv { display: inline-flex; gap: 2px; }
  .lv i { width: 5px; height: 5px; border-radius: 50%; background: var(--line); }
  .inline .lv i { background: color-mix(in oklab, var(--dim), transparent 65%); }
  .lv i.on { background: var(--sun-deep); }
  .where { display: flex; align-items: stretch; width: 128px; height: 18px; flex: none; padding: 0; border: 0; border-radius: 4px; background: none; overflow: hidden; }
  .where i { flex: 1; background: var(--sun-deep); }
  .ab { min-height: 30px; padding: 0 11px; font-size: 13px; }
  .x { display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; color: var(--dim); }
  .x:hover { background: var(--sunk); color: var(--ink); }
  @media (max-width: 760px) { .note { gap: 8px; } .part { white-space: normal; flex-wrap: wrap; } .note:not(.inline), .note.song:not(.inline) { left: 12px; right: 12px; translate: none; width: auto; max-width: none; } .where { display: none; } .lv { display: none; } .ab { min-height: 36px; } }
</style>
