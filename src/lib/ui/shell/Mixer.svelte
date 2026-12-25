<script lang="ts">
  import { tip } from '../help/tips.svelte';
  import { GM } from '../../core/gm';
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  let { song }: { song: Song } = $props();
  const m = $derived(app.doc.mix);
</script>

<section aria-label="Mixer">
  <header><h3>Mixer</h3>{#if Object.keys(m).length}<button onclick={() => app.resetMix()}>Reset</button>{/if}</header>
  <div class="rows scroll">
    {#each song.tracks as t, i (t.id)}
      {const x = $derived(m[t.id] ?? {})}
      <div class="track">
        <i style:background={trackColor(i, app.dark)}></i>
        <span class="n"><b>{t.name}</b>{#if !t.drums && GM[t.program] !== t.name}<small class="dim">{GM[t.program]}</small>{/if}</span>
        <button class="ms" aria-pressed={!!x.mute} onclick={() => app.setMix(t.id, { mute: !x.mute })} aria-label="Mute {t.name}" {@attach tip('Silences this part. The quickest way to learn what it does.')}>Mute</button>
        <button class="ms solo" aria-pressed={!!x.solo} onclick={() => app.setMix(t.id, { solo: !x.solo })} aria-label="Solo {t.name}" {@attach tip('Hear this part alone')}>Solo</button>
        <input type="range" min="0" max="1" step="0.01" value={x.vol ?? t.vol} aria-label="Volume of {t.name}" {@attach tip('How loud this part is')} oninput={(e) => app.setMix(t.id, { vol: +e.currentTarget.value })} />
        <input class="pan" type="range" min="0" max="1" step="0.01" value={x.pan ?? t.pan} aria-label="Left to right, {t.name}" {@attach tip({ text: 'Where it stands between your speakers.', ends: ['left', 'right'], more: 'Double-click for the middle.' })} oninput={(e) => app.setMix(t.id, { pan: +e.currentTarget.value })} ondblclick={() => app.setMix(t.id, { pan: 0.5 })} />
      </div>
    {:else}<p class="dim">Nothing is playing into the mixer yet.</p>{/each}
  </div>
</section>

<style>
  section { position: fixed; right: 12px; bottom: calc(var(--dock) + 10px); z-index: 35; width: min(520px, calc(100vw - 24px)); border: 1px solid var(--line); border-radius: 14px; background: var(--panel); box-shadow: 0 14px 40px rgb(0 0 0 / 0.22); }
  header { display: flex; justify-content: space-between; padding: 12px 16px 6px; }
  header button { border: 0; background: none; padding: 0; font-weight: 600; text-decoration: underline; }
  .rows { max-height: min(52vh, 440px); padding: 0 12px 12px 16px; }
  .track { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto auto 104px 62px; align-items: center; gap: 8px; min-height: 40px; }
  i { width: 10px; height: 22px; border-radius: 3px; }
  .n b, .n small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.25; }
  .n b { font-weight: 600; }
  .ms { height: 26px; padding: 0 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--raise); font-size: 12px; }
  .ms[aria-pressed='true'] { background: var(--bad); border-color: var(--bad); color: var(--panel); }
  .solo[aria-pressed='true'] { background: var(--sun); border-color: var(--sun-deep); color: var(--on-sun); }
  input { width: 100%; accent-color: var(--leaf); }
  @media (max-width: 480px) { .track { grid-template-columns: 8px minmax(0, 1fr) auto auto 80px; } .pan { display: none; } }
</style>
