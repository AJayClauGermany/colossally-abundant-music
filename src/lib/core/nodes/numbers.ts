import { register } from '../graph';
import { compile } from '../formula';
import { mix, parseSeed, Rng } from '../rng';
import { clamp, lerp, mod } from '../theory';
import { at, bool, choice, float, int, list, node, out, pct, seed, text } from './kit';

const count = int('How many', 16, 1, 512);
const isUnit = (p: Record<string, any>) => p.lo === 0 && p.hi === 1;
const spread = { lo: float('Lowest', 0, -128, 128), hi: float('Highest', 1, -128, 128) };
const scaleTo = (xs: number[], p: Record<string, any>) => xs.map((x) => lerp(p.lo, p.hi, x));

/** Rescales any list so its smallest value is 0 and its largest is 1. */
export function normalise(xs: number[]): number[] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of xs) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return hi > lo ? xs.map((x) => (x - lo) / (hi - lo)) : xs.map(() => 0.5);
}

const PI = '31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211055596446229489549303819644288109756659334461284756482337867831652712019091456485669234603486104543266482133936072602491412737245870066';
const E_DIGITS = '27182818284590452353602874713526624977572470936999595749669676277240766303535475945713821785251664274274663919320030599218174135966290435729003342952605956307381323286279434907632338298807531952510190115738341879307021540891499348841675092447614606680822648001684774118537423454424371075390777449920695517027618';
const PHI = '16180339887498948482045868343656381177203091798057628621354486227052604628189024497072072041893911374847540880753868917521266338622235369317931800607667263544333890865959395829056383226613199282902678806752087668925017116962070322210432162695486262963136144381497587012203408058879544547492461856953648644492410';

const SEQUENCES: Record<string, (n: number) => number[]> = {
  Counting: (n) => Array.from({ length: n }, (_, i) => i),
  Fibonacci: (n) => {
    const r = [0, 1];
    // Kept small: only the remainder matters musically, and it stays exact.
    while (r.length < n) r.push((r[r.length - 1] + r[r.length - 2]) % 5040);
    return r.slice(0, n);
  },
  Primes: (n) => {
    const r: number[] = [];
    for (let k = 2; r.length < n; k++) if (r.every((q) => q * q > k || k % q)) r.push(k);
    return r;
  },
  'Digits of π': (n) => Array.from({ length: n }, (_, i) => +PI[i % PI.length]),
  'Digits of e': (n) => Array.from({ length: n }, (_, i) => +E_DIGITS[i % E_DIGITS.length]),
  'Digits of φ': (n) => Array.from({ length: n }, (_, i) => +PHI[i % PHI.length]),
  Squares: (n) => Array.from({ length: n }, (_, i) => i * i),
  Triangular: (n) => Array.from({ length: n }, (_, i) => (i * (i + 1)) / 2),
  'Thue–Morse': (n) => Array.from({ length: n }, (_, i) => i.toString(2).split('1').length - 1).map((x) => x % 2),
  'Bit count': (n) => Array.from({ length: n }, (_, i) => i.toString(2).split('1').length - 1),
  Ruler: (n) => Array.from({ length: n }, (_, i) => Math.log2((i + 1) & -(i + 1))),
  'Infinity series': (n) => {
    // Per Nørgård's series: each value seeds the next pair.
    const r = [0, 1];
    for (let i = 1; r.length < n + 2; i++) r.push(r[2 * i - 2] - (r[i] - r[i - 1]), r[2 * i - 1] + (r[i] - r[i - 1]));
    return r.slice(0, n);
  },
  Recamán: (n) => {
    const r = [0];
    const seen = new Set(r);
    for (let i = 1; r.length < n; i++) {
      const back = r[i - 1] - i;
      const v = back > 0 && !seen.has(back) ? back : r[i - 1] + i;
      r.push(v);
      seen.add(v);
    }
    return r;
  },
  'Collatz steps': (n) =>
    Array.from({ length: n }, (_, i) => {
      let k = i + 1;
      let s = 0;
      while (k !== 1) {
        k = k % 2 ? 3 * k + 1 : k / 2;
        s++;
      }
      return s;
    }),
  "Pascal's triangle": (n) => {
    const r: number[] = [];
    for (let row = 0; r.length < n; row++) {
      let c = 1;
      for (let k = 0; k <= row && r.length < n; k++) {
        r.push(c % 5040);
        c = (c * (row - k)) / (k + 1);
      }
    }
    return r;
  },
};

const L_RULES: Record<string, { axiom: string; rules: string }> = {
  'Fibonacci word': { axiom: 'A', rules: 'A=AB B=A' },
  'Dragon curve': { axiom: 'A', rules: 'A=A+B+ B=-A-B' },
  Koch: { axiom: 'A', rules: 'A=A+A-A-A+A' },
  Sierpinski: { axiom: 'A', rules: 'A=B-A-B B=A+B+A' },
  Plant: { axiom: 'A', rules: 'A=B+[[A]-A]-B[-BA]+A B=BB' },
};

register(
  node({
    type: 'seed',
    cat: 'numbers',
    name: 'Seed',
    blurb: 'The starting number. Type anything: a number, a name, a sentence.',
    help: 'Words are turned into numbers the same way Abundant Music does it, so a seed from there means the same thing here.',
    words: 'start random dice',
    params: { value: text('Seed', '12345') },
    inputs: {},
    outputs: { out: out('number', 'Seed', true) },
    run: ({ p }) => ({ out: parseSeed(p.value) }),
  }),
  node({
    type: 'number',
    cat: 'numbers',
    name: 'Number',
    blurb: 'One number on a slider. Wire it to several places to move them together.',
    words: 'constant slider value knob',
    params: { value: float('Value', 0.5, 0, 1), lo: float('From', 0, -1000, 1000, { more: true }), hi: float('To', 1, -1000, 1000, { more: true }) },
    inputs: {},
    outputs: { out: out('number', 'Number', isUnit) },
    run: ({ p }) => ({ out: lerp(p.lo, p.hi, p.value) }),
  }),
  node({
    type: 'random',
    cat: 'numbers',
    name: 'Random numbers',
    blurb: 'A list of random numbers from a seed.',
    words: 'dice noise uniform gaussian',
    params: {
      seed: seed(),
      n: count,
      shape: choice('Shape', 'Even', ['Even', 'Bell curve', 'Mostly low', 'Mostly high', 'Edges', 'Coin flips']),
      ...spread,
      whole: bool('Whole numbers', false, { more: true }),
    },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const r = new Rng(p.seed, 101);
      const one = (): number => {
        switch (p.shape) {
          case 'Bell curve':
            return clamp(0.5 + r.gauss() * 0.17, 0, 1);
          case 'Mostly low':
            return r.next() ** 2.5;
          case 'Mostly high':
            return 1 - r.next() ** 2.5;
          case 'Edges':
            return 0.5 - 0.5 * Math.cos(Math.PI * r.next());
          case 'Coin flips':
            return r.chance(0.5) ? 1 : 0;
          default:
            return r.next();
        }
      };
      const xs = scaleTo(Array.from({ length: p.n }, one), p);
      return { out: p.whole ? xs.map(Math.round) : xs };
    },
  }),
  node({
    type: 'reseed',
    cat: 'numbers',
    name: 'Scramble',
    blurb: 'Turns one number into four new, unrelated ones.',
    help: 'Use this to push randomness into other randomness. One seed goes in and four independent seeds come out, so a single dice roll can steer a whole graph.',
    words: 'reseed fork split hash seeds branch',
    params: { x: seed('Number in', 1), salt: int('Flavour', 0, 0, 999, { hint: 'Change this for a different four numbers from the same input.' }) },
    inputs: {},
    outputs: { a: out('number', 'A', true), b: out('number', 'B', true), c: out('number', 'C', true), d: out('number', 'D', true) },
    run: ({ p }) => ({ a: mix(p.x, p.salt, 1), b: mix(p.x, p.salt, 2), c: mix(p.x, p.salt, 3), d: mix(p.x, p.salt, 4) }),
  }),
  node({
    type: 'walk',
    cat: 'numbers',
    name: 'Random walk',
    blurb: 'Wanders up and down in small steps, like a melody that rarely jumps.',
    words: 'brownian drunk steps',
    params: { seed: seed(), n: count, step: float('Step size', 0.15, 0, 1), pull: pct('Pull to middle', 0.1), jump: pct('Chance to jump', 0.05), ...spread },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const r = new Rng(p.seed, 102);
      let x = r.range(0.3, 0.7);
      const xs: number[] = [];
      for (let i = 0; i < p.n; i++) {
        xs.push(x);
        x = r.chance(p.jump) ? r.next() : x + r.range(-1, 1) * p.step + (0.5 - x) * p.pull;
        if (x < 0) x = -x;
        if (x > 1) x = 2 - x;
        x = clamp(x, 0, 1);
      }
      return { out: scaleTo(xs, p) };
    },
  }),
  node({
    type: 'fractal',
    cat: 'numbers',
    name: 'Fractal noise',
    blurb: 'Noise with detail at every scale. Real melodies tend to have this shape.',
    help: 'Colour sets the balance. 0 is pure randomness, 1 is “pink” noise, which studies of real music keep finding, and 2 drifts slowly.',
    words: 'pink voss perlin 1/f brown',
    params: { seed: seed(), n: count, colour: float('Colour', 1, 0, 2), ...spread },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const r = new Rng(p.seed, 103);
      const layers = Math.max(1, Math.ceil(Math.log2(p.n)) + 1);
      const xs = new Array(p.n).fill(0);
      for (let l = 0; l < layers; l++) {
        const hold = 2 ** l;
        const w = hold ** ((p.colour - 1) / 2) * (p.colour === 0 && l ? 0 : 1);
        let v = 0;
        for (let i = 0; i < p.n; i++) {
          if (i % hold === 0) v = r.range(-1, 1);
          xs[i] += v * w;
        }
      }
      return { out: scaleTo(normalise(xs), p) };
    },
  }),
  node({
    type: 'wave',
    cat: 'numbers',
    name: 'Wave',
    blurb: 'A smooth repeating shape: rises and falls you can hear coming.',
    words: 'lfo sine curve triangle saw ramp',
    params: { shape: choice('Shape', 'Sine', ['Sine', 'Triangle', 'Ramp up', 'Ramp down', 'Square', 'Arch', 'Valley']), n: count, cycles: float('Cycles', 1, 0.25, 32), phase: pct('Offset', 0), ...spread },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const f = (x: number) => {
        const q = mod(x, 1);
        switch (p.shape) {
          case 'Triangle':
            return q < 0.5 ? 2 * q : 2 - 2 * q;
          case 'Ramp up':
            return q;
          case 'Ramp down':
            return 1 - q;
          case 'Square':
            return q < 0.5 ? 1 : 0;
          case 'Arch':
            return Math.sin(Math.PI * q);
          case 'Valley':
            return 1 - Math.sin(Math.PI * q);
          default:
            return 0.5 + 0.5 * Math.sin(2 * Math.PI * q);
        }
      };
      return { out: scaleTo(Array.from({ length: p.n }, (_, i) => f(p.phase + (i / p.n) * p.cycles)), p) };
    },
  }),
  node({
    type: 'chaos',
    cat: 'numbers',
    name: 'Chaos',
    blurb: 'Simple equations that never quite repeat. Nudge “Wildness” to move from loops to chaos.',
    words: 'logistic henon lorenz attractor tent deterministic',
    params: { map: choice('Equation', 'Logistic', ['Logistic', 'Tent', 'Hénon', 'Lorenz', 'Circle']), n: count, wild: float('Wildness', 0.95, 0, 1), start: float('Start', 0.3, 0.01, 0.99), skip: int('Skip first', 0, 0, 500, { more: true }), ...spread },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const xs: number[] = [];
      const total = p.n + p.skip;
      let x = p.start;
      let y = 0.1;
      let z = 20;
      let th = p.start;
      for (let i = 0; i < total; i++) {
        switch (p.map) {
          case 'Logistic':
            xs.push(x);
            x = clamp((2.8 + 1.2 * p.wild) * x * (1 - x), 0, 1);
            break;
          case 'Tent': {
            xs.push(x);
            const mu = 1 + 0.9999 * p.wild;
            x = x < 0.5 ? mu * x : mu * (1 - x);
            break;
          }
          case 'Hénon': {
            xs.push(x);
            const a = 0.9 + 0.5 * p.wild;
            const nx = 1 - a * x * x + y;
            y = 0.3 * x;
            x = clamp(nx, -2, 2);
            break;
          }
          case 'Lorenz':
            xs.push(x);
            for (let k = 0; k < 12; k++) {
              const dx = 10 * (y - x);
              const dy = x * (10 + 20 * p.wild - z) - y;
              const dz = x * y - (8 / 3) * z;
              x += dx * 0.01;
              y += dy * 0.01;
              z += dz * 0.01;
            }
            break;
          default:
            xs.push(mod(th, 1));
            th = th + 0.38 + ((2.5 * p.wild) / (2 * Math.PI)) * Math.sin(2 * Math.PI * th);
        }
      }
      return { out: scaleTo(normalise(xs.slice(p.skip)), p) };
    },
  }),
  node({
    type: 'sequence',
    cat: 'numbers',
    name: 'Famous sequence',
    blurb: 'Fibonacci, primes, digits of π and friends.',
    help: '“Wrap at” keeps numbers small enough to be notes: 7 turns them into scale steps, 12 into semitones.',
    words: 'math fibonacci primes pi recaman collatz thue morse infinity',
    params: { which: choice('Sequence', 'Fibonacci', Object.keys(SEQUENCES)), n: count, skip: int('Skip first', 0, 0, 500), wrap: int('Wrap at', 0, 0, 128, { hint: '0 means leave them as they are.' }) },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers') },
    run: ({ p }) => {
      const xs = SEQUENCES[p.which](p.n + p.skip).slice(p.skip);
      return { out: p.wrap > 0 ? xs.map((x) => mod(x, p.wrap)) : xs };
    },
  }),
  node({
    type: 'lsystem',
    cat: 'numbers',
    name: 'Growing pattern',
    blurb: 'Rewrites letters over and over, like a plant growing. Self-similar at every length.',
    help: 'Each letter becomes a number: A is 0, B is 1 and so on. With “Turtle” on, + goes up a step, − goes down, and the letters write down where it is.',
    words: 'l-system lindenmayer grammar rewrite fractal',
    params: { preset: choice('Pattern', 'Dragon curve', [...Object.keys(L_RULES), 'My own']), axiom: text('Start', 'A', { when: (p) => p.preset === 'My own' }), rules: text('Rules', 'A=AB B=A', { when: (p) => p.preset === 'My own' }), gen: int('Generations', 5, 0, 12), n: int('At most', 64, 1, 512), turtle: bool('Turtle', true) },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers') },
    run: ({ p }) => {
      const src = p.preset === 'My own' ? p : L_RULES[p.preset as string];
      const rules = new Map<string, string>();
      for (const m of String(src.rules).matchAll(/(\S)\s*=\s*(\S+)/g)) rules.set(m[1], m[2]);
      let s = String(src.axiom);
      for (let g = 0; g < p.gen && s.length < 20000; g++) s = [...s].map((c) => rules.get(c) ?? c).join('');
      const xs: number[] = [];
      let level = 0;
      const stack: number[] = [];
      for (const c of s) {
        if (c === '+') level++;
        else if (c === '-') level--;
        else if (c === '[') stack.push(level);
        else if (c === ']') level = stack.pop() ?? 0;
        else xs.push(p.turtle ? level : c.toUpperCase().charCodeAt(0) - 65);
        if (xs.length >= p.n) break;
      }
      return { out: xs.length ? xs : [0] };
    },
  }),
  node({
    type: 'words',
    cat: 'numbers',
    name: 'Words to numbers',
    blurb: 'Turns text into numbers, letter by letter. Try your name.',
    words: 'text letters name ascii message',
    params: { text: text('Text', 'colossally abundant'), as: choice('Read as', 'Letters (a=0)', ['Letters (a=0)', 'Vowels high', 'Word lengths']), wrap: int('Wrap at', 0, 0, 26) },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers') },
    run: ({ p }) => {
      const s = String(p.text).normalize('NFD').toLowerCase();
      let xs: number[];
      if (p.as === 'Word lengths') xs = (s.match(/\p{L}+/gu) ?? []).map((w) => w.length);
      else {
        const letters = s.match(/[a-z0-9]/g) ?? [];
        xs = letters.map((c) => (/\d/.test(c) ? +c : c.charCodeAt(0) - 97));
        if (p.as === 'Vowels high') xs = letters.map((c, i) => ('aeiou'.includes(c) ? 7 : 0) + (xs[i] % 7));
      }
      if (!xs.length) throw new Error('Type a few letters first');
      return { out: p.wrap > 0 ? xs.map((x) => x % p.wrap) : xs };
    },
  }),
  node({
    type: 'draw',
    cat: 'numbers',
    name: 'Draw numbers',
    blurb: 'Drag the bars to draw your own shape.',
    words: 'list bars steps hand manual custom sequence',
    params: { bars: { kind: 'bars', label: 'Bars', def: [0.2, 0.5, 0.7, 0.4, 0.9, 0.6, 0.3, 0.5], min: 0, max: 1 }, ...spread, whole: bool('Whole numbers', false, { more: true }) },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    run: ({ p }) => {
      const xs = scaleTo(p.bars, p);
      return { out: p.whole ? xs.map(Math.round) : xs };
    },
  }),
  node({
    type: 'typed',
    cat: 'numbers',
    name: 'Type numbers',
    blurb: 'A list you type in yourself, such as 0 2 4 7.',
    words: 'list values manual enter',
    params: { list: list('Numbers', [0, 2, 4, 7, 4, 2]) },
    inputs: {},
    outputs: { out: out('numbers', 'Numbers') },
    run: ({ p }) => ({ out: p.list.length ? p.list : [0] }),
  }),
  node({
    type: 'formula',
    cat: 'numbers',
    name: 'Formula',
    blurb: 'Write a small formula. It runs once per number.',
    help: 'You can use i (position, from 0), n (how many), x and y (the lists you plug in), t (i divided by n) and r (a random number). Functions: sin cos tan abs floor ceil round sqrt min max mod pow log exp sign hash. Example: (i*i + 3) % 7',
    words: 'expression math code equation function',
    params: { f: text('Formula', '(i * i) % 7'), n: int('How many', 16, 1, 512, { hint: 'Ignored when something is plugged into x.' }), seed: seed('Seed for r', 1, { more: true }) },
    inputs: { x: { type: 'numbers', label: 'x', optional: true }, y: { type: 'numbers', label: 'y', optional: true } },
    outputs: { out: out('numbers', 'Numbers') },
    run: ({ p, in: { x, y } }) => {
      const f = compile(p.f, ['i', 'n', 't', 'x', 'y', 'r']);
      const rng = new Rng(p.seed, 104);
      const n = x?.length ?? p.n;
      return {
        out: Array.from({ length: n }, (_, i) => {
          const v = f([i, n, i / n, x ? x[i] : 0, y?.length ? at(y as number[], i) : 0, rng.next()]);
          return Number.isFinite(v) ? v : 0;
        }),
      };
    },
  }),
  node({
    type: 'combine',
    cat: 'numbers',
    name: 'Combine',
    blurb: 'Add, multiply or mix two lists together.',
    words: 'math add multiply subtract mix blend interleave concat operator plus',
    params: { op: choice('How', 'Add', ['Add', 'Subtract', 'Multiply', 'Mix', 'Smaller', 'Larger', 'Take turns', 'One after the other', 'Pick at random']), b: float('B (if nothing plugged in)', 1, -128, 128, { noPort: true, more: true }), amount: pct('Mix', 0.5, { when: (p) => p.op === 'Mix' || p.op === 'Pick at random' }) },
    inputs: { a: { type: 'numbers', label: 'A' }, bs: { type: 'numbers', label: 'B', optional: true } },
    outputs: { out: out('numbers', 'Numbers') },
    pass: ['a', 'out'],
    run: ({ p, in: { a, bs } }) => {
      const b: number[] = bs?.length ? bs : [p.b];
      if (p.op === 'One after the other') return { out: [...a, ...b] };
      if (p.op === 'Take turns') return { out: a.flatMap((x: number, i: number) => [x, at(b, i)]) };
      const r = new Rng(1, 105);
      const n = Math.max(a.length, bs?.length ?? 0);
      return {
        out: Array.from({ length: n }, (_, i) => {
          const x = at(a as number[], i);
          const y = at(b, i);
          switch (p.op) {
            case 'Subtract':
              return x - y;
            case 'Multiply':
              return x * y;
            case 'Mix':
              return lerp(x, y, p.amount);
            case 'Smaller':
              return Math.min(x, y);
            case 'Larger':
              return Math.max(x, y);
            case 'Pick at random':
              return r.chance(p.amount) ? y : x;
            default:
              return x + y;
          }
        }),
      };
    },
  }),
  node({
    type: 'fitrange',
    cat: 'numbers',
    name: 'Fit to range',
    blurb: 'Stretches or folds numbers so they land where you want them.',
    words: 'map scale clamp wrap fold quantize round normalize',
    params: { how: choice('How', 'Stretch', ['Stretch', 'Cut off', 'Wrap around', 'Bounce back']), lo: float('Lowest', 0, -128, 128), hi: float('Highest', 1, -128, 128), bend: float('Bend', 0, -1, 1, { hint: 'Pushes values towards the low or high end.' }), step: float('Round to', 0, 0, 12, { hint: '0 means no rounding.' }) },
    inputs: { x: { type: 'numbers', label: 'Numbers' } },
    outputs: { out: out('numbers', 'Numbers', isUnit) },
    pass: ['x', 'out'],
    run: ({ p, in: { x } }) => {
      const span = p.hi - p.lo;
      const base: number[] = p.how === 'Stretch' ? normalise(x) : x.map((v: number) => (span ? (v - p.lo) / span : 0));
      return {
        out: base.map((u) => {
          let q = u;
          if (p.how === 'Cut off') q = clamp(q, 0, 1);
          // Whole numbers wrap with both ends included, so 0–6 really gives seven steps.
          if (p.how === 'Wrap around') q = Number.isInteger(span) && Number.isInteger(u * span) ? mod(u * span, span + 1) / (span || 1) : mod(q, 1);
          if (p.how === 'Bounce back') {
            q = mod(q, 2);
            if (q > 1) q = 2 - q;
          }
          if (p.bend) q = q ** (2 ** (-2 * p.bend));
          const v = p.lo + q * span;
          return p.step > 0 ? Math.round(v / p.step) * p.step : v;
        }),
      };
    },
  }),
  node({
    type: 'reorder',
    cat: 'numbers',
    name: 'Rearrange',
    blurb: 'Reverse, rotate, sort, shuffle or repeat a list.',
    words: 'rotate reverse sort shuffle palindrome repeat every nth difference accumulate smooth',
    params: {
      how: choice('How', 'Reverse', ['Reverse', 'Rotate', 'Sort', 'Shuffle', 'There and back', 'Repeat each', 'Repeat all', 'Keep every nth', 'Differences', 'Running total', 'Smooth', 'Upside down']),
      amount: int('Amount', 2, 0, 64, { hint: 'Used by rotate, repeat, every nth and smooth.' }),
      seed: seed('Seed', 1, { when: (p) => p.how === 'Shuffle' }),
    },
    inputs: { x: { type: 'numbers', label: 'Numbers' } },
    outputs: { out: out('numbers', 'Numbers') },
    pass: ['x', 'out'],
    run: ({ p, in: { x } }) => {
      const xs = x as number[];
      const k = Math.max(1, p.amount);
      switch (p.how) {
        case 'Reverse':
          return { out: xs.slice().reverse() };
        case 'Rotate':
          return { out: xs.map((_, i) => at(xs, i + p.amount)) };
        case 'Sort':
          return { out: xs.slice().sort((a, b) => a - b) };
        case 'Shuffle':
          return { out: new Rng(p.seed, 106).shuffle(xs) };
        case 'There and back':
          return { out: [...xs, ...xs.slice(1, -1).reverse()] };
        case 'Repeat each':
          return { out: xs.flatMap((v) => new Array(k).fill(v)).slice(0, 4096) };
        case 'Repeat all':
          return { out: Array.from({ length: Math.min(4096, xs.length * k) }, (_, i) => at(xs, i)) };
        case 'Keep every nth':
          return { out: xs.filter((_, i) => i % k === 0) };
        case 'Differences':
          return { out: xs.length > 1 ? xs.slice(1).map((v, i) => v - xs[i]) : [0] };
        case 'Running total': {
          let s = 0;
          return { out: xs.map((v) => (s += v)) };
        }
        case 'Smooth':
          return {
            out: xs.map((_, i) => {
              let s = 0;
              let w = 0;
              for (let j = Math.max(0, i - k); j <= Math.min(xs.length - 1, i + k); j++) {
                s += xs[j];
                w++;
              }
              return s / w;
            }),
          };
        default: {
          const lo = Math.min(...xs);
          const hi = Math.max(...xs);
          return { out: xs.map((v) => lo + hi - v) };
        }
      }
    },
  }),
  node({
    type: 'lookup',
    cat: 'numbers',
    name: 'Look up',
    blurb: 'Uses one list to pick from another.',
    help: 'Numbers from 0 to 1 pick across the whole list. Whole numbers pick by position and wrap around.',
    words: 'index pick choose select table',
    params: { pick: float('Pick (if nothing plugged in)', 0, 0, 1) },
    inputs: { table: { type: 'numbers', label: 'Pick from' }, which: { type: 'numbers', label: 'Which ones', optional: true } },
    outputs: { out: out('numbers', 'Numbers') },
    pass: ['table', 'out'],
    run: ({ p, in: { table, which } }) => {
      const w: number[] = which ?? [p.pick];
      const whole = w.every(Number.isInteger) && w.some((v) => v > 1 || v < 0);
      return { out: w.map((v) => (whole ? at(table as number[], v) : table[Math.min(table.length - 1, Math.floor(clamp(v, 0, 1) * table.length))])) };
    },
  }),
  node({
    type: 'markov',
    cat: 'numbers',
    name: 'Learn and imitate',
    blurb: 'Studies which numbers follow which, then makes up more in the same style.',
    words: 'markov chain imitate learn style',
    params: { seed: seed(), n: int('How many', 32, 1, 512), order: int('Memory', 2, 1, 4, { hint: 'How many steps back it looks. Higher copies more closely.' }) },
    inputs: { x: { type: 'numbers', label: 'Learn from' } },
    outputs: { out: out('numbers', 'Numbers') },
    pass: ['x', 'out'],
    run: ({ p, in: { x } }) => {
      const xs = x as number[];
      const r = new Rng(p.seed, 107);
      const table = new Map<string, number[]>();
      const key = (a: number[]) => a.map((v) => Math.round(v * 1000)).join(',');
      for (let k = 1; k <= p.order; k++)
        for (let i = 0; i < xs.length; i++) {
          const ctx = key(Array.from({ length: k }, (_, j) => at(xs, i + j)));
          const l = table.get(ctx);
          const next = at(xs, i + k);
          if (l) l.push(next);
          else table.set(ctx, [next]);
        }
      const start = r.int(0, xs.length - 1);
      const res = Array.from({ length: p.order }, (_, j) => at(xs, start + j));
      while (res.length < p.n) {
        let next: number[] | undefined;
        for (let k = p.order; k >= 1 && !next; k--) next = table.get(key(res.slice(-k)));
        res.push(next ? r.pick(next) : r.pick(xs));
      }
      return { out: res.slice(0, p.n) };
    },
  }),
  node({
    type: 'measure',
    cat: 'numbers',
    name: 'Measure',
    blurb: 'Boils a list down to single numbers: how many, average, lowest, highest.',
    words: 'count length average mean min max sum stats',
    params: {},
    inputs: { x: { type: 'numbers', label: 'Numbers' } },
    outputs: { mean: out('number', 'Average'), n: out('number', 'How many'), lo: out('number', 'Lowest'), hi: out('number', 'Highest') },
    run: ({ in: { x } }) => ({ mean: x.reduce((a: number, b: number) => a + b, 0) / (x.length || 1), n: x.length, lo: Math.min(...x), hi: Math.max(...x) }),
  }),
);
