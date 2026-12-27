<script lang="ts">
  import { menuOf } from '../../core/abundant/choices';
  import type { GNode, ParamDef } from '../../core/graph';
  import { wordsFor } from '../../core/help';
  import { app } from '../../state/app.svelte';
  import { tip, type Tip } from '../help/tips.svelte';
  import { nodeName, valueWords } from '../wires';
  import Icon from '../Icon.svelte';
  import Bars from './Bars.svelte';
  import Fader from './Fader.svelte';
  import GridEdit from './GridEdit.svelte';
  import NotesEdit from './NotesEdit.svelte';
  import Pick from './Pick.svelte';
  import SongPick from './SongPick.svelte';

  let { node, name, def }: { node: GNode; name: string; def: ParamDef } = $props();
  const driven = $derived(app.wired.has(`${node.id}.${name}`));
  const value = $derived(driven && app.info[node.id]?.driven[name] !== undefined ? app.info[node.id].driven[name] : (node.params[name] ?? def.def)) as any;
  const set = (v: unknown) => app.set(node.id, name, v);
  const list = (s: string) => s.split(/[\s,;]+/).map(Number).filter((x, i, a) => Number.isFinite(x) && a.length > 0).slice(0, 1024);
  const menu = $derived(['choice', 'program', 'drum'].includes(def.kind) ? menuOf(node.type, name, def) : []);
  const picked = $derived(menu.find((c) => c.value === value));
  /** What each option would make of the notes that are really in the graph */
  const tryAll = async () => (await app.engine.ask({ op: 'options', doc: { nodes: app.doc.nodes, edges: app.doc.edges }, node: node.id, key: name })).options ?? [];
  const rows = $derived(node.type === 'arrange' ? ['1', '2', '3', '4', '5', '6'] : undefined);
  /** What this knob does, what each end sounds like, and where it normally sits. */
  const explain = (): Tip => {
    const w = wordsFor(node.type, name, def);
    const wire = app.wired.get(`${node.id}.${name}`);
    const normal = menu.find((c) => c.value === def.def)?.label ?? valueWords(def, def.def);
    const slides = def.kind === 'float' || def.kind === 'int';
    return {
      title: def.label, tag: wire ? 'turned by a wire' : undefined, text: w?.[0], ends: w && w.length > 1 ? [w[1]!, w[2]!] : undefined, side: 'right',
      facts: [...(wire ? [['Turned by', nodeName(app, wire.from)] as [string, string]] : []), ...(picked?.about ? [[picked.label, picked.about] as [string, string]] : [])],
      more: wire ? `Pull the wire off to set it by hand.` : slides ? `Normally ${normal}. Double-click to put it back, or click the number to type.` : def.kind === 'seed' ? 'Press the dice until you like it. Undo takes you back.' : menu.length ? `Normally ${normal}. Open the list to see what the others do.` : def.kind === 'bool' ? `Normally ${normal}.` : undefined,
    };
  };
  const changed = $derived(def.kind === 'json' ? Object.keys(value ?? {}).length : 0);
</script>

{#if def.kind === 'float' || def.kind === 'int'}
  <Fader label={def.label} {value} min={def.min ?? 0} max={def.max ?? 1} step={def.step} whole={def.kind === 'int'} unit={def.unit} {explain} {driven} def={def.def as number} onchange={set} />
{:else if def.kind === 'seed'}
  <div class="line nodrag nopan" {@attach tip(explain)}>
    <label><span>{def.label}</span><input class="mono" inputmode="numeric" disabled={driven} {value} onchange={(e) => set(Math.abs(parseInt(e.currentTarget.value, 10)) || 0)} onkeydown={(e) => e.stopPropagation()} /></label>
    {#if !driven}<button class="go" onclick={() => set(1 + Math.floor(Math.random() * 999999))} aria-label="Roll {def.label}" {@attach tip('Roll the dice for this one')}><Icon name="dice" size={16} /></button>{/if}
  </div>
{:else if menu.length}
  <div class="line nodrag nopan" {@attach tip(explain)}><span aria-hidden="true">{def.label}</span><Pick plain label={def.label} options={menu} {value} normal={def.def} disabled={driven} tryAll={def.kind === 'choice' ? tryAll : undefined} onchange={set} /></div>
{:else if def.kind === 'bool'}
  <label class="line check nodrag nopan" {@attach tip(explain)}><span>{def.label}</span><input type="checkbox" disabled={driven} checked={!!value} onchange={(e) => set(e.currentTarget.checked)} /></label>
{:else if def.kind === 'numbers'}
  <label class="stack nodrag nopan" {@attach tip(explain)}><span class="sr">{def.label}</span><input class="mono" disabled={driven} value={(value as number[]).slice(0, 64).map((x) => Math.round(x * 1000) / 1000).join(' ')} onchange={(e) => set(list(e.currentTarget.value))} onkeydown={(e) => e.stopPropagation()} /></label>
{:else if def.kind === 'bars'}
  <div {@attach tip(explain)}><Bars {value} {driven} onchange={set} /></div>
{:else if def.kind === 'grid'}
  <div {@attach tip(explain)}><GridEdit {value} {driven} rowNames={rows} onchange={set} /></div>
{:else if def.kind === 'notes'}
  <div {@attach tip(explain)}><NotesEdit {value} onchange={set} /></div>
{:else if def.kind === 'song'}
  <div {@attach tip(explain)}><SongPick node={node.id} {value} /></div>
{:else if def.kind === 'json'}
  <button class="open nodrag nopan" {@attach tip(explain)} onclick={() => { app.settingsFor = node.id; app.dialog = 'settings'; }}><Icon name="gear" size={15} /> All settings{changed ? ` (${changed} changed)` : ''}</button>
{:else}
  <label class="line text nodrag nopan" {@attach tip(explain)}><span class={{ sr: name === 'value' || name === 'text' }}>{def.label}</span>
    {#if node.type === 'note'}<textarea rows="3" {value} oninput={(e) => set(e.currentTarget.value)} onkeydown={(e) => e.stopPropagation()}></textarea>
    {:else}<input {value} oninput={(e) => set(e.currentTarget.value)} onkeydown={(e) => e.stopPropagation()} spellcheck="false" />{/if}
    {#if node.type === 'seed'}<button class="go" onclick={(e) => { e.preventDefault(); set(String(1 + Math.floor(Math.random() * 999999))); }} aria-label="Roll a new seed" {@attach tip('Roll the dice for this one')}><Icon name="dice" size={16} /></button>{/if}
  </label>
{/if}

<style>
  .line, .stack { display: flex; align-items: center; gap: 6px; min-height: 26px; border-radius: 6px; background: var(--sunk); padding-left: 8px; font-size: 12.5px; }
  .line label { display: contents; }
  .line span { flex: 0 1 auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 34px; }
  .line input:not([type='checkbox']), .stack input { flex: 1; min-width: 0; height: 26px; border: 0; background: none; text-align: right; font-size: 12.5px; padding: 0 8px 0 0; text-overflow: ellipsis; }
  .text input { text-align: left !important; }
  .stack { padding: 0; }
  .stack input { text-align: left; padding: 0 8px; width: 100%; }
  .check { justify-content: space-between; cursor: pointer; }
  .check input { width: 16px; height: 16px; margin: 0 7px 0 0; accent-color: var(--leaf); }
  textarea { flex: 1; min-height: 64px; border: 0; background: none; padding: 6px 8px 6px 0; resize: vertical; }
  .go { flex: none; width: 28px; height: 26px; border: 0; border-radius: 0 6px 6px 0; background: var(--sun); color: var(--on-sun); display: grid; place-items: center; }
  .open { display: flex; align-items: center; gap: 6px; width: 100%; height: 28px; border: 1px solid var(--line); border-radius: 6px; background: var(--raise); padding: 0 8px; font-size: 12.5px; font-weight: 550; }
  .open:hover { border-color: var(--dim); }
  :disabled { opacity: 0.75; }
  :focus-visible { outline-offset: -1px; }
  @media (pointer: coarse) { .line, .stack, .go, .open { min-height: 36px; } .go { width: 40px; } }
</style>
