import { Mp3Encoder } from '@breezystack/lamejs';

self.onmessage = (e: MessageEvent<{ ch: Float32Array[]; rate: number; title: string }>) => {
  const { ch, rate, title } = e.data;
  const post = (self as unknown as Worker).postMessage.bind(self);
  const enc = new Mp3Encoder(2, rate, 192);
  const parts: Uint8Array[] = [id3(title)];
  const N = 1152;
  const pcm = ch.map((c) => {
    const o = new Int16Array(c.length);
    for (let i = 0; i < c.length; i++) o[i] = Math.round(Math.max(-1, Math.min(1, c[i])) * 32767);
    return o;
  });
  const total = pcm[0].length;
  for (let i = 0, k = 0; i < total; i += N, k++) {
    const b = enc.encodeBuffer(pcm[0].subarray(i, i + N), pcm[1].subarray(i, i + N));
    if (b.length) parts.push(new Uint8Array(b));
    if (k % 200 === 0) post({ progress: i / total });
  }
  const last = enc.flush();
  if (last.length) parts.push(new Uint8Array(last));
  const data = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    data.set(p, o);
    o += p.length;
  }
  post({ data }, [data.buffer]);
};

/** Minimal ID3v2.3 title and genre, so music players show a name. */
function id3(title: string): Uint8Array {
  const frame = (id: string, s: string) => {
    const t = [1, 0xff, 0xfe];
    for (const c of s) for (let i = 0; i < c.length; i++) t.push(c.charCodeAt(i) & 255, c.charCodeAt(i) >> 8);
    return [...id].map((c) => c.charCodeAt(0)).concat([(t.length >>> 24) & 255, (t.length >>> 16) & 255, (t.length >>> 8) & 255, t.length & 255, 0, 0], t);
  };
  const body = [...frame('TIT2', title), ...frame('TPE1', 'Colossally Abundant Music'), ...frame('TCON', 'Generative')];
  const n = body.length;
  return Uint8Array.from([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127, ...body]);
}
