<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { Doc } from '../../core/graph';
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { EngineClient } from '../../state/worker-client';
  import Fader from '../controls/Fader.svelte';
  import Icon from '../Icon.svelte';
  import Stage from '../views/Stage.svelte';
  interface Kid { id: string; doc: Doc; song: Song | null; error?: string }
  const N = 8;
  // A separate engine, so trying variations does not disturb the main song's results.
  const engine = new EngineClient();
  let amount = $state(0.35);
  let what = $state({ seeds: true, numbers: true, choices: true });
  let round = $state(1 + Math.floor(Math.random() * 1e6));
  let kids = $state.raw<Kid[]>([]);
  let ticket = 0;
  async function grow() {
    const mine = ++ticket;
    const r = round;
    kids = Array.from({ length: N }, (_, i) => ({ id: `§${r}.${i}`, doc: app.vary(r * 16 + i, { amount, ...what }), song: null }));
    for (let i = 0; i < N; i++) {
      const d = kids[i].doc;
      const a = await engine.ask({ op: 'song', doc: { nodes: d.nodes, edges: d.edges } });
      if (mine !== ticket) return;
      kids = kids.map((k, n) => (n === i ? { ...k, song: a.song ?? null, error: a.error } : k));
    }
  }
  $effect(() => {
    void [app.doc.nodes, app.doc.edges, amount, what.seeds, what.numbers, what.choices, round];
    const t = setTimeout(() => untrack(() => void grow()), 180);
    return () => clearTimeout(t);
  });
  onDestroy(() => {
    ticket++;
    engine.close();
    if (app.listening?.trial) app.stopListening();
  });
  function keep(k: Kid) {
    const was = app.player.playing && app.listening?.node === k.id;
    const at = app.beat;
    app.commit({ ...k.doc, name: app.doc.name });
    app.stopListening(false);
    app.say('That one is now your song', true);
    if (was) void app.audio.play(at);
  }
  function describe(k: Kid) {
    let n = 0;
    for (const x of k.doc.nodes) {
      const o = app.nodes.get(x.id);
      if (!o) continue;
      const a = { ...o.params, ...((o.params.settings as object) ?? {}) } as Record<string, unknown>;
      const b = { ...x.params, ...((x.params.settings as object) ?? {}) } as Record<string, unknown>;
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (key !== 'settings' && JSON.stringify(a[key]) !== JSON.stringify(b[key])) n++;
    }
    return n === 1 ? '1 thing changed' : `${n} things changed`;
  }
</script>

<div class="scroll view">
  <header>
    <div><h2>Variations on your song</h2><p class="dim">Each one is the same graph with different numbers. Keep the one you like and new variations grow from it.</p></div>
    <div class="ctl">
      <div class="amount"><Fader label="How different" value={amount} min={0.05} max={1} unit="%" def={0.35} onchange={(v) => (amount = v)} /></div>
      <div class="what" role="group" aria-label="What may change">
        <button class="btn" aria-pressed={what.seeds} onclick={() => (what.seeds = !what.seeds)}>Dice</button>
        <button class="btn" aria-pressed={what.numbers} onclick={() => (what.numbers = !what.numbers)}>Knobs</button>
        <button class="btn" aria-pressed={what.choices} onclick={() => (what.choices = !what.choices)}>Styles</button>
      </div>
      <button class="btn sun" onclick={() => round++}><Icon name="dice" size={16} />Eight more</button>
    </div>
  </header>
  <div class="grid">
    {#each kids as k (k.id)}
      {const on = $derived(app.listening?.node === k.id)}
      <article class={{ on }}>
        <button class="pic" disabled={!k.song} aria-label={on ? 'Stop' : 'Play this variation'} onclick={() => k.song && app.tryOut(k.id, 'a variation', k.song)}>
          {#if k.song}<div class="round"><Stage song={k.song} live={on} max={900} /></div>{:else}<span class={['blank', { grow: !k.error }]}></span>{/if}
          <span class="go"><Icon name={on ? 'stop' : 'play'} size={22} /></span>
        </button>
        <div class="foot"><small class="dim">{k.error ? 'This one did not work' : describe(k)}</small><button class="btn" disabled={!k.song} onclick={() => keep(k)}>Keep</button></div>
      </article>
    {/each}
  </div>
  <p class="dim tip">Lock a node on the canvas and variations will leave it alone.</p>
</div>

<style>
  .view { height: 100%; padding: 24px 28px 32px; }
  header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px 40px; align-items: end; max-width: 1240px; margin: 0 auto 22px; }
  header p { max-width: 460px; margin-top: 4px; }
  h2 { font-size: 26px; }
  .ctl { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  .amount { width: 210px; }
  .what { display: flex; gap: 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 44vw), 1fr)); gap: 14px; max-width: 1240px; margin: 0 auto; }
  article { border: 1px solid var(--line); border-radius: 14px; background: var(--raise); padding: 14px 12px 12px; }
  article.on { outline: 3px solid var(--sun); }
  .pic { position: relative; display: block; width: 100%; padding: 0; border: 0; background: none; border-radius: 50%; }
  .pic :global(canvas) { pointer-events: none; }
  .round { width: 100%; aspect-ratio: 1; }
  .blank { display: block; width: 100%; aspect-ratio: 1; border-radius: 50%; background: var(--sunk); }
  .grow { animation: breathe 1.1s ease-in-out infinite alternate; }
  @keyframes breathe { from { scale: 0.86; } }
  .go { position: absolute; inset: 0; margin: auto; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: var(--sun); color: var(--on-sun); opacity: 0; transition: opacity 0.12s; }
  .pic:hover:not(:disabled) .go, .pic:focus-visible .go { opacity: 1; }
  @media (hover: none) { .go { opacity: 0.94; width: 42px; height: 42px; } }
  .foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 12px; }
  .tip { text-align: center; margin-top: 22px; }
  @media (min-width: 960px) { .grid { grid-template-columns: repeat(4, 1fr); } }
  @media (max-width: 760px) { .view { padding: 16px 14px 24px; } article { padding: 10px; } }
</style>
