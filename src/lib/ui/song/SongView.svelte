<script lang="ts">
  import { GM } from '../../core/gm';
  import { getDef } from '../../core/graph';
  import { REROLL_NAMES, rerollSeeds } from '../../core/nodes/abundant';
  import { NOTE_NAMES, SCALES } from '../../core/theory';
  import type { Settings } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  import Fader from '../controls/Fader.svelte';
  import Param from '../controls/Param.svelte';
  import Icon from '../Icon.svelte';
  import { tip, type Tip } from '../help/tips.svelte';
  import SeedHead from './SeedHead.svelte';

  /** What each “reroll one part” button does to the song. */
  const REROLL: Record<string, string> = {
    Melody: 'A new tune over the same chords, bass and drums.',
    Harmony: 'New chords. Every part follows them, so a lot moves.',
    Bass: 'A new bassline under the same song.',
    'Inner voices': 'New patterns for the parts between tune and bass.',
    Drums: 'A new drummer in the same band.',
    Instruments: 'The same notes, played by other instruments.',
    Structure: 'A new order of sections, with a new way of building up.',
    'Key and scale': 'A new home note and mood. Bars may count differently too.',
    Tempo: 'A new speed.',
    Effects: 'New movement in the sound. The notes stay the same.',
  };
  const abundantTip = (text: string, tryIt?: string): Tip => ({ text, tryIt, side: 'left' });
  const main = $derived(app.mainSeed);
  const seed = $derived(main ? String(app.param(main.id, main.key)) : '');
  const composer = $derived(app.composer);
  const settings = $derived((composer ? app.param(composer.id, 'settings') : {}) as Settings);
  const song = $derived(app.song);
  const put = (s: Settings, drop: string[] = []) => {
    const next = { ...settings, ...s };
    for (const k of drop) delete next[k];
    app.set(composer!.id, 'settings', next);
  };
  const dice = () => app.setSeed(String(1 + Math.floor(Math.random() * 999999)));
  const seedAt = $derived(app.seeds.indexOf(seed));
  const older = $derived(app.seeds[seedAt + 1]);

  // Quick controls write straight into the original's own settings.
  const scale = $derived(settings.majorScaleLikelihood === 0 ? 'Minor' : settings.minorScaleLikelihood === 0 ? 'Major' : 'Either');
  const meter = $derived.by(() => {
    const on = [2, 3, 4].filter((k) => settings[`timeSignature${k}Likelihood`] === 1);
    return on.length === 1 && [2, 3, 4].every((k) => k === on[0] || settings[`timeSignature${k}Likelihood`] === 0) ? String(on[0]) : 'Any';
  });
  const key = $derived(settings.setScaleBaseNote ? (Number(settings.scaleBaseNote ?? 60) % 12) : -1);
  const tempo = $derived((settings.tempoRange as number[] | undefined) ?? [60, 140]);
  const BANDS = ['acoustic', 'electric', 'electronic'];
  const band = $derived.by(() => {
    const on = BANDS.filter((k) => settings[`${k}Likelihood`] === 1);
    return on.length === 1 ? on[0] : 'any';
  });
  const only = (names: string[], on: string) => Object.fromEntries(names.map((n) => [n, +(n === on)]));

  const groups = REROLL_NAMES.map((n) => ({ name: n, keys: Object.keys(rerollSeeds(n, 1)) }));
  const isOwn = (keys: string[]) => keys.length > 0 && keys.every((k) => k in settings);
  const changed = $derived(Object.keys(settings).length);

  const facts = $derived.by(() => {
    if (!song) return [];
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
      ...(app.listening ? [] : [['Length', `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`]]),
      ['Notes', song.tracks.reduce((a, t) => a + t.notes.length, 0).toLocaleString('en')],
    ];
  });
  /** Nodes worth having on the front of a home-made graph. */
  const knobs = $derived(app.doc.nodes.filter((n) => ['seed', 'number', 'mood', 'words'].includes(n.type) && n.id !== main?.id));
  const output = $derived(app.doc.nodes.find((n) => n.type === 'output'));
  const usesBpm = $derived(output && !app.wired.has(`${output.id}.timing`));
</script>

<div class="view scroll">
  <section class="bloom" aria-label="The song">
    {#if song}<SeedHead {song} live />{:else}<div class="none"><p>{app.busy ? 'Composing…' : 'Nothing is plugged into Listen yet, so there is no song to show.'}</p>{#if !app.busy}<button class="btn sun" onclick={() => app.setView('nodes')}>Open the nodes</button>{/if}</div>{/if}
  </section>

  <section class="panel">
    <input class="title" aria-label="Song name" value={app.doc.name} onchange={(e) => app.commit({ ...app.doc, name: e.currentTarget.value.trim() || 'Untitled' })} />
    {#if main}
      <label class="seedbox" {@attach tip({ title: 'Seed', text: 'The number everything grows from. Write it down and you can always come back to this song.', tryIt: 'Your birthday, or a friend’s name.' })}><span>Seed</span>
        <input class="mono" value={seed} spellcheck="false" autocomplete="off" aria-describedby="seedhint" onchange={(e) => app.setSeed(e.currentTarget.value.trim())} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
      <div class="acts">
        <button class="btn sun big" onclick={dice} {@attach tip({ title: 'New seed', text: 'A completely new song. Your settings below stay.' })}><Icon name="dice" />New seed</button>
        <button class="btn big" disabled={!older} onclick={() => older && app.setSeed(older)} {@attach tip(older ? `Back to ${older}` : 'No earlier seeds yet')}><Icon name="undo" />Previous</button>
      </div>
      <p class="hint dim" id="seedhint">{composer ? 'The same seed always grows the same song, here and on the original Abundant Music site.' : 'Any number or word. The same seed always grows the same song.'}</p>
    {/if}

    {#if composer}
      <h3>The basics</h3>
      <div class="grid">
        <label {@attach tip(abundantTip('Major sounds bright, minor sounds sad.', 'Switch it while the song plays.'))}><span>Mood</span><select class="field" value={scale} onchange={(e) => { const v = e.currentTarget.value; put(v === 'Either' ? {} : { majorScaleLikelihood: +(v === 'Major'), minorScaleLikelihood: +(v === 'Minor') }, v === 'Either' ? ['majorScaleLikelihood', 'minorScaleLikelihood'] : []); }}><option value="Either">Major or minor</option><option>Major</option><option>Minor</option></select></label>
        <label {@attach tip(abundantTip('The home note. Moves everything up or down, but the tune keeps its shape.'))}><span>Key</span><select class="field" value={key} onchange={(e) => { const v = +e.currentTarget.value; put(v < 0 ? {} : { setScaleBaseNote: true, scaleBaseNote: 60 + v }, v < 0 ? ['setScaleBaseNote', 'scaleBaseNote'] : []); }}><option value={-1}>Any</option>{#each NOTE_NAMES as n, i (n)}<option value={i}>{n}</option>{/each}</select></label>
        <label {@attach tip(abundantTip('How many beats before “one” comes round again. 4 is most pop, 3 is a waltz, 2 is a march.', 'Set it to 3 and tap along.'))}><span>Beats per bar</span><select class="field" value={meter} onchange={(e) => { const v = e.currentTarget.value; const ks = [2, 3, 4].map((k) => `timeSignature${k}Likelihood`); put(v === 'Any' ? {} : only(ks, `timeSignature${v}Likelihood`), v === 'Any' ? ks : []); }}><option>Any</option><option>2</option><option>3</option><option>4</option></select></label>
        <label {@attach tip(abundantTip('Which kind of band plays it. The notes stay the same.'))}><span>Instruments</span><select class="field" value={band} onchange={(e) => { const v = e.currentTarget.value; const ks = BANDS.map((b) => `${b}Likelihood`); put(v === 'any' ? {} : only(ks, `${v}Likelihood`), v === 'any' ? ks : []); }}><option value="any">Any</option><option value="acoustic">Acoustic</option><option value="electric">Electric</option><option value="electronic">Electronic</option></select></label>
      </div>
      <div class="faders">
        <Fader label="Slowest tempo" explain={() => ({ title: 'Slowest tempo', text: 'The seed picks a speed between these two. Set both the same to choose it yourself.', ends: ['calm', 'quick'], side: 'left' })} value={tempo[0]} min={30} max={240} whole def={60} onchange={(v) => put({ tempoRange: [v, Math.max(v, tempo[1])] })} />
        <Fader label="Fastest tempo" explain={() => ({ title: 'Fastest tempo', text: 'The seed picks a speed between these two. Full sections may go slightly faster still.', ends: ['calm', 'racing'], side: 'left' })} value={tempo[1]} min={30} max={240} whole def={140} onchange={(v) => put({ tempoRange: [Math.min(v, tempo[0]), v] })} />
        {#if usesBpm && output}<Param node={output} name="bpm" def={getDef('output')!.params.bpm} />{/if}
      </div>

      <h3>Keep the song, reroll one part</h3>
      <div class="chips">
        {#each groups as g (g.name)}
          <span class={['chip', { own: isOwn(g.keys) }]}><button onclick={() => put(rerollSeeds(g.name, 1 + Math.floor(Math.random() * 1e9)))} {@attach tip({ title: g.name, text: REROLL[g.name] ?? `New dice for ${g.name.toLowerCase()} only.` })}><Icon name="dice" size={14} />{g.name}</button>{#if isOwn(g.keys)}<button class="x" onclick={() => put({}, g.keys)} aria-label="Put {g.name.toLowerCase()} back" {@attach tip('Put it back')}><Icon name="close" size={13} /></button>{/if}</span>
        {/each}
      </div>

      <div class="deep">
        <button class="btn" onclick={() => { app.settingsFor = composer.id; app.dialog = 'settings'; }} {@attach tip({ title: 'All settings', text: 'Every knob of the original, each with a plain explanation, and what it changed.' })}><Icon name="gear" size={16} />All settings{changed ? ` (${changed} changed)` : ''}</button>
        {#if changed}<button class="btn quiet" onclick={() => { app.set(composer.id, 'settings', {}); app.say('All settings are back to normal', true); }}>Reset them</button>{/if}
      </div>
    {:else if usesBpm && output}
      <div class="faders"><Param node={output} name="bpm" def={getDef('output')!.params.bpm} /></div>
    {/if}

    {#if knobs.length}
      <h3>Controls in this graph</h3>
      <div class="faders">
        {#each knobs as n (n.id)}{#each Object.entries(getDef(n.type)!.params).filter(([k, d]) => !d.more && !app.wired.has(`${n.id}.${k}`)) as [k, d] (k)}<Param node={n} name={k} def={{ ...d, label: n.title && Object.keys(getDef(n.type)!.params).length === 1 ? n.title : d.label }} />{/each}{/each}
      </div>
    {/if}

    <button class="inside" onclick={() => app.setView('nodes')}><Icon name="nodes" size={22} /><span><b>See how it is wired</b><small>{app.doc.nodes.length} {app.doc.nodes.length === 1 ? 'node' : 'nodes'} on the canvas. Reroute the numbers, add your own.</small></span><Icon name="chevron" /></button>

    {#if song}
      <h3>About this song</h3>
      <dl>{#each facts as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
      <ul>{#each song.tracks as t, i (t.id)}<li><i style:background={trackColor(i, app.dark)}></i>{t.name}{#if !t.drums && GM[t.program] !== t.name}<span class="dim">{GM[t.program]}</span>{/if}</li>{/each}</ul>
    {/if}
  </section>
</div>

<style>
  .view { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 440px); height: 100%; }
  .bloom { position: sticky; top: 0; display: grid; place-items: center; height: calc(100dvh - 56px - var(--dock) - 2px); padding: 26px; container-type: size; }
  .bloom > :global(.head) { width: min(100cqw - 20px, 100cqh - 20px); }
  .none { text-align: center; max-width: 300px; display: grid; gap: 14px; justify-items: center; color: var(--dim); }
  .panel { padding: 26px 28px 40px 12px; }
  .title { display: block; width: 100%; border: 0; background: none; padding: 0 0 10px; font: 700 26px/1.1 var(--display); letter-spacing: -0.02em; text-overflow: ellipsis; }
  .seedbox { display: flex; align-items: baseline; gap: 12px; padding: 8px 16px; border-radius: 12px; background: var(--raise); border: 1px solid var(--line); }
  .seedbox:focus-within { outline: 2px solid var(--leaf); }
  .seedbox span { font-weight: 600; color: var(--dim); }
  .seedbox input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font-size: 34px; font-weight: 500; letter-spacing: -0.03em; padding: 0; line-height: 1.25; }
  .acts { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin: 10px 0 8px; }
  .big { min-height: 44px; font-size: 15px; }
  .hint { font-size: 13px; }
  h3 { margin: 26px 0 10px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 10px; }
  .grid label span { display: block; font-size: 12.5px; color: var(--dim); margin-bottom: 2px; }
  .faders { display: grid; gap: 6px; margin-top: 10px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; background: var(--raise); overflow: hidden; }
  .chip button { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 11px 0 9px; border: 0; background: none; font-weight: 550; }
  .chip button:hover { background: var(--sunk); }
  .chip.own { border-color: var(--sun-deep); background: color-mix(in oklab, var(--sun), var(--raise) 70%); }
  .chip .x { padding: 0 8px 0 2px; }
  .deep { display: flex; gap: 6px; margin-top: 14px; }
  .inside { display: flex; align-items: center; gap: 14px; width: 100%; margin-top: 26px; padding: 13px 14px; border: 0; border-radius: 12px; background: var(--leaf); color: var(--panel); text-align: left; }
  .inside:hover { background: color-mix(in oklab, var(--leaf), var(--ink) 18%); }
  .inside span { flex: 1; }
  .inside b { display: block; font: 650 16px var(--display); }
  .inside small { display: block; opacity: 0.88; font-size: 13px; }
  dl { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
  dt { font-size: 12.5px; color: var(--dim); }
  dd { margin: 0; font-weight: 600; }
  ul { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 5px; }
  li { display: flex; align-items: center; gap: 8px; }
  li i { width: 10px; height: 10px; border-radius: 50%; }
  @media (max-width: 860px) {
    .view { grid-template-columns: minmax(0, 1fr); }
    .bloom { position: static; height: auto; padding: 14px 14px 0; container-type: inline-size; }
    .bloom > :global(.head) { width: min(100cqw, 46dvh); }
    .none { padding: 40px 0; }
    .panel { padding: 14px 16px 30px; }
  }
</style>
