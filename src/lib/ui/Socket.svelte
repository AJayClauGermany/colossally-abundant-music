<script lang="ts">
  /** The little shape that stands for a kind of wire. Shape and colour always go together, so neither has to be learnt alone. */
  import type { PortType } from '../core/types';
  let { type, size = 12 }: { type: PortType; size?: number } = $props();
</script>

<svg class="socket" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style:--c="var(--w-{type})">
  {#if type === 'number'}<circle cx="8" cy="8" r="6.2" />
  {:else if type === 'numbers'}<path d="M8 .8L15.2 8 8 15.2.8 8z" />
  {:else if type === 'grid'}<rect x="2" y="2" width="12" height="12" rx="1.5" />
  {:else if type === 'rhythm'}<path d="M2 2.5h3.2v11H2zM6.6 2.5h3.2v11H6.6zM11.2 2.5h3.2v11h-3.2z" />
  {:else if type === 'notes'}<rect x=".6" y="4" width="14.8" height="8" rx="4" />
  {:else if type === 'harmony'}<path d="M8 1.4L15.2 14.2H.8z" stroke-linejoin="round" />
  {:else if type === 'timing'}<circle cx="8" cy="8" r="5.2" class="ring" />
  {:else}<rect x="3" y="3" width="10" height="10" rx="1.5" class="ring" />{/if}
</svg>

<style>
  svg { flex: none; overflow: visible; fill: var(--c); }
  .ring { fill: none; stroke: var(--c) !important; stroke-width: 3.6 !important; }
</style>
