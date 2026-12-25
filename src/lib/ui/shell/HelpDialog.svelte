<script lang="ts">
  import { app } from '../../state/app.svelte';
  import Modal from './Modal.svelte';
  const WIRES: [string, string, string][] = [['number', 'Number', 'turns one knob'], ['numbers', 'Numbers', 'a list, such as steps or loudnesses'], ['grid', 'Grid', 'cells that are on or off'], ['rhythm', 'Rhythm', 'when things happen'], ['harmony', 'Chords', 'which notes fit'], ['notes', 'Notes', 'something you can hear'], ['timing', 'Tempo', 'speed and song sections'], ['settings', 'Settings', 'for the Abundant Music node']];
  const KEYS: [string, string][] = [['Space', 'Play or pause'], ['A', 'Add a node'], ['F', 'Fit everything on screen'], ['B', 'Skip the selected node'], ['Ctrl D', 'Copy the selected nodes'], ['Shift drag', 'Select several'], ['Delete', 'Remove'], ['Ctrl Z', 'Undo'], ['Ctrl S', 'Save']];
</script>

<Modal title="How it works" width={720} onclose={() => (app.dialog = null)}>
  <div class="cols">
    <section>
      <h3>Song</h3><p>Type any seed and press play. The number decides everything: chords, tune, instruments, form. Same seed, same song. If only the drums bother you, reroll only the drums.</p>
      <h3>Nodes</h3><p>Numbers start on the left and become music on the right. Drag from a dot to another dot to connect them. Drop a wire on empty space to see what could take it.</p><p>Any knob with a dot can be turned by a number, so random numbers can steer other random numbers.</p><p>Press play on a node to hear just that step.</p>
      <h3>Explore</h3><p>Eight relatives of the current song at a time. Keep one, and the next eight grow from it.</p>
    </section>
    <section>
      <h3>What travels along the wires</h3>
      <ul>{#each WIRES as [t, n, d] (t)}<li><i style:background="var(--w-{t})"></i><b>{n}</b><span class="dim">{d}</span></li>{/each}</ul>
      <h3>Keys</h3>
      <dl>{#each KEYS as [k, d] (k)}<div><dt class="mono">{k}</dt><dd>{d}</dd></div>{/each}</dl>
    </section>
  </div>
  <p class="credit">The composer inside the Abundant Music node is <a href="https://github.com/pernyblom/abundant-music" target="_blank" rel="noreferrer">Abundant Music</a> by Per Nyblom, used under the MIT licence. WolframTones and CG Music inspired many of the other nodes. All sounds are made in your browser from maths, with no recordings. This site is <a href="https://github.com/AJayClauGermany/colossally-abundant-music" target="_blank" rel="noreferrer">open source</a>.</p>
</Modal>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 36px; }
  h3 { margin: 14px 0 6px; font-size: 17px; }
  p { margin-bottom: 8px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: baseline; gap: 8px; padding: 3px 0; }
  li i { width: 10px; height: 10px; border-radius: 50%; }
  dl { margin: 0; }
  dl div { display: flex; gap: 12px; padding: 2px 0; }
  dt { width: 96px; font-size: 12.5px; line-height: 21px; }
  dd { margin: 0; }
  .credit { margin: 18px 0 0; padding-top: 14px; border-top: 1px solid var(--line); font-size: 13px; }
  a { color: var(--leaf); }
  @media (max-width: 640px) { .cols { grid-template-columns: 1fr; } }
</style>
