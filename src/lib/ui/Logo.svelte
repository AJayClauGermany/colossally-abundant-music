<script lang="ts">
  let { size = 30 }: { size?: number } = $props();
  // A seed head: every dot sits at the golden angle from the last.
  const dots = Array.from({ length: 42 }, (_, i) => {
    const a = i * 2.39996;
    const r = 1.95 * Math.sqrt(i + 0.5);
    return { x: 16 + r * Math.cos(a), y: 16 + r * Math.sin(a), r: 0.62 + i * 0.021 };
  });
</script>

<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
  <circle cx="16" cy="16" r="16" fill="var(--sun)" />
  {#each dots as d, i (i)}<circle cx={d.x} cy={d.y} r={d.r} fill="var(--on-sun)" />{/each}
</svg>
