<script lang="ts">
  import { app, type View } from '../../state/app.svelte';
  import Icon from '../Icon.svelte';
  import Logo from '../Logo.svelte';
  const TABS: [View, string][] = [['song', 'Song'], ['nodes', 'Nodes'], ['explore', 'Explore']];
  async function share() {
    const url = app.shareLink();
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: app.doc.name, url });
      else {
        await navigator.clipboard.writeText(url);
        app.say('Link copied. It holds the whole song.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') app.say('The link could not be copied. You can copy it from Export instead.');
    }
  }
</script>

<header>
  <div class="brand"><Logo /><span class="word">Colossally Abundant Music</span></div>
  <nav aria-label="Views">{#each TABS as [id, name] (id)}<button aria-current={app.view === id ? 'page' : undefined} onclick={() => app.setView(id)}>{name}</button>{/each}</nav>
  <div class="tools">
    <button class="btn quiet icon wide-only" onclick={() => app.undo()} disabled={!app.canUndo} aria-label="Undo" title="Undo"><Icon name="undo" /></button>
    <button class="btn quiet icon wide-only" onclick={() => app.redo()} disabled={!app.canRedo} aria-label="Redo" title="Redo"><Icon name="redo" /></button>
    <button class="btn quiet" onclick={() => (app.dialog = 'start')} aria-label="Open"><Icon name="folder" /><span class="t">Open</span></button>
    <button class="btn quiet" onclick={() => app.save()} title="Keep this song in your browser" aria-label="Save"><Icon name="save" /><span class="t">Save</span></button>
    <button class="btn quiet share" onclick={share} aria-label="Share"><Icon name="link" /><span class="t">Share</span></button>
    <button class="btn sun" onclick={() => (app.dialog = 'export')} disabled={!app.song} aria-label="Export"><Icon name="download" /><span class="t">Export</span></button>
    <button class="btn quiet icon wide-only" onclick={() => app.setTheme(app.dark ? 'light' : 'dark')} aria-label={app.dark ? 'Light colours' : 'Dark colours'} title={app.dark ? 'Light colours' : 'Dark colours'}><Icon name={app.dark ? 'sun' : 'moon'} /></button>
    <button class="btn quiet icon" onclick={() => (app.dialog = 'help')} aria-label="Help" title="Help"><Icon name="help" /></button>
  </div>
</header>

<style>
  header { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: 56px; padding: 0 12px 0 14px; border-bottom: 1px solid var(--line); background: var(--panel); position: relative; z-index: 30; }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .word { font: 700 17px/1 var(--display); letter-spacing: -0.02em; white-space: nowrap; }
  nav { display: flex; gap: 2px; padding: 3px; border-radius: 11px; background: var(--sunk); }
  nav button { height: 32px; padding: 0 17px; border: 0; border-radius: 8px; background: none; font-weight: 600; color: var(--dim); }
  nav button:hover { color: var(--ink); }
  nav button[aria-current] { background: var(--raise); color: var(--ink); box-shadow: 0 1px 2px rgb(0 0 0 / 0.14); }
  .tools { display: flex; justify-content: flex-end; align-items: center; gap: 2px; }
  .tools .btn { padding-inline: 10px; }
  .tools .sun { margin-inline: 4px; }
  @media (max-width: 1240px) { .tools .quiet .t { display: none; } }
  @media (max-width: 1020px) { .word { display: none; } header { grid-template-columns: auto auto 1fr; } }
  @media (max-width: 760px) { .t, .wide-only { display: none; } header { gap: 6px; padding: 0 6px 0 8px; } nav button { padding: 0 10px; } .tools { gap: 0; } .tools .btn { width: 38px; padding: 0; } .tools .sun { margin-inline: 2px; } }
  @media (max-width: 420px) { .brand, .tools .share { display: none; } header { grid-template-columns: auto 1fr; } }
</style>
