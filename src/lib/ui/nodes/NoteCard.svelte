<script lang="ts">
  import { NodeResizer, type NodeProps } from '@xyflow/svelte';
  import { app } from '../../state/app.svelte';
  let { id, selected }: NodeProps = $props();
  const node = $derived(app.nodes.get(id));
</script>

{#if node}
  <NodeResizer minWidth={150} minHeight={70} isVisible={!!selected} color="var(--leaf)" onResizeEnd={(_, p) => app.patch(id, { x: p.x, y: p.y, w: p.width, h: p.height })} />
  <div class={['note', { selected }]}>
    <textarea class="nodrag" value={app.param(id, 'text')} aria-label="Note" oninput={(e) => app.set(id, 'text', e.currentTarget.value)} onkeydown={(e) => e.stopPropagation()}></textarea>
  </div>
{/if}

<style>
  .note { width: 100%; height: 100%; padding: 14px 6px 6px; border-radius: 4px 12px 12px 12px; background: color-mix(in oklab, var(--sun), var(--raise) 62%); }
  .selected { outline: 2px solid var(--leaf); }
  textarea { width: 100%; height: 100%; border: 0; background: none; resize: none; padding: 0 8px; font: 500 14px/1.45 var(--body); outline: none; }
</style>
