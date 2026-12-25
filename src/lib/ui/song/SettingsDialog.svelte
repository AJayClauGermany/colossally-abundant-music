<script lang="ts">
  import { amDefault, amSchema } from '../../core/abundant/settings';
  import type { Settings } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import Icon from '../Icon.svelte';
  import Modal from '../shell/Modal.svelte';
  import SettingRow from './SettingRow.svelte';
  let { id }: { id: string } = $props();
  let tab = $state('params');
  let q = $state('');
  let onlyChanged = $state(false);
  const settings = $derived(app.param(id, 'settings') as Settings);
  const count = (props: { p: string }[]) => props.filter((p) => p.p in settings).length;
  const words = $derived(q.toLowerCase().split(/\s+/).filter(Boolean));
  const groups = $derived(
    words.length || onlyChanged
      ? amSchema.tabs.map((t) => ({ ...t, props: t.props.filter((p) => (!onlyChanged || p.p in settings) && words.every((w) => `${p.c} ${p.p}`.toLowerCase().includes(w))) })).filter((t) => t.props.length)
      : amSchema.tabs.filter((t) => t.id === tab),
  );
  const set = (k: string, v: unknown) => app.set(id, 'settings', { ...settings, [k]: v });
  function reset(k: string) {
    const next = { ...settings };
    delete next[k];
    app.set(id, 'settings', next);
  }
  const has = (p: string) => p in settings;
</script>

<Modal title="Abundant Music settings" width={860} onclose={() => (app.dialog = null)}>
  <div class="bar">
    <label class="find"><Icon name="search" size={16} /><input placeholder="Search {amSchema.tabs.reduce((a, t) => a + t.props.length, 0)} settings" bind:value={q} /></label>
    <label class="tick"><input type="checkbox" bind:checked={onlyChanged} />Only changed ones</label>
    <button class="btn" disabled={!Object.keys(settings).length} onclick={() => { app.set(id, 'settings', {}); app.say('All settings are back to normal', true); }}>Reset all</button>
  </div>
  {#if !words.length && !onlyChanged}
    <div class="tabs" role="tablist">{#each amSchema.tabs as t (t.id)}<button role="tab" aria-selected={tab === t.id} onclick={() => (tab = t.id)}>{t.name}{#if count(t.props)}<b>{count(t.props)}</b>{/if}</button>{/each}</div>
  {/if}
  {#if ['s', 'c', 'i'].includes(tab) && !words.length && !onlyChanged}<p class="dim note">Empty seeds follow the main seed. Give one its own number to pin that side of the song down.</p>{/if}
  {#each groups as g (g.id)}
    {#if words.length || onlyChanged}<h3>{g.name}</h3>{/if}
    {#each g.props as p (p.p)}<SettingRow prop={p} value={has(p.p) ? settings[p.p] : amDefault(p.p)} changed={has(p.p)} onchange={(v) => set(p.p, v)} onreset={() => reset(p.p)} />{/each}
  {:else}<p class="dim note">{onlyChanged && !words.length ? 'Everything is at its normal value.' : 'No setting matches that.'}</p>{/each}
</Modal>

<style>
  .bar { position: sticky; top: -4px; z-index: 2; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 4px 0 10px; background: var(--panel); }
  .find { flex: 1 1 220px; display: flex; align-items: center; gap: 7px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--raise); color: var(--dim); }
  .find:focus-within { outline: 2px solid var(--leaf); }
  .find input { flex: 1; min-width: 0; height: 32px; border: 0; outline: 0; background: none; color: var(--ink); }
  .tick { display: flex; align-items: center; gap: 6px; }
  .tick input { accent-color: var(--leaf); width: 16px; height: 16px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 2px; padding-bottom: 8px; border-bottom: 2px solid var(--line); }
  .tabs button { height: 32px; padding: 0 11px; border: 0; border-radius: 7px; background: none; font-weight: 600; color: var(--dim); }
  .tabs button:hover { background: var(--sunk); }
  .tabs [aria-selected='true'] { background: var(--ink); color: var(--panel); }
  .tabs b { margin-left: 6px; padding: 1px 6px; border-radius: 5px; background: var(--sun); color: var(--on-sun); font-size: 11px; }
  h3 { margin: 18px 0 4px; }
  .note { padding: 12px 0; }
</style>
