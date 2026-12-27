# Colossally Abundant Music

Music grown from numbers. Type a seed and hear a whole song, then open it up and rewire how the numbers flow.

**[Open the site](https://ajayclaugermany.github.io/colossally-abundant-music/)**

## What it does

- **Song.** Works like [Abundant Music](https://github.com/pernyblom/abundant-music): one seed, one song. The same seed and settings give the same notes as the original. All of its settings are here, and you can reroll one part, such as the drums, without touching the rest.
- **Nodes.** A canvas with 92 kinds of node. Random numbers, chaos, fractals, cellular automata, words and formulas feed chords, rhythms, melodies and drums. Any knob can be turned by a number, so random numbers can steer other random numbers.
- **Explore.** Eight variations of the current song at a time. Keep one and carry on from there.
- **Songs as nodes.** Paste a shared link onto the canvas, or drop a MIDI file on it, and a whole song becomes one node with its melody, bass, drums and chords as outputs. Echo it, breed it with another, or open it up to see how it is made. A MIDI file exported from here carries the numbers it was grown from, so it comes back as the full graph.
- **How it fits together.** What comes back and when, how the tune sits on its chords, which parts lock and which take turns. Each line plays the moment it talks about, and shows how it moved after an edit.
- **Nine ways to look at a song.** A sunflower of notes, a full timeline with loops, mute and solo, a spiral, arcs between repeats, a map of which bars are alike, the band as a web of who plays with whom, falling notes, a chord wheel and a mountain range. All follow the music, and all but the timeline can be saved as a picture.
- **Learn by poking.** Point at anything to see what it does, wait a moment for something to try. Every list says what each choice means, with a small picture of what it would do to your notes. After every change a small line says which parts of the song moved, and lets you hear before and after.
- **Fast wiring.** Every kind of wire has its own shape and colour. If you know [Blender's Node Wrangler](https://docs.blender.org/manual/en/dev/addons/node_wrangler.html), the keys and right-drag gestures will feel familiar. Press `?` for the list.
- **Export.** MP3, WAV, stems, MIDI, project files, and links that hold the whole song. A link only names imported MIDI files and never contains them.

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
| `src/lib/core/songs.ts` | Whole songs as sources: links, MIDI files, folding and opening up. |
| `src/lib/core/insights.ts` | How the things in a song relate, in numbers and in words. |
| `src/lib/core/abundant` | The original Abundant Music composer and its settings. |
| `src/lib/audio` | Instruments, mixing, playback and export. |
| `src/lib/state` | The open document, undo, saving, and the worker that runs the graph. |
| `src/lib/ui` | The page. |
| `src/lib/ui/views` | The pictures on the Song page. Each one is a small file that draws a song. |

## Credits

The composer in the Abundant Music node is by Per Nyblom, used under the MIT licence (see `src/lib/core/abundant/vendor`). [WolframTones](https://tones.wolfram.com/) and CG Music inspired many of the other nodes. The canvas is [Svelte Flow](https://svelteflow.dev/), and the shortcuts run on [TanStack Hotkeys](https://tanstack.com/hotkeys).
