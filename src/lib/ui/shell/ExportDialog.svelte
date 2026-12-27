<script lang="ts">
  import { render, toMp3, toStems, toWav, withMix } from '../../audio/export';
  import { bank } from '../../audio/player';
  import { app } from '../../state/app.svelte';
  import { download, fileName } from '../../state/files';
  import Icon from '../Icon.svelte';
  import Modal from './Modal.svelte';
  let job = $state<{ kind: string; at: number } | null>(null);
  let stop: AbortController | null = null;
  const composer = $derived(app.composer);
  const seed = $derived(app.mainSeed ? String(app.param(app.mainSeed.id, app.mainSeed.key)) : '');
  const title = $derived(seed && /^(Abundant song|Untitled)$/.test(app.doc.name) ? `${app.doc.name} ${seed}` : app.doc.name);
  const url = app.shareLink();
  async function run(kind: string, f: (progress: (x: number) => void, signal: AbortSignal) => Promise<void>) {
    if (job) return;
    stop = new AbortController();
    job = { kind, at: 0 };
    try {
      await f((at) => job && (job.at = at), stop.signal);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') app.say(`The file could not be made: ${(e as Error).message}`);
    }
    job = null;
  }
  const mixed = () => withMix(app.song!, app.levels);
  const audio = {
    mp3: () => run('mp3', async (p, s) => {
      const b = await render(mixed(), bank, (x) => p(x * 0.8), s);
      const d = await toMp3(b, { title }, (x) => p(0.8 + x * 0.2));
      if (!s.aborted) download(d, `${fileName(title)}.mp3`, 'audio/mpeg');
    }),
    wav: () => run('wav', async (p, s) => {
      const b = await render(mixed(), bank, p, s);
      if (!s.aborted) download(toWav(b), `${fileName(title)}.wav`, 'audio/wav');
    }),
    stems: () => run('stems', async (p, s) => {
      const d = await toStems(mixed(), bank, app.midi(mixed(), title), fileName(title), p, s);
      if (!s.aborted) download(d, `${fileName(title)} stems.zip`, 'application/zip');
    }),
  };
  async function original() {
    const r = await app.engine.ask({ op: 'original', doc: { nodes: app.doc.nodes, edges: app.doc.edges }, node: composer!.id });
    if (r.midi) download(r.midi, `${fileName(title)} original.mid`, 'audio/midi');
    else app.say(r.error ?? 'The file could not be made');
  }
  const ROWS: [string, string, string, () => void][] = [
    ['mp3', 'MP3', 'Small file for listening and sharing', audio.mp3],
    ['wav', 'WAV', 'Full quality, for editing', audio.wav],
    ['stems', 'Stems', 'Every track as its own WAV, plus the MIDI, in a zip', audio.stems],
    ['midi', 'MIDI', 'The notes, for any music program. Bring it back here later and it still knows how it was made', () => download(app.midi(mixed(), title), `${fileName(title)}.mid`, 'audio/midi')],
    ['project', 'Project', 'The graph itself, to open here again', () => download(app.project(), `${fileName(title)}.json`, 'application/json')],
  ];
</script>

<Modal title="Export" width={560} onclose={() => { stop?.abort(); app.dialog = null; }}>
  <ul>
    {#each ROWS as [kind, name, blurb, go] (kind)}
      <li>
        <span><b>{name}</b><small class="dim">{blurb}</small></span>
        {#if job?.kind === kind}<div class="prog"><progress value={job.at} max="1" aria-label="Making the {name}"></progress><button class="btn quiet" onclick={() => stop?.abort()}>Cancel</button></div>
        {:else}<button class={['btn', { sun: kind === 'mp3' }]} disabled={!!job || !app.song} onclick={go}><Icon name="download" size={16} />Download</button>{/if}
      </li>
    {/each}
    {#if composer}<li><span><b>Original MIDI</b><small class="dim">Exactly the file the original Abundant Music would give you for this seed and settings</small></span><button class="btn" disabled={!!job} onclick={original}><Icon name="download" size={16} />Download</button></li>{/if}
  </ul>
  <h3>Link</h3>
  <div class="link"><input class="field mono" readonly value={url} aria-label="Link to this song" onfocus={(e) => e.currentTarget.select()} /><button class="btn" onclick={async () => { try { await navigator.clipboard.writeText(url); app.say('Link copied'); } catch { app.say('Select the link and copy it by hand'); } }}><Icon name="copy" size={16} />Copy</button></div>
  {#if app.named.length}<p class="warn"><b>The link only names {app.named.length === 1 ? 'a MIDI file' : 'some MIDI files'}</b> ({app.named.map((f) => f.name).join(', ')}). Whoever opens it is asked to choose {app.named.length === 1 ? 'that file' : 'those files'}. To send everything at once, download the project.</p>
  {:else}<p class="dim">The whole song is inside the link, so nothing is stored on a server. It can be opened, or pasted onto the canvas to use the song as one node. What you make is yours to use freely.</p>{/if}
</Modal>

<style>
  ul { list-style: none; margin: 0 0 20px; padding: 0; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 58px; border-bottom: 1px solid var(--line); }
  li b { font: 650 16px var(--display); }
  small { display: block; }
  .prog { display: flex; align-items: center; gap: 6px; }
  progress { width: 120px; accent-color: var(--leaf); }
  .link { display: flex; gap: 8px; margin: 8px 0; }
  .warn { padding: 9px 12px; border-radius: 9px; background: color-mix(in oklab, var(--sun), var(--panel) 78%); }
  .link input { font-size: 12px; }
</style>
