<script lang="ts">
  const PATHS: Record<string, string> = {
    minus: 'M5 12h14', wide: 'M9 5H4v14h5M15 5h5v14h-5M12 4v16',
    play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14', stop: 'M6 6h12v12H6z',
    dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    repeat: 'M4 12V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H5M8 21l-3-3 3-3', volume: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
    mixer: 'M6 4v8M6 16v4M12 4v3M12 11v9M18 4v10M18 18v2M4 14h4M10 9h4M16 16h4', download: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14',
    link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5',
    undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5',
    help: 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
    ear: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14.5h2.5v5H5a1 1 0 0 1-1-1zM20 14.5h-2.5v5H19a1 1 0 0 0 1-1z', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', bypass: 'M4 12h4a4 4 0 0 1 8 0h4M4 18h16', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', more: 'M6 12h.01M12 12h.01M18 12h.01',
    tidy: 'M4 5h5v5H4zM15 5h5v5h-5zM15 14h5v5h-5zM9 7.5h6M12 7.5v9h3', save: 'M12 20l-7.5-7.3a4.6 4.6 0 0 1 6.5-6.5l1 1 1-1a4.6 4.6 0 0 1 6.5 6.5z', folder: 'M3.5 6.5h6l2 2.5h9v10h-17z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    nodes: 'M4 5h6v5H4zM14 14h6v5h-6zM10 7.5h3a2 2 0 0 1 2 2V14', chevron: 'M9 6l6 6-6 6', split: 'M4 12h5M9 12c4 0 3-6 8-6h3M9 12h11M9 12c4 0 3 6 8 6h3', check: 'M5 12.5l4.5 4.5L19 7.5', reset: 'M4.5 12a7.5 7.5 0 1 0 2.5-5.6M4.5 4v4h4',
  };
  let { name, size = 18 }: { name: string; size?: number } = $props();
  const solid = $derived(name === 'play' || name === 'stop');
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={name === 'pause' ? 4 : name === 'dice' || name === 'more' ? 2 : 1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[name] ?? ''} /></svg>
