/**
 * Random numbers. Everything in the app is deterministic: the same seed gives the same result in every browser.
 */

/** MT19937, matching the generator Abundant Music uses (so derived seeds line up). */
export class MersenneTwister {
  private mt = new Uint32Array(624);
  private i = 625;
  constructor(seed: number) {
    const mt = this.mt;
    mt[0] = seed >>> 0;
    for (let k = 1; k < 624; k++) {
      const s = mt[k - 1] ^ (mt[k - 1] >>> 30);
      mt[k] = (Math.imul(1812433253, s) + k) >>> 0;
    }
    this.i = 624;
  }
  int32(): number {
    const mt = this.mt;
    if (this.i >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      this.i = 0;
    }
    let y = mt[this.i++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
  int31(): number {
    return this.int32() >>> 1;
  }
}

/** Java-style string hash. Abundant Music uses this for non-numeric seeds. */
export function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

/** Turns what someone typed in the seed box into a number, by Abundant Music's rules. */
export function parseSeed(text: string | number): number {
  if (typeof text === 'number') return Number.isFinite(text) ? (Number.isInteger(text) ? text : mixFloat(text)) : 0;
  const s = text ?? '';
  if (s === '') return 213124;
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? hashCode(s) : n;
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
function mixFloat(x: number): number {
  f64[0] = x;
  return mix(u32[0], u32[1]);
}

/** Mixes integers into one well-scrambled unsigned 32-bit integer. */
export function mix(...xs: number[]): number {
  let h = 0x9e3779b9;
  for (const x of xs) {
    h ^= x | 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

/** Any number to a repeatable fraction in [0, 1). */
export function hashUnit(x: number): number {
  return (Number.isInteger(x) && Math.abs(x) < 2 ** 31 ? mix(x, 77) : mixFloat(x)) / 4294967296;
}

/** A small fast generator with musical helpers, used by the nodes. */
export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  constructor(seed: number, salt = 0) {
    const s = Number.isInteger(seed) ? mix(seed, Math.floor(seed / 4294967296), salt) : mix(mixFloat(seed), salt);
    this.a = s;
    this.b = mix(s, 1);
    this.c = mix(s, 2);
    this.d = mix(s, 3);
    for (let i = 0; i < 8; i++) this.next();
  }
  /** sfc32 */
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
  /** Integer in [lo, hi], both included. */
  int(lo: number, hi: number): number {
    return Math.floor(lo + (hi - lo + 1) * this.next());
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
  weighted<T>(items: readonly (readonly [T, number])[]): T {
    let total = 0;
    for (const [, w] of items) total += Math.max(0, w);
    let r = this.next() * total;
    for (const [v, w] of items) {
      r -= Math.max(0, w);
      if (r < 0) return v;
    }
    return items[items.length - 1][0];
  }
  gauss(): number {
    const u = 1 - this.next();
    const v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  shuffle<T>(xs: readonly T[]): T[] {
    const r = xs.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }
}
