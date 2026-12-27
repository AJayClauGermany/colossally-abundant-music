<script lang="ts">
  import { app } from '../../state/app.svelte';
  import { tips } from '../help/tips.svelte';
  import { COMMANDS, GESTURES, GROUPS, show } from '../keys/commands';
  import Socket from '../Socket.svelte';
  import { WIRES, WIRE_TYPES } from '../wires';
  import Modal from './Modal.svelte';
  let tab = $state<'how' | 'keys'>('how');
</script>

<Modal title="Help" width={820} onclose={() => (app.dialog = null)}>
  <div class="tabs" role="tablist"><button role="tab" aria-selected={tab === 'how'} onclick={() => (tab = 'how')}>How it works</button><button role="tab" aria-selected={tab === 'keys'} onclick={() => (tab = 'keys')}>Shortcuts</button></div>
  {#if tab === 'how'}
    <div class="cols">
      <section>
        <p class="lead">Point at anything to see what it does, and open any list to see what every choice means. Keep still a moment longer for more, and something to try. On a phone, press and hold.</p>
        <label class="tick"><input type="checkbox" checked={tips.on} onchange={(e) => tips.setOn(e.currentTarget.checked)} />Explain things when I point at them</label>
        <label class="tick"><input type="checkbox" checked={app.showChanges} onchange={(e) => app.setShowChanges(e.currentTarget.checked)} />Tell me what each change did to the song</label>
        <h3>Song</h3><p>Type any seed and press play. The seed decides everything: chords, tune, instruments, form. Same seed, same song. If only the drums bother you, reroll only the drums.</p><p>The tabs above the picture show the same song in nine ways. The timeline is the one to work in. The others are for looking, and each shows something the rest hide. Under “How it fits together” you can click any line to hear what it talks about.</p>
        <h3>Nodes</h3><p>Numbers start on the left and become music on the right. Drag from one shape to a matching one to connect them. While you drag, everything that fits grows and the rest fades. Let go over empty space to see what could take the wire.</p><p>Any knob with a shape beside it can be turned by a wire, so random numbers can steer other random numbers.</p><p>A whole song can be a node too. Paste a link onto the canvas, or drop a MIDI file on it, and use its melody, bass, drums or chords as a source. Click Listen to fold your own song into one node.</p>
        <h3>Explore</h3><p>Eight relatives of the current song at a time. Keep one, and the next eight grow from it.</p>
      </section>
      <section>
        <h3>What the shapes mean</h3>
        <ul>{#each WIRE_TYPES as t (t)}<li><Socket type={t} size={16} /><span><b>{WIRES[t].name}</b> {WIRES[t].what}</span></li>{/each}</ul>
      </section>
    </div>
  {:else}
    <p class="lead">If you know Blender and its Node Wrangler, your fingers already know most of these. Right-click the canvas for a menu of them all.</p>
    <div class="keys">
      <section><h3>With the mouse</h3><dl>{#each GESTURES as [k, d] (k)}<div><dt>{k}</dt><dd>{d}</dd></div>{/each}</dl></section>
      {#each GROUPS as g (g)}
        <section><h3>{g}</h3><dl>{#each COMMANDS.filter((c) => c.group === g) as c (c.id)}<div><dt>{#each c.keys ?? [] as k, i (i)}{#if i}<span class="dim or">or</span>{/if}<kbd>{show(k)}</kbd>{/each}</dt><dd>{c.name}{#if c.about}<small class="dim">{c.about}</small>{/if}</dd></div>{/each}</dl></section>
      {/each}
    </div>
  {/if}
  <p class="credit">The composer inside the Abundant Music node is <a href="https://github.com/pernyblom/abundant-music" target="_blank" rel="noreferrer">Abundant Music</a> by Per Nyblom, used under the MIT licence. WolframTones and CG Music inspired many of the other nodes. All sounds are made in your browser from maths, with no recordings. This site is <a href="https://github.com/AJayClauGermany/colossally-abundant-music" target="_blank" rel="noreferrer">open source</a>.</p>
</Modal>

<style>
  .tabs { display: flex; gap: 2px; padding-bottom: 8px; border-bottom: 2px solid var(--line); margin-bottom: 14px; }
  .tabs button { height: 34px; padding: 0 13px; border: 0; border-radius: 7px; background: none; font-weight: 600; color: var(--dim); }
  .tabs button:hover { background: var(--sunk); }
  .tabs [aria-selected='true'] { background: var(--ink); color: var(--panel); }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 36px; }
  .cols section + section h3 { margin-top: 0; }
  .lead { font-size: 15px; margin-bottom: 10px; max-width: 62ch; }
  .tick { display: flex; align-items: center; gap: 8px; min-height: 28px; font-weight: 550; }
  .tick input { width: 17px; height: 17px; accent-color: var(--leaf); }
  h3 { margin: 16px 0 6px; font-size: 17px; }
  p { margin-bottom: 8px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 10px; padding: 5px 0; }
  li :global(svg) { margin-top: 2px; }
  .keys { columns: 2; column-gap: 36px; }
  .keys section { break-inside: avoid; }
  .keys section:first-child h3 { margin-top: 0; }
  dl { margin: 0; }
  dl div { display: grid; grid-template-columns: 148px 1fr; gap: 12px; padding: 3px 0; break-inside: avoid; }
  dt { font-size: 12.5px; }
  dd { margin: 0; }
  .or { margin: 0 5px; }
  small { display: block; font-size: 12px; line-height: 1.35; }
  kbd { display: inline-block; padding: 0 6px; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 5px; font: 500 11.5px/18px var(--mono); white-space: nowrap; }
  .credit { margin: 18px 0 0; padding-top: 14px; border-top: 1px solid var(--line); font-size: 13px; }
  a { color: var(--leaf); }
  @media (max-width: 700px) { .cols { grid-template-columns: 1fr; } .keys { columns: 1; } dl div { grid-template-columns: 118px 1fr; } }
</style>
