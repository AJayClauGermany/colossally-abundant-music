import type { Reply, Request } from './engine.worker';

type Ask = Request extends infer R ? (R extends Request ? Omit<R, 'id'> : never) : never;
/** Promise wrapper around the engine worker. */
export class EngineClient {
  private w = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  private n = 0;
  private open = new Map<number, (r: Reply) => void>();
  constructor() {
    this.w.onmessage = (e: MessageEvent<Reply>) => {
      this.open.get(e.data.id)?.(e.data);
      this.open.delete(e.data.id);
    };
    this.w.onerror = (e) => {
      for (const f of this.open.values()) f({ id: 0, error: e.message || 'The music engine stopped' });
      this.open.clear();
    };
  }
  close() {
    this.w.terminate();
    this.open.clear();
  }
  ask(r: Ask): Promise<Reply> {
    const id = ++this.n;
    return new Promise((res) => {
      this.open.set(id, res);
      this.w.postMessage({ id, ...r });
    });
  }
}
