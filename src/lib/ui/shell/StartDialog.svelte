<script lang="ts">
  import { tip } from '../help/tips.svelte';
  import { readDoc } from '../../core/doc';
  import { readMidi } from '../../core/midi';
  import { abundantDoc, PRESETS } from '../../core/presets';
  import type { Doc } from '../../core/graph';
  import { fromAbundantFile } from '../../state/files';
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
  async function file(f: File | undefined) {
    if (!f) return;
    try {
      const name = f.name.replace(/\.[^.]+$/, '');
      if (/\.midi?$/i.test(f.name)) {
        const { clip, bpm } = readMidi(new Uint8Array(await f.arrayBuffer()));
        const d = PRESETS.find((p) => p.id === 'blank')!.make();
        open(withNotes(d, clip, bpm, name));
      } else {
        const x = JSON.parse(await f.text());
        const am = fromAbundantFile(x);
        open(am ? { ...abundantDoc(am.seed, am.settings), name: am.name || name } : readDoc(x));
      }
    } catch (e) {
      app.say(e instanceof SyntaxError ? 'That file could not be read. Try a song saved here, a MIDI file, or an Abundant Music song.' : (e as Error).message);
    }
  }
  function withNotes(d: Doc, clip: unknown, bpm: number, name: string): Doc {
    const out = d.nodes[0];
    return { ...d, name, nodes: [{ id: 'midi', type: 'drawnotes', x: -320, y: 0, params: { clip } }, { ...out, params: { ...out.params, bpm: Math.round(bpm) } }], edges: [{ id: 'e', from: 'midi', fromPort: 'out', to: out.id, toPort: 'tracks' }] };
  }
  const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
</script>

<Modal title="Open" width={900} onclose={close}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class={['drop', { over }]} ondragover={(e) => { e.preventDefault(); over = true; }} ondragleave={() => (over = false)} ondrop={(e) => { e.preventDefault(); over = false; void file(e.dataTransfer?.files[0]); }}>
    {#if app.library.length}
      <h3>Saved in this browser</h3>
      <ul>{#each app.library as s (s.id)}<li><button class="song" onclick={() => { app.openSaved(s); close(); }}><b>{s.name}</b><small class="dim">{day.format(s.at)}</small></button><button class="btn quiet icon" onclick={() => app.forget(s.id)} aria-label="Delete {s.name}" {@attach tip('Delete')}><Icon name="trash" size={16} /></button></li>{/each}</ul>
    {/if}
    <h3>Start from an example</h3>
    <div class="grid">
      {#each PRESETS as p (p.id)}<button class="ex" onclick={() => { open(p.make()); if (p.id === 'blank') app.setView('nodes'); }}><b>{p.name}</b><span>{p.blurb}</span><small class="dim">{p.idea}</small></button>{/each}
    </div>
    <h3>From a file</h3>
    <div class="file"><label class="btn"><Icon name="folder" size={16} />Choose a file<input class="sr" type="file" accept=".json,.mid,.midi,.txt,application/json,audio/midi" onchange={(e) => file(e.currentTarget.files?.[0])} /></label><p class="dim">A project saved here, a MIDI file, or song settings from the original Abundant Music. You can also drop it onto this window.</p></div>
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
  .file { display: flex; gap: 14px; align-items: center; }
  .file .btn { cursor: pointer; }
  @media (max-width: 560px) { .file { flex-direction: column; align-items: flex-start; } }
</style>
