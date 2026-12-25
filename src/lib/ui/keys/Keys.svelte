<script lang="ts">
  /** Listens for every shortcut in the list. Draws nothing. */
  import { createHotkeys } from '@tanstack/svelte-hotkeys';
  import { app } from '../../state/app.svelte';
  import { COMMANDS, type Command } from './commands';
  const on = (c: Command) => () => !app.dialog && !app.popup && (c.anywhere || app.view === (c.song ? 'song' : 'nodes')) && (!c.can || c.can());
  createHotkeys(
    COMMANDS.flatMap((c) =>
      (c.keys ?? []).map((hotkey) => ({
        hotkey,
        callback: () => c.run(),
        options: {
          // Saving should never open the browser's own window, whatever is on screen.
          enabled: c.id === 'save' ? () => true : on(c),
          requireReset: !c.repeat,
          // Text fields keep their own undo, select all and so on.
          ignoreInputs: c.id !== 'save',
          // The canvas would also move the chosen nodes with the arrow keys.
          capture: c.id === 'next' || c.id === 'prev',
        },
      })),
    ),
  );
</script>
