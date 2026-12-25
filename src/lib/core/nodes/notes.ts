import { register } from '../graph';
import { node, text } from './kit';

register(
  node({ type: 'note', cat: 'notes', name: 'Note', blurb: 'A sticky note for yourself or whoever you share this with.', words: 'comment text label annotation', params: { text: text('Text', 'Write something here') }, inputs: {}, outputs: {}, run: () => ({}) }),
);
