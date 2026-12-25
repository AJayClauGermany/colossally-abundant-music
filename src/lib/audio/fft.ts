/** In-place radix-2 inverse FFT (unscaled) of complex data. Length must be a power of two. */
const tables = new Map<number, [Float64Array, Float64Array]>();
export function ifft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  let tw = tables.get(n);
  if (!tw) {
    tw = [new Float64Array(n / 2), new Float64Array(n / 2)];
    for (let i = 0; i < n / 2; i++) {
      tw[0][i] = Math.cos((2 * Math.PI * i) / n);
      tw[1][i] = Math.sin((2 * Math.PI * i) / n);
    }
    tables.set(n, tw);
  }
  const [c, s] = tw;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * c[t] - im[b] * s[t];
        const xi = re[b] * s[t] + im[b] * c[t];
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}
