import { makeDrum } from './drums';
import { makeSample } from './synth';

self.onmessage = (e: MessageEvent<{ key: string; drum: boolean; program: number; root: number }>) => {
  const { key, drum, program, root } = e.data;
  const s = drum ? makeDrum(root) : makeSample(program, root);
  (self as unknown as Worker).postMessage({ key, s }, s.ch.map((c) => c.buffer));
};
