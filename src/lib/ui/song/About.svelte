<script lang="ts">
  /** The side panel’s account of the song: the plain facts, how its parts relate, and who plays. Everything can be clicked to hear it. */
  import { family } from '../../core/compare';
  import { GM } from '../../core/gm';
  import { insights, pairs, players, type Insight } from '../../core/insights';
  import { noteName, NOTE_NAMES, SCALES } from '../../core/theory';
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  import { tip, type Tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { nodeName } from '../wires';
  import { clock } from '../views/scene';
  import { lookOf } from '../views/views';
  let { song }: { song: Song } = $props();

  const say = (s: Song) => (b: number) => {
    const q = s.timing.sections.findLast((x) => x.t <= b + 1e-6);
    return `${clock(app.audio.seconds(b))}${q ? `, ${q.name}` : ''}`;
  };
  const facts = $derived.by(() => {
    const c = song.harmony?.chords[0];
    const name = c && Object.entries(SCALES).find(([, s]) => s.length === c.scale.length && s.every((x, i) => x === c.scale[i]))?.[0];
    const sec = (void app.player, app.audio.seconds(song.len));
    const bpm = song.timing.tempo.map((t) => t.bpm);
    const lo = Math.round(Math.min(...bpm));
    const hi = Math.round(Math.max(...bpm));
    return [
      ...(c ? [['Starts in', `${NOTE_NAMES[c.key]} ${name?.toLowerCase() ?? ''}`]] : []),
      ['Tempo', lo === hi ? `${lo} bpm` : `${lo} to ${hi} bpm`],
      ['Beats per bar', String(song.timing.beatsPerBar)],
      ...(app.listening ? [] : [['Length', clock(sec)]]),
      ['Notes', song.tracks.reduce((a, t) => a + t.notes.length, 0).toLocaleString('en')],
    ];
  });
  // Only worded once the player knows the song, because it is the one that turns beats into seconds.
  const list = $derived((void app.player, void app.heard, insights(song, say(song))));
  /** The same things before the last edit, to show what it did to them */
  const old = $derived.by(() => {
    const c = app.change;
    return c?.before && c.diff && !c.diff.same ? new Map(insights(c.before, () => '').map((x) => [x.id, x])) : null;
  });
  const was = (x: Insight) => {
    const o = old?.get(x.id);
    return o && x.id !== 'full' && o.value !== x.value ? o : null;
  };
  function show(x: Insight) {
    app.setLook(x.look);
    if (x.at === undefined) return;
    app.stopListening();
    void app.audio.play(x.at);
  }
  const band = $derived(players(song));
  const ties = $derived(pairs(song, band));
  function about(i: number): Tip {
    const t = song.tracks[i];
    const me = band.findIndex((p) => p.name === family(t));
    const best = ties.filter((p) => p.a === me || p.b === me).sort((a, b) => b.together - a.together)[0];
    const lo = t.notes.reduce((a, n) => Math.min(a, n.p), 127);
    const hi = t.notes.reduce((a, n) => Math.max(a, n.p), 0);
    const first = t.notes[0]?.t ?? 0;
    const from = (app.makers[i] ?? []).map((id) => nodeName(app, id));
    return {
      title: t.name, side: 'left',
      facts: [
        ['Comes in at', say(song)(first)],
        ['Plays', `${t.notes.length.toLocaleString('en')} notes${t.drums ? '' : `, ${noteName(lo)} to ${noteName(hi)}`}`],
        ...(best && best.together > 0.1 ? [['Closest to', band[best.a === me ? best.b : best.a].name] as [string, string]] : []),
        ...(from.length ? [['Made by', from.join(' → ')] as [string, string]] : []),
      ],
      more: 'Click to see the node it comes from.',
    };
  }
  function find(i: number) {
    const ids = app.makers[i] ?? [];
    if (!ids.length) return;
    app.selection = [ids[ids.length - 1]];
    app.setView('nodes');
  }
</script>

<h3>About this song</h3>
<dl>{#each facts as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>

{#if list.length}
  <h3>How it fits together</h3>
  <ul class="in">
    {#each list as x (x.id)}
      {const o = $derived(was(x))}
      <li><button onclick={() => show(x)} {@attach tip({ title: x.title, text: x.why, tryIt: x.change, more: `Click to ${x.at === undefined ? 'see' : 'hear and see'} it in ${lookOf(x.look).name}.`, side: 'left' })}>
        <span class="top"><b>{x.title}</b><span class="val">{#if o}<s class="dim">{o.value}</s>{/if}<strong class={{ moved: o }}>{x.value}</strong></span></span>
        {#if x.value.endsWith('%')}<span class="meter" aria-hidden="true"><i style:width="{100 * Math.min(1, x.x)}%"></i>{#if o}<i class="old" style:left="{100 * Math.min(1, o.x)}%"></i>{/if}</span>{/if}
        <span class="text">{x.text}</span>
      </button></li>
    {/each}
  </ul>
{/if}

<h3>Who plays</h3>
<ul class="who">{#each song.tracks as t, i (t.id)}<li><button onclick={() => find(i)} {@attach tip(() => about(i))}><i style:background={trackColor(i, app.dark)}></i>{t.name}{#if !t.drums && GM[t.program] !== t.name}<span class="dim">{GM[t.program]}</span>{/if}<Icon name="chevron" size={13} /></button></li>{/each}</ul>

<style>
  h3 { margin: 26px 0 10px; }
  dl { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
  dt { font-size: 12.5px; color: var(--dim); }
  dd { margin: 0; font-weight: 600; }
  ul { list-style: none; margin: 0; padding: 0; }
  li button { width: 100%; border: 0; background: none; text-align: left; border-radius: 8px; }
  li button:hover { background: color-mix(in oklab, var(--ink), transparent 94%); }
  .in { margin-inline: -10px; display: grid; gap: 2px; }
  .in button { display: grid; gap: 3px; padding: 8px 10px; }
  .top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .top b { font-weight: 600; }
  .val { display: flex; align-items: baseline; gap: 8px; }
  strong { font: 700 17px var(--display); letter-spacing: -0.01em; }
  .moved { padding: 0 6px; border-radius: 5px; background: var(--sun); color: var(--on-sun); }
  s { font-size: 13px; }
  .meter { position: relative; height: 5px; border-radius: 3px; background: color-mix(in oklab, var(--ink), transparent 88%); }
  .meter i { position: absolute; inset: 0 auto 0 0; border-radius: 3px; background: var(--leaf); }
  .meter .old { width: 2px; inset-block: -3px; background: var(--ink); }
  .text { font-size: 13px; line-height: 1.4; color: var(--dim); text-wrap: pretty; }
  .who { margin-inline: -8px; }
  .who button { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 2px 8px; }
  .who i { flex: none; width: 10px; height: 10px; border-radius: 50%; }
  .who :global(svg) { margin-left: auto; color: var(--dim); opacity: 0; }
  .who button:hover :global(svg), .who button:focus-visible :global(svg) { opacity: 1; }
  @media (pointer: coarse) { .who button { min-height: 40px; } }
</style>
