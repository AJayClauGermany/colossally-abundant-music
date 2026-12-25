import { expect, it } from 'vitest';
import '../src/lib/core/nodes';
import { search } from '../src/lib/ui/nodes/catalog';

const first = (q: string) => search(q)[0]?.def.type;
it('everyday music words find the obvious node', () => {
  const want = { transpose: 'transpose', reverse: 'flip', bass: 'bass', drum: 'drumbeat', echo: 'echo', delay: 'echo', loop: 'loop', repeat: 'loop', piano: 'instrument', tempo: 'tempo', bpm: 'tempo', arpeggio: 'arp', wolfram: 'automaton', markov: 'markov', euclid: 'euclid', swing: 'human', fade: 'loudness', mute: 'arrange', midi: 'drawnotes', random: 'random', pentatonic: 'scalerun', lfo: 'wave', seed: 'seed' };
  expect(Object.fromEntries(Object.keys(want).map((q) => [q, first(q)]))).toEqual(want);
});
it('a loose cable is only offered nodes that can take it', () => {
  for (const h of search('', { node: 'x', port: 'out', type: 'harmony', needs: 'input' })) expect(h.port).toBeTruthy();
  expect(search('', { node: 'x', port: 'out', type: 'settings', needs: 'input' }).map((h) => h.def.type)).toContain('abundant');
});
