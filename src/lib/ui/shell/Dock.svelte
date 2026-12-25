<script lang="ts">
  import { getDef } from '../../core/graph';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  import { tip } from '../help/tips.svelte';
  import { keysOf } from '../keys/commands';
  import Icon from '../Icon.svelte';
  import Mixer from './Mixer.svelte';
  const song = $derived(app.heard);
  const len = $derived(song?.len || 1);
  let box = $state<HTMLCanvasElement>();
  let width = $state(600);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const now = $derived((void song, clock(app.audio.seconds(app.beat))));
  const total = $derived((void app.player, song ? clock(app.audio.seconds(song.len)) : '0:00'));
  const hearing = $derived.by(() => {
    const l = app.listening;
    if (!l) return '';
    if (l.label) return l.label;
    const n = app.nodes.get(l.node);
    return n ? (n.title ?? getDef(n.type)!.name) : '';
  });

  $effect(() => {
    const c = box;
    if (!c || !song) return;
    const dark = app.dark;
    const h = 34;
    const r = devicePixelRatio || 1;
    c.width = Math.max(1, width * r);
    c.height = h * r;
    const x = c.getContext('2d')!;
    x.scale(r, r);
    let lo = 127;
    let hi = 0;
    for (const t of song.tracks) if (!t.drums) for (const n of t.notes) ((lo = Math.min(lo, n.p)), (hi = Math.max(hi, n.p)));
    if (hi < lo) ((lo = 40), (hi = 80));
    song.tracks.forEach((t, i) => {
      x.fillStyle = trackColor(i, dark);
      x.globalAlpha = t.drums ? 0.45 : 0.85;
      for (const n of t.notes) {
        const y = t.drums ? h - 3.5 : 1 + ((hi - n.p) / (hi - lo + 1)) * (h - 7);
        x.fillRect((n.t / song.len) * width, y, Math.max(0.8, ((t.drums ? 0.1 : n.d) / song.len) * width - 0.3), t.drums ? 3 : 2);
      }
    });
  });
  function seek(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    app.audio.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * len);
  }
  function nudge(e: KeyboardEvent) {
    const step = song?.timing.beatsPerBar ?? 4;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      app.audio.seek(app.beat + (e.key === 'ArrowRight' ? step : -step));
    }
  }
  const isLoop = (t: number, d: number) => app.loop?.[0] === t && app.loop[1] === t + d;
</script>

{#if app.mixerOpen && song}<Mixer {song} />{/if}
<footer>
  <div class="move">
    <button class="play" onclick={() => app.toggle()} disabled={!song} aria-label={app.player.playing ? 'Pause' : 'Play'} {@attach tip({ title: app.player.playing ? 'Pause' : 'Play', keys: keysOf('play') })}>
      {#if app.player.loading !== null}<svg class="ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" pathLength="1" stroke-dasharray="{Math.max(0.08, app.player.loading)} 1" /></svg>{/if}
      <Icon name={app.player.playing ? 'pause' : 'play'} size={24} />
    </button>
    <button class="btn quiet icon small" onclick={() => app.audio.stop()} aria-label="Back to the start" {@attach tip('Back to the start')}><Icon name="stop" size={16} /></button>
  </div>
  <div class="mid">
    {#if app.listening}
      <div class="only"><span>{app.listening.before ? 'Hearing' : 'Hearing only'} <b>{hearing}</b></span><button onclick={() => (app.listening?.before ? app.hearBefore(false) : app.stopListening())}>Back to the song</button></div>
    {:else if song?.timing.sections.length}
      <div class="sections">{#each song.timing.sections as s, i (i)}<button class={{ on: isLoop(s.t, s.d) }} style:left="{(s.t / len) * 100}%" style:width="{(s.d / len) * 100}%" {@attach tip({ title: s.name, text: isLoop(s.t, s.d) ? 'Click to stop looping it.' : 'Click to play this section over and over while you change things.' })} onclick={() => app.setLoop(isLoop(s.t, s.d) ? null : [s.t, s.t + s.d])}>{(s.d / len) * width < 24 ? '' : s.name}</button>{/each}</div>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="roll" bind:clientWidth={width} role="slider" tabindex="0" aria-label="Position in the song" aria-valuemin={0} aria-valuemax={Math.round(len)} aria-valuenow={Math.round(app.beat)} aria-valuetext={now} onpointerdown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }} onkeydown={nudge}>
      <canvas bind:this={box}></canvas>
      {#if app.loop}<span class="loop" style:left="{(app.loop[0] / len) * 100}%" style:width="{((app.loop[1] - app.loop[0]) / len) * 100}%"></span>{/if}
      <i style:left="{(app.beat / len) * 100}%"></i>
      {#if app.busy}<em>Composing…</em>{/if}
    </div>
  </div>
  <span class="time mono">{now} <span class="dim">/ {total}</span></span>
  <div class="right">
    <button class="btn quiet icon" aria-pressed={app.repeat} onclick={() => app.setRepeat(!app.repeat)} aria-label="Repeat" {@attach tip({ title: 'Repeat', text: 'Starts over when the song ends.' })}><Icon name="repeat" /></button>
    <label class="vol" {@attach tip('Volume')}><Icon name="volume" /><input type="range" min="0" max="1" step="0.01" value={app.volume} aria-label="Volume" oninput={(e) => app.setVolume(+e.currentTarget.value)} /></label>
    <button class="btn quiet" aria-pressed={app.mixerOpen} onclick={() => (app.mixerOpen = !app.mixerOpen)} aria-label="Mixer" {@attach tip({ title: 'Mixer', text: 'How loud each part is and where it stands. Mute one to hear what it was doing.' })}><Icon name="mixer" /><span class="t">Mixer</span></button>
  </div>
</footer>

<style>
  footer { display: flex; align-items: center; gap: 14px; min-height: var(--dock); padding: 6px 14px calc(6px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--panel); position: relative; z-index: 30; }
  .move { display: flex; align-items: center; gap: 4px; }
  .play { position: relative; display: grid; place-items: center; width: 48px; height: 48px; border: 0; border-radius: 50%; background: var(--sun); color: var(--on-sun); }
  .play:hover:not(:disabled) { background: color-mix(in oklab, var(--sun), white 20%); }
  .play:disabled { opacity: 0.5; }
  .ring { position: absolute; inset: 0; rotate: -90deg; }
  .ring circle { fill: none; stroke: var(--leaf); stroke-width: 4; }
  .mid { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .sections { position: relative; height: 17px; }
  .sections button { position: absolute; top: 0; height: 17px; padding: 0 5px; border: 0; border-left: 1.5px solid var(--line); background: none; font-size: 11px; line-height: 17px; text-align: left; color: var(--dim); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .sections button:hover { color: var(--ink); background: var(--sunk); }
  .sections button.on { background: var(--leaf); color: var(--panel); border-radius: 3px; }
  .only { display: flex; gap: 10px; font-size: 12px; height: 17px; align-items: center; }
  .only button { border: 0; background: none; padding: 0; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
  .roll { position: relative; height: 38px; padding: 2px 0; border-radius: 6px; background: var(--sunk); cursor: pointer; touch-action: none; overflow: hidden; }
  canvas { display: block; width: 100%; height: 34px; }
  i { position: absolute; inset-block: 0; width: 2px; margin-left: -1px; background: var(--ink); }
  .loop { position: absolute; inset-block: 0; background: color-mix(in oklab, var(--leaf), transparent 80%); }
  em { position: absolute; right: 8px; top: 9px; font-style: normal; font-size: 12px; background: var(--panel); padding: 1px 8px; border-radius: 5px; }
  .time { font-size: 13px; white-space: nowrap; }
  .right { display: flex; align-items: center; gap: 4px; }
  .vol { display: flex; align-items: center; gap: 6px; }
  .vol input { width: 88px; accent-color: var(--leaf); }
  @media (max-width: 1020px) { .t { display: none; } }
  @media (max-width: 760px) { footer { gap: 8px; padding-inline: 8px; } .vol, .small, .time .dim, .right .btn:first-child { display: none; } .time { font-size: 12px; } }
</style>
