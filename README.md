# Colossally Abundant Music

Music grown from numbers. Type a seed and hear a whole song, then open it up and rewire how the numbers flow.

**[Open the site](https://ajayclaugermany.github.io/colossally-abundant-music/)**

## What it does

- **Song.** Works like [Abundant Music](https://github.com/pernyblom/abundant-music): one seed, one song. The same seed and settings give the same notes as the original. All of its settings are here, and you can reroll one part, such as the drums, without touching the rest.
- **Nodes.** A canvas with 91 kinds of node. Random numbers, chaos, fractals, cellular automata, words and formulas feed chords, rhythms, melodies and drums. Any knob can be turned by a number, so random numbers can steer other random numbers.
- **Explore.** Eight variations of the current song at a time. Keep one and carry on from there.
- **Seven ways to look at a song.** A sunflower of notes, a full timeline with loops, mute and solo, a spiral, arcs between repeats, falling notes, a chord wheel and a mountain range. All follow the music, and all but the timeline can be saved as a picture.
- **Learn by poking.** Point at anything to see what it does, wait a moment for something to try. Every list says what each choice means, with a small picture of what it would do to your notes. After every change a small line says which parts of the song moved, and lets you hear before and after.
- **Fast wiring.** Every kind of wire has its own shape and colour. If you know [Blender's Node Wrangler](https://docs.blender.org/manual/en/dev/addons/node_wrangler.html), the keys and right-drag gestures will feel familiar. Press `?` for the list.
- **Export.** MP3, WAV, stems, MIDI, project files, and links that hold the whole song.

Everything runs in the browser. There are no models and no recordings to download: every instrument is calculated on the spot.

## Running it

```bash
npm install
npm run dev
```

`npm test` runs the tests, `npm run check` checks types, and `npm run build` writes the site to `dist/`. Pushing to `main` publishes it with GitHub Pages.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/lib/core` | Notes, chords, the graph and its evaluator. No page code. |
| `src/lib/core/help.ts` | The explanations for every node and knob. A test fails if one is missing. |
| `src/lib/core/choices.ts` | What every option in every list means. A test fails if one is missing. |
| `src/lib/core/nodes` | One file per family of nodes. Add a node here and it shows up on the canvas. |
| `src/lib/core/abundant` | The original Abundant Music composer and its settings. |
| `src/lib/audio` | Instruments, mixing, playback and export. |
| `src/lib/state` | The open document, undo, saving, and the worker that runs the graph. |
| `src/lib/ui` | The page. |
| `src/lib/ui/views` | The pictures on the Song page. Each one is a small file that draws a song. |

## Credits

The composer in the Abundant Music node is by Per Nyblom, used under the MIT licence (see `src/lib/core/abundant/vendor`). [WolframTones](https://tones.wolfram.com/) and CG Music inspired many of the other nodes. The canvas is [Svelte Flow](https://svelteflow.dev/), and the shortcuts run on [TanStack Hotkeys](https://tanstack.com/hotkeys).
