<script lang="ts">
  import { tip } from '../help/tips.svelte';
  import { PRESETS } from '../../core/presets';
  import type { Doc } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import Icon from '../Icon.svelte';
  import Modal from './Modal.svelte';
  const close = () => (app.dialog = null);
  let over = $state(false);
  function open(d: Doc, note = '') {
    // Opening is one undo away from what was there before.
    app.open(d, true);
    close();
    app.say(note || `Opened “${d.name}”`, true);
  }
  let text = $state('');
  async function file(f: File | undefined) {
    if (f && (await app.openFile(f))) close();
  }
  function link() {
    if (app.openLink(text)) close();
    else app.say('That is not a link to a song from here');
  }
  const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
</script>

<Modal title="Open" width={900} onclose={close}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class={['drop', { over }]} ondragover={(e) => { e.preventDefault(); over = true; }} ondragleave={() => (over = false)} ondrop={(e) => { e.preventDefault(); over = false; void file(e.dataTransfer?.files[0]); }}>
    <div class="bring">
      <label class="btn" {@attach tip('A project saved here, a MIDI file, or song settings from the original Abundant Music. You can also drop it onto the page.')}><Icon name="folder" size={16} />Choose a file<input class="sr" type="file" accept=".json,.mid,.midi,.txt,application/json,audio/midi" onchange={(e) => file(e.currentTarget.files?.[0])} /></label>
      <form onsubmit={(e) => { e.preventDefault(); link(); }}><input class="field" bind:value={text} placeholder="or paste a link someone shared" aria-label="Link to a song" autocomplete="off" spellcheck="false" /><button class="btn" disabled={!text.trim()}><Icon name="link" size={16} />Open link</button></form>
    </div>
    <p class="dim small">Both open in place of your song. To use a song inside yours, paste its link or drop its file onto the Nodes canvas.</p>
    {#if app.library.length}
      <h3>Saved in this browser</h3>
      <ul>{#each app.library as s (s.id)}<li><button class="song" onclick={() => { app.openSaved(s); close(); }}><b>{s.name}</b><small class="dim">{day.format(s.at)}</small></button><button class="btn quiet icon" onclick={() => app.forget(s.id)} aria-label="Delete {s.name}" {@attach tip('Delete')}><Icon name="trash" size={16} /></button></li>{/each}</ul>
    {/if}
    <h3>Start from an example</h3>
    <div class="grid">
      {#each PRESETS as p (p.id)}<button class="ex" onclick={() => { open(p.make()); if (p.id === 'blank') app.setView('nodes'); }}><b>{p.name}</b><span>{p.blurb}</span><small class="dim">{p.idea}</small></button>{/each}
    </div>
  </div>
</Modal>

<style>
  h3 { margin: 18px 0 10px; }
  h3:first-child { margin-top: 4px; }
  .over { outline: 3px dashed var(--sun-deep); outline-offset: 6px; border-radius: 8px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px; }
  .ex { display: flex; flex-direction: column; gap: 3px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--raise); text-align: left; }
  .ex:hover { border-color: var(--leaf); }
  .ex b { font: 650 16px var(--display); }
  .ex small { margin-top: auto; padding-top: 4px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 4px 8px; }
  li { display: flex; align-items: center; border-radius: 8px; }
  li:hover { background: var(--sunk); }
  .song { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; height: 38px; border: 0; background: none; text-align: left; padding: 9px 10px; }
  .song b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bring { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .bring label { cursor: pointer; }
  form { display: flex; flex: 1 1 280px; gap: 8px; }
  form input { flex: 1; min-width: 0; }
  form .btn { flex: none; }
  .small { font-size: 13px; }
</style>
