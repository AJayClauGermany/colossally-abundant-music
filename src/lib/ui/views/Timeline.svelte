<script lang="ts">
  /** The whole song laid out from left to right, one line per part. */
  import { GM } from '../../core/gm';
  import { chordName, clamp } from '../../core/theory';
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { trackColor } from '../colors';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import { about, sceneOf, type Dot } from './scene';
  let { song }: { song: Song } = $props();

  const RULE = 40;
  let scroller = $state<HTMLDivElement>();
  let heads = $state<HTMLDivElement>();
  let main = $state<HTMLCanvasElement>();
  let rule = $state<HTMLCanvasElement>();
  let w = $state(0);
  let h = $state(0);
  let left = $state(0);
  let top = $state(0);
  let follow = $state(true);
  let hover = $state.raw<{ d: Dot | null; x: number; y: number; text: string } | null>(null);
  /** Bars being dragged across */ let sweep = $state.raw<[number, number] | null>(null);
  const k = Math.min(2, devicePixelRatio || 1);
  const seconds = (b: number) => app.audio.seconds(b);
  const bar = $derived(song.timing.beatsPerBar || 4);
  const fit = $derived(w / song.len);
  /** Pixels per beat. 0 means the whole song fits. */
  const px = $derived(Math.max(fit, app.zoom));
  const lane = $derived(clamp(h / Math.max(1, song.tracks.length), 46, 150));
  const tall = $derived(Math.max(h, lane * song.tracks.length));
  const scene = $derived(w && h ? sceneOf(song, w, h, app.dark, getComputedStyle(document.documentElement)) : null);
  /** Each part uses the full height of its own line. */
  const spans = $derived(song.tracks.map((t) => {
    const ps = [...new Set(t.notes.map((n) => n.p))].sort((a, b) => a - b);
    if (t.drums) return { drums: ps, lo: 0, hi: Math.max(1, ps.length - 1) };
    const [lo, hi] = [ps[0] ?? 60, ps[ps.length - 1] ?? 60];
    const pad = Math.max(0, (11 - (hi - lo)) / 2);
    return { drums: null, lo: lo - pad, hi: hi + pad };
  }));
  const chords = $derived.by(() => {
    const out: { t: number; d: number; name: string }[] = [];
    for (const c of song.harmony?.chords ?? []) {
      const name = chordName(c);
      const last = out[out.length - 1];
      if (last?.name === name && Math.abs(last.t + last.d - c.t) < 1e-6) last.d += c.d;
      else out.push({ t: c.t, d: c.d, name });
    }
    return out;
  });
  const row = (d: Dot) => {
    const s = spans[d.i];
    const at = s.drums ? s.drums.indexOf(d.p) : d.p - s.lo;
    const size = s.drums ? 5 : clamp((lane - 12) / (s.hi - s.lo + 1), 2.5, 9);
    return { y: d.i * lane + 6 + (1 - at / Math.max(1, s.hi - s.lo)) * (lane - 12 - size), size };
  };
  const loop = $derived(sweep ? [Math.min(...sweep), Math.max(...sweep) + bar] : app.loop);
  const isLoop = (t: number, d: number) => app.loop?.[0] === t && app.loop[1] === t + d;

  function sized(c: HTMLCanvasElement, cw: number, ch: number) {
    const [a, b] = [Math.round(cw * k), Math.round(ch * k)];
    if (c.width !== a || c.height !== b) ((c.width = a), (c.height = b));
    const x = c.getContext('2d')!;
    x.setTransform(k, 0, 0, k, 0, 0);
    x.clearRect(0, 0, cw, ch);
    return x;
  }
  // Bars and chords, above the notes.
  $effect(() => {
    if (!rule || !scene) return;
    const x = sized(rule, w, RULE);
    const every = [1, 2, 4, 8, 16, 32].find((n) => n * bar * px > 34) ?? 64;
    x.font = scene.font(11);
    for (let n = Math.max(0, Math.floor(left / px / bar / every)) * every; n * bar * px - left < w && n * bar < song.len; n += every) {
      const a = n * bar * px - left;
      x.fillStyle = scene.line;
      x.fillRect(a, 2, 1, RULE);
      x.fillStyle = scene.dim;
      if (a + 4 + x.measureText(String(n + 1)).width < w) x.fillText(String(n + 1), a + 4, 13);
    }
    x.font = scene.font(12, 650);
    const beat = app.beat;
    let now: [name: string, a: number, cw: number, nw: number] | null = null;
    for (const c of chords) {
      const a = c.t * px - left;
      const cw = c.d * px;
      if (a + cw < 0 || a > w) continue;
      const on = beat >= c.t && beat < c.t + c.d && (app.player.playing || beat > 0);
      if (cw > 5) {
        x.fillStyle = on ? scene.leaf : scene.line;
        x.beginPath();
        x.roundRect(a + 0.5, 20, cw - 1.5, 17, 4);
        x.fill();
      }
      const nw = x.measureText(c.name).width;
      if (on) now = [c.name, a, cw, nw];
      if (on || nw > cw - 6) continue;
      x.fillStyle = scene.ink;
      // The name stays in sight while its chord is partly off screen.
      x.fillText(c.name, clamp(4, a + 5, a + cw - nw - 3), 33);
    }
    // The chord being played always shows its name, even where there is no room for the others.
    if (now) {
      const [name, a, cw, nw] = now;
      const at = cw > nw + 6 ? clamp(4, a + 5, a + cw - nw - 3) : clamp(a + cw / 2 - nw / 2, 6, w - nw - 6);
      x.fillStyle = scene.leaf;
      x.beginPath();
      x.roundRect(at - 5, 20, nw + 10, 17, 4);
      x.fill();
      x.fillStyle = scene.bg;
      x.fillText(name, at, 33);
    }
  });
  $effect(() => {
    if (!main || !scene) return;
    const s = scene;
    const x = sized(main, w, h);
    const beat = app.beat;
    const X = (t: number) => t * px - left;
    x.translate(0, -top);
    song.timing.sections.forEach((q, n) => {
      if (n % 2 || X(q.t) > w || X(q.t + q.d) < 0) return;
      x.fillStyle = s.line;
      x.globalAlpha = 0.3;
      x.fillRect(X(q.t), 0, q.d * px, tall);
    });
    x.globalAlpha = 1;
    x.fillStyle = s.line;
    for (let i = 1; i <= song.tracks.length; i++) x.fillRect(0, i * lane, w, 1);
    const step = px > 26 ? 1 : bar * ([1, 2, 4, 8, 16].find((n) => n * bar * px > 16) ?? 32);
    for (let t = Math.floor(left / px / step) * step; X(t) < w && t <= song.len; t += step) {
      x.globalAlpha = Math.abs(t % bar) < 1e-6 ? 0.9 : 0.4;
      x.fillRect(X(t), 0, 1, tall);
    }
    if (loop) {
      x.globalAlpha = 0.16;
      x.fillStyle = s.leaf;
      x.fillRect(X(loop[0]), 0, (loop[1] - loop[0]) * px, tall);
      x.globalAlpha = 1;
      x.fillRect(X(loop[0]), 0, 2, tall);
      x.fillRect(X(loop[1]) - 2, 0, 2, tall);
    }
    const quiet = song.tracks.map((t) => app.levels(t).vol === 0 && !app.listening);
    const going = app.player.playing || beat > 0.01;
    for (const d of s.notes) {
      const a = X(d.t);
      const drums = spans[d.i].drums;
      const nw = drums ? 3 : Math.max(1.5, d.d * px - 1);
      if (a > w) break;
      if (a + nw < 0) continue;
      const { y, size } = row(d);
      if (y - top > h || y + size - top < 0) continue;
      const on = going && !quiet[d.i] && d.t <= beat && d.t + (drums ? 0.25 : d.d) > beat;
      x.fillStyle = s.color(d.i);
      x.globalAlpha = quiet[d.i] ? 0.14 : on ? 1 : 0.42 + 0.45 * d.v;
      if (on) {
        x.beginPath();
        x.roundRect(a - 1.5, y - 2, nw + 3, size + 4, 3);
        x.fill();
        x.strokeStyle = s.ink;
        x.lineWidth = 1.5;
        x.stroke();
      } else if (nw > 5 && size > 3) {
        x.beginPath();
        x.roundRect(a, y, nw, size, 2);
        x.fill();
      } else x.fillRect(a, y, nw, size);
    }
    x.globalAlpha = 1;
    if (hover?.d) {
      const { y, size } = row(hover.d);
      x.strokeStyle = s.ink;
      x.lineWidth = 1.5;
      x.strokeRect(X(hover.d.t) - 1.5, y - 1.5, Math.max(4, (spans[hover.d.i].drums ? 0 : hover.d.d) * px) + 2, size + 3);
    }
    x.fillStyle = s.ink;
    x.fillRect(X(beat) - 1, top, 2, h);
  });

  // While it plays, the song slides along under the playhead, until someone scrolls away.
  $effect(() => {
    if (!scroller || !follow || !app.player.playing || px <= fit * 1.001) return;
    const to = clamp(app.beat * px - w * 0.35, 0, song.len * px - w);
    if (Math.abs(scroller.scrollLeft - to) > 0.5) scroller.scrollLeft = to;
  });
  /** Zooms while one place stays where it is on screen. */
  function zoom(by: number, at = clamp(app.beat * px - left, 0, w)) {
    const t = (left + at) / px;
    app.setZoom(px * by <= fit * 1.02 ? 0 : Math.min(120, px * by));
    queueMicrotask(() => scroller && ((scroller.scrollLeft = t * Math.max(fit, app.zoom) - at), scrolled()));
  }
  // A last scroll can still arrive after the view has gone.
  const scrolled = () => { if (scroller) ((left = scroller.scrollLeft), (top = scroller.scrollTop)); };
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY / 220), e.clientX - scroller!.getBoundingClientRect().left);
    } else if (e.deltaX || e.shiftKey) follow = false;
  }
  const wheeled = (el: HTMLElement) => {
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  };
  const spot = (e: PointerEvent) => {
    const r = main!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top + top, t: clamp((e.clientX - r.left + left) / px, 0, song.len - 0.01) };
  };
  let start: { t: number; x: number; id: number } | null = null;
  function down(e: PointerEvent) {
    if (e.button || !scroller) return;
    // The scrollbars belong to the browser.
    const r = scroller.getBoundingClientRect();
    if (e.clientX - r.left > scroller.clientWidth || e.clientY - r.top > scroller.clientHeight) return void (follow = false);
    start = { t: spot(e).t, x: e.clientX, id: e.pointerId };
  }
  function move(e: PointerEvent) {
    const p = spot(e);
    if (start && e.pointerType === 'mouse') {
      hover = null;
      if (!sweep && Math.abs(e.clientX - start.x) < 6) return;
      scroller!.setPointerCapture(start.id);
      const at = (t: number) => Math.floor(t / bar + 1e-6) * bar;
      return void (sweep = [at(start.t), at(p.t)]);
    }
    if (e.pointerType !== 'mouse') return;
    const i = Math.floor(p.y / lane);
    let best: Dot | null = null;
    let bd = 8;
    if (scene) for (const d of scene.notes) {
      if ((d.t - p.t) * px > 8) break;
      if (d.i !== i) continue;
      const { y, size } = row(d);
      const q = Math.hypot(Math.max(0, (d.t - p.t) * px, (p.t - d.t - (spans[i].drums ? 0 : d.d)) * px), Math.max(0, y - p.y, p.y - y - size));
      if (q < bd) ((bd = q), (best = d));
    }
    hover = best ? { d: best, x: p.x, y: row(best).y - top, text: about(song, best, seconds) } : null;
  }
  function up(e: PointerEvent) {
    if (!start) return;
    if (sweep) app.setLoop([Math.min(...sweep), Math.min(song.len, Math.max(...sweep) + bar)]);
    else if (Math.abs(e.clientX - start.x) < 6) app.audio.seek(spot(e).t);
    start = sweep = null;
  }
  const mix = $derived(app.doc.mix);
  const seeLoop = $derived(!!app.loop);
</script>

<div class="tl">
  <div class="corner">
    <button class="btn quiet icon" aria-label="Zoom out" onclick={() => zoom(1 / 1.5)} disabled={px <= fit * 1.001} {@attach tip('Zoom out')}><Icon name="minus" size={16} /></button>
    <button class="btn quiet icon" aria-label="Zoom in" onclick={() => zoom(1.5)} {@attach tip({ text: 'Zoom in', more: 'Or hold Ctrl and scroll, or pinch the trackpad.' })}><Icon name="plus" size={16} /></button>
    <button class="btn quiet" aria-label="Show the whole song" onclick={() => app.setZoom(0)} disabled={px <= fit * 1.001} {@attach tip('Show the whole song')}>All</button>
  </div>
  <div class="over">
    <div class="secs" style:translate="{-left}px 0">
      {#each song.timing.sections as q, n (n)}
        <button class={{ on: isLoop(q.t, q.d) }} style:left="{q.t * px}px" style:width="{q.d * px}px" onclick={() => app.setLoop(isLoop(q.t, q.d) ? null : [q.t, q.t + q.d])} aria-label="Loop {q.name}" {@attach tip({ title: q.name, text: isLoop(q.t, q.d) ? 'Click to stop looping it.' : 'Click to play this section over and over while you change things.' })}><span style:left="{Math.max(0, Math.min(left - q.t * px, q.d * px - 60))}px">{q.d * px > 26 ? q.name : ''}</span></button>
      {/each}
    </div>
    <canvas bind:this={rule} style:width="{w}px" style:height="{RULE}px" aria-hidden="true"></canvas>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="heads" onwheel={(e) => scroller && (scroller.scrollTop += e.deltaY)}>
    <div bind:this={heads} style:translate="0 {-top}px">
      {#each song.tracks as t, i (t.id)}
        {const m = $derived(mix[t.id] ?? {})}
        <div class="head" style:height="{lane}px">
          <i style:background={trackColor(i, app.dark)}></i>
          <span class="n"><b>{t.name}</b>{#if !t.drums && GM[t.program] !== t.name}<small>{GM[t.program]}</small>{/if}</span>
          {#if !app.listening}
            <span class="ms"><button aria-pressed={!!m.mute} aria-label="Mute {t.name}" onclick={() => app.setMix(t.id, { mute: !m.mute })} {@attach tip('Mute: silences this part')}>M</button><button class="solo" aria-pressed={!!m.solo} aria-label="Solo {t.name}" onclick={() => app.setMix(t.id, { solo: !m.solo })} {@attach tip('Solo: hear this part alone')}>S</button></span>
          {/if}
        </div>
      {/each}
    </div>
  </div>
  <div class="body" bind:clientWidth={w} bind:clientHeight={h}>
    <canvas bind:this={main} style:width="{w}px" style:height="{h}px" aria-hidden="true"></canvas>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="scroller scroll" bind:this={scroller} tabindex="0" role="group" aria-label="Notes of every part" {@attach wheeled} onscroll={scrolled} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (start = sweep = null)} onpointerleave={() => (hover = null)}
      onkeydown={(e) => { if (e.key === '+' || e.key === '=') zoom(1.5); else if (e.key === '-') zoom(1 / 1.5); else if (e.key.startsWith('Arrow')) follow = false; }}>
      <div style:width="{song.len * px}px" style:height="{lane * song.tracks.length}px"></div>
    </div>
    {#if hover}<span class={['tip', { low: hover.y < 34 }]} style:left="{clamp(hover.x, 110, Math.max(110, w - 110))}px" style:top="{hover.y}px">{hover.text}</span>{/if}
    <div class="float">
      {#if seeLoop}<button class="btn" onclick={() => app.setLoop(null)}><Icon name="close" size={14} />Stop looping</button>{/if}
      {#if !follow && px > fit * 1.001}<button class="btn" onclick={() => { follow = true; if (scroller) scroller.scrollLeft = app.beat * px - w * 0.35; }}>Follow the music</button>{/if}
    </div>
  </div>
</div>

<style>
  .tl { display: grid; grid-template: auto minmax(0, 1fr) / 190px minmax(0, 1fr); width: 100%; height: 100%; min-height: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); overflow: hidden; }
  .corner { display: flex; align-items: center; padding: 0 6px; border: solid var(--line); border-width: 0 1px 1px 0; }
  .corner .btn { min-height: 32px; }
  .corner .btn:not(.icon) { padding: 0 9px; font-size: 13px; }
  .over { position: relative; overflow: hidden; border-bottom: 1px solid var(--line); }
  .secs { position: relative; height: 24px; }
  .secs button { position: absolute; top: 0; height: 24px; padding: 0; border: 0; border-left: 1px solid var(--line); background: none; font-size: 12.5px; font-weight: 600; text-align: left; overflow: hidden; }
  .secs span { position: relative; padding: 0 6px; white-space: nowrap; }
  .secs button:hover { background: var(--sunk); }
  .secs button.on { background: var(--leaf); color: var(--panel); }
  canvas { display: block; }
  .heads { overflow: hidden; border-right: 1px solid var(--line); }
  .head { display: flex; align-items: center; gap: 8px; padding: 0 8px 0 0; border-bottom: 1px solid var(--line); }
  .head i { align-self: stretch; width: 5px; }
  .n { flex: 1; min-width: 0; }
  .n b, .n small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.25; }
  .n b { font-weight: 600; font-size: 13px; }
  .n small { color: var(--dim); font-size: 12px; }
  .ms { display: flex; gap: 3px; }
  .ms button { width: 24px; height: 24px; padding: 0; border: 1px solid var(--line); border-radius: 6px; background: var(--raise); font-size: 11.5px; font-weight: 600; }
  .ms button:hover { border-color: var(--dim); }
  .ms button[aria-pressed='true'] { background: var(--bad); border-color: var(--bad); color: var(--panel); }
  .ms .solo[aria-pressed='true'] { background: var(--sun); border-color: var(--sun-deep); color: var(--on-sun); }
  .body { position: relative; overflow: hidden; }
  .body canvas { position: absolute; inset: 0; }
  .scroller { position: absolute; inset: 0; cursor: pointer; outline-offset: -2px; }
  .tip { position: absolute; z-index: 2; translate: -50% calc(-100% - 8px); padding: 4px 9px; border-radius: 7px; background: var(--ink); color: var(--panel); font-size: 12px; white-space: nowrap; pointer-events: none; }
  .tip.low { translate: -50% 18px; }
  .float { position: absolute; right: 12px; bottom: 16px; display: flex; gap: 6px; }
  .float .btn { box-shadow: var(--shadow); }
  @media (max-width: 760px) { .tl { grid-template-columns: 92px minmax(0, 1fr); } .ms, .n small { display: none; } .n b { font-size: 12px; white-space: normal; } .corner { padding: 0; justify-content: center; } .corner .btn.icon { width: 28px; } .corner .btn:not(.icon) { padding: 0 3px; } }
</style>
