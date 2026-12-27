<script lang="ts">
  /** Fills an “Another song” node: a pasted link, a saved song, or a file. */
  import type { Source } from '../../core/songs';
  import { packedFile, readLink } from '../../core/songs';
  import { app } from '../../state/app.svelte';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import Pick from './Pick.svelte';
  let { node, value }: { node: string; value: Source | null } = $props();
  let changing = $state(false);
  let text = $state('');
  // Looked up again after every run, because the file may have turned up since.
  const lost = $derived((void app.info, !!value && 'file' in value && !packedFile(value.file)));
  const put = (s: Source | null) => {
    if (!s) return;
    changing = false;
    text = '';
    app.setSource(node, s);
  };
  function read() {
    if (!text.trim()) return;
    const s = readLink(text);
    if (s) put(s);
    else app.say('That is not a link to a song from here. Copy one with Share.');
  }
  const saved = $derived([{ value: '', label: 'Saved songs' }, ...app.library.map((s) => ({ value: s.id, label: s.name }))]);
</script>

{#snippet file(label: string)}<label class="btn"><Icon name="folder" size={14} />{label}<input class="sr" type="file" accept=".mid,.midi,.json,audio/midi,application/json" onchange={async (e) => { const f = e.currentTarget.files?.[0]; if (f) put(await app.sourceOf(f)); }} /></label>{/snippet}

<div class="song nodrag nopan">
  {#if value && !changing}
    <div class="now"><Icon name={'link' in value ? 'nodes' : 'folder'} size={15} /><span><b>{value.name}</b><small>{lost ? 'File not in this browser' : 'link' in value ? 'Grown from its numbers' : 'MIDI file, only named in links'}</small></span>
      <button class="x" aria-label="Choose another song" {@attach tip('Choose another song')} onclick={() => (changing = true)}><Icon name="reset" size={14} /></button></div>
    {#if lost}{@render file('Choose the file')}{/if}
  {:else}
    <input class="field" placeholder="Paste a link to a song" aria-label="Link to a song" bind:value={text} autocomplete="off" spellcheck="false" onpaste={(e) => { const s = readLink(e.clipboardData?.getData('text/plain') ?? ''); if (s) { e.preventDefault(); e.stopPropagation(); put(s); } }} onchange={read} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Escape') changing = false; if (e.key === 'Enter') read(); }} />
    <div class="two">{@render file('MIDI file')}{#if app.library.length}<Pick label="Saved songs" options={saved} value="" onchange={(id) => { const s = app.library.find((x) => x.id === id); if (s) put({ link: s.data, name: s.name }); }} />{/if}</div>
  {/if}
</div>

<style>
  .song { display: grid; gap: 5px; }
  .now { display: flex; align-items: center; gap: 8px; padding: 5px 4px 5px 8px; border-radius: 7px; background: var(--sunk); }
  .now span { flex: 1; min-width: 0; }
  b, small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-size: 13px; font-weight: 600; }
  small { font-size: 11.5px; color: var(--dim); }
  .x { display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; color: var(--dim); }
  .x:hover { background: var(--raise); color: var(--ink); }
  .field { width: 100%; min-height: 28px; height: 28px; padding: 0 8px; font-size: 12.5px; }
  .two { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 5px; }
  .btn { min-height: 28px; padding: 0 8px; font-size: 12.5px; justify-content: center; cursor: pointer; white-space: nowrap; }
  .btn:focus-within { outline: 2px solid var(--leaf); }
  .two :global(.pick) { min-height: 28px; height: 28px; padding: 0 8px; font-size: 12.5px; }
</style>
