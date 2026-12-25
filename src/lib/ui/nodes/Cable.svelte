<script lang="ts">
  import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/svelte';
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps = $props();
  const path = $derived(getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, curvature: 0.3 })[0]);
  const color = $derived((data as { color: string }).color);
</script>

<BaseEdge {id} {path} interactionWidth={22} style="stroke: {color}; stroke-width: {selected ? 4.5 : 2.6}; {(data as { quiet?: boolean }).quiet ? 'opacity:.35' : ''}" />
