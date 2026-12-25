<script lang="ts">
  import type { PortType } from '../../core/types';
  import { app } from '../../state/app.svelte';
  import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/svelte';
  let { id, source, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps = $props();
  const path = $derived(getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, curvature: 0.3 })[0]);
  const type = $derived((data as { type: PortType }).type);
  /** On the way from the chosen nodes to the end of the song */
  const onPath = $derived(app.selection.length > 0 && (app.fed.has(source) || app.selection.includes(source)));
  const dim = $derived((data as { quiet?: boolean }).quiet ? 0.35 : app.litWire && app.litWire !== type ? 0.12 : 1);
  const color = $derived(`var(--w-${type})`);
</script>

<BaseEdge {id} {path} interactionWidth={22} style="stroke: {color}; stroke-width: {app.hotWire === id ? 8 : selected || app.litWire === type ? 4.5 : onPath ? 3.6 : 2.4}; opacity: {dim}" />
