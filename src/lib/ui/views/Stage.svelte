<script lang="ts">
  /** Draws a song in one of several ways, follows along while it plays, and names what the pointer is on. */
  import type { Song } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { petals } from './petals';
  import { sceneOf, type Hit, type Pen } from './scene';
  import type { SongLook } from './views';
  let { song, look, live = false, max }: { song: Song | null; look?: SongLook; /** Follows the player and can be clicked */ live?: boolean; /** Most dots to draw */ max?: number } = $props();
  let box = $state<HTMLCanvasElement>();
  let w = $state(0);
  let h = $state(0);
  let hit = $state.raw<Hit | null>(null);
  const k = Math.min(2, devicePixelRatio || 1);
  const seconds = (b: number) => app.audio.seconds(b);
  const scene = $derived(song && w > 40 && h > 40 ? sceneOf(song, w, h, app.dark, getComputedStyle(document.documentElement)) : null);
  const painter = $derived(scene && (look?.make ? look.make(scene, seconds) : petals(scene, seconds, max)));
  function layer(alpha: number) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const x = c.getContext('2d')!;
    x.scale(k, k);
    painter!.paint!(x);
    if (alpha === 1) return c;
    const f = document.createElement('canvas');
    f.width = c.width;
    f.height = c.height;
    const y = f.getContext('2d')!;
    y.globalAlpha = alpha;
    y.drawImage(c, 0, 0);
    return f;
  }
  const full = $derived(painter?.paint ? layer(1) : null);
  const faint = $derived(painter?.paint && live && !painter.steady ? layer(0.26) : null);
  $effect(() => {
    void painter;
    hit = null;
  });

  function draw(x: Pen, beat: number, playing: boolean) {
    const going = playing || beat >= 0.01;
    if (full && (!going || !faint)) x.drawImage(full, 0, 0, w, h);
    else if (full && faint) {
      x.drawImage(faint, 0, 0, w, h);
      x.save();
      x.beginPath();
      painter!.cover?.(x, beat);
      x.clip();
      x.drawImage(full, 0, 0, w, h);
      x.restore();
    }
    x.save();
    if (live && (going || !full || painter!.steady)) painter!.live?.(x, beat, playing);
    x.restore();
  }
  $effect(() => {
    const c = box;
    if (!c || !w || !h) return;
    const [cw, ch] = [Math.round(w * k), Math.round(h * k)];
    if (c.width !== cw || c.height !== ch) ((c.width = cw), (c.height = ch));
    const x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cw, ch);
    if (!painter) return;
    x.scale(k, k);
    draw(x, live ? app.beat : 0, live && app.player.playing);
    x.save();
    hit?.mark?.(x);
    x.restore();
  });

  const find = (e: PointerEvent) => {
    const r = box!.getBoundingClientRect();
    return painter?.find?.(e.clientX - r.left, e.clientY - r.top, app.beat) ?? null;
  };
  function press(e: PointerEvent) {
    const f = find(e);
    if (e.button || !f || f.t < 0) return;
    app.audio.seek(f.t);
    if (!app.player.playing) void app.audio.play(f.t);
  }
  /** The picture as it is now, with the name of the song under it. */
  export function picture(caption: string): Promise<Blob | null> {
    const s = Math.max(2, 1800 / Math.max(w, h));
    const pad = 36;
    const c = document.createElement('canvas');
    c.width = Math.round((w + 2 * pad) * s);
    c.height = Math.round((h + 2 * pad + 26) * s);
    const x = c.getContext('2d')!;
    x.scale(s, s);
    x.fillStyle = scene!.bg;
    x.fillRect(0, 0, c.width, c.height);
    x.save();
    x.translate(pad, pad);
    painter!.paint?.(x);
    x.restore();
    x.save();
    x.translate(pad, pad);
    if (!painter!.paint || painter!.steady) painter!.live?.(x, app.beat, app.player.playing);
    x.restore();
    x.fillStyle = scene!.dim;
    x.font = scene!.font(14, 600);
    x.fillText(caption, pad, h + 2 * pad + 8);
    return new Promise((r) => c.toBlob(r, 'image/png'));
  }
</script>

<div class="stage" bind:clientWidth={w} bind:clientHeight={h}>
  {#if live}
    <canvas bind:this={box} class={{ on: hit && hit.t >= 0 }} style:width="{w}px" style:height="{h}px" aria-label="{look?.name ?? 'Picture'} of the song. {look?.read ?? ''}" onpointermove={(e) => (hit = e.buttons ? null : find(e))} onpointerleave={() => (hit = null)} onpointerdown={press}></canvas>
    {#if hit}<span class={['tip', { low: hit.y < 70 }]} style:left="{Math.max(Math.min(158, w / 2), Math.min(w - Math.min(158, w / 2), hit.x))}px" style:top="{hit.y}px">{hit.text}</span>{/if}
  {:else}<canvas bind:this={box} style:width="{w}px" style:height="{h}px" aria-hidden="true"></canvas>{/if}
</div>

<style>
  .stage { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; }
  canvas { position: absolute; inset: 0; display: block; }
  .on { cursor: pointer; }
  .tip { position: absolute; z-index: 2; translate: -50% calc(-100% - 12px); padding: 4px 9px; border-radius: 7px; background: var(--ink); color: var(--panel); font-size: 12px; line-height: 1.4; width: max-content; max-width: min(300px, calc(100% - 12px)); text-wrap: balance; pointer-events: none; }
  .tip.low { translate: -50% 16px; }
</style>
