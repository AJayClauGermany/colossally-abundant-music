<script lang="ts">
  import { app } from './lib/state/app.svelte';
  import Dock from './lib/ui/shell/Dock.svelte';
  import ExportDialog from './lib/ui/shell/ExportDialog.svelte';
  import HelpDialog from './lib/ui/shell/HelpDialog.svelte';
  import StartDialog from './lib/ui/shell/StartDialog.svelte';
  import TopBar from './lib/ui/shell/TopBar.svelte';
  import ExploreView from './lib/ui/song/ExploreView.svelte';
  import SettingsDialog from './lib/ui/song/SettingsDialog.svelte';
  import ChangeNote from './lib/ui/shell/ChangeNote.svelte';
  import TipLayer from './lib/ui/help/TipLayer.svelte';
  import Keys from './lib/ui/keys/Keys.svelte';
  import SongView from './lib/ui/song/SongView.svelte';

  // Before anything is drawn, because the pictures read their colours from the page.
  $effect.pre(() => {
    if (app.dark) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  });
  $effect(() => {
    document.title = app.doc.name && app.doc.name !== 'Untitled' ? `${app.doc.name} · Colossally Abundant Music` : 'Colossally Abundant Music';
  });
  // The canvas library is only fetched when someone opens the canvas.
  const nodesView = () => import('./lib/ui/nodes/NodesView.svelte');
</script>

<!-- A file dropped anywhere opens as the song, unless something under it wanted it first. -->
<svelte:window ondragover={(e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }} ondrop={(e) => { const f = e.dataTransfer?.files[0]; if (!f || e.defaultPrevented) return; e.preventDefault(); void app.openFile(f).then((ok) => ok && (app.dialog = null)); }} />
<Keys />
<TipLayer />

<div class="shell">
  <TopBar />
  <main>
    {#if app.view === 'song'}<SongView />
    {:else if app.view === 'explore'}<ExploreView />
    {:else}{#await nodesView()}<p class="wait dim">Opening the canvas…</p>{:then m}<m.default />{:catch}<p class="wait">The canvas could not be loaded. Check your connection and reload the page.</p>{/await}{/if}
  </main>
  <Dock />
</div>

{#if app.dialog === 'start'}<StartDialog />{/if}
{#if app.dialog === 'export'}<ExportDialog />{/if}
{#if app.dialog === 'help'}<HelpDialog />{/if}
{#if app.dialog === 'settings' && app.settingsFor && app.nodes.has(app.settingsFor)}<SettingsDialog id={app.settingsFor} />{/if}
{#if !app.dialog}<ChangeNote />{/if}
<div class={['toast', { up: app.showChanges && app.change }]} role="status">{#if app.toast}<div><span>{app.toast.text}</span>{#if app.toast.undo}<button onclick={() => app.undo()}>Undo</button>{/if}</div>{/if}</div>

<style>
  .shell { display: grid; grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); height: 100%; }
  main { min-height: 0; min-width: 0; position: relative; }
  .wait { padding: 60px 24px; text-align: center; }
  .toast { position: fixed; left: 50%; bottom: calc(var(--dock) + 22px); translate: -50%; z-index: 90; max-width: calc(100vw - 32px); }
  .toast.up { bottom: calc(var(--dock) + 66px); }
  .toast div { display: flex; gap: 14px; align-items: center; padding: 10px 16px; border-radius: 10px; background: var(--ink); color: var(--panel); box-shadow: var(--shadow); }
  .toast button { border: 0; background: none; color: var(--sun); font-weight: 650; padding: 0; }
  :global(:root[data-theme='dark']) .toast button { color: #7a5600; }
</style>
