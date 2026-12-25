/** A tiny, safe formula language: numbers, variables, + - * / % ^, comparisons, ?: and a few functions. */
import { hashUnit } from './rng';
import { mod } from './theory';

type Fn = (v: number[]) => number;
const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  sqrt: (x) => Math.sqrt(Math.max(0, x)), min: Math.min, max: Math.max, mod, pow: Math.pow, log: (x) => Math.log(Math.max(1e-9, x)), exp: Math.exp, sign: Math.sign, hash: hashUnit,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2 };
const BINARY: Record<string, [number, (a: number, b: number) => number]> = {
  '||': [1, (a, b) => a || b], '&&': [2, (a, b) => a && b],
  '==': [3, (a, b) => +(a === b)], '!=': [3, (a, b) => +(a !== b)],
  '<': [4, (a, b) => +(a < b)], '>': [4, (a, b) => +(a > b)], '<=': [4, (a, b) => +(a <= b)], '>=': [4, (a, b) => +(a >= b)],
  '+': [5, (a, b) => a + b], '-': [5, (a, b) => a - b], '*': [6, (a, b) => a * b], '/': [6, (a, b) => a / b], '%': [6, mod],
};

export function compile(src: string, vars: string[]): Fn {
  const tokens = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-zA-Z_]\w*|\|\||&&|[=!<>]=|[-+*/%^()<>?:,]|\S/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const fail = (what: string): never => {
    throw new Error(`Formula: ${what}`);
  };
  const expect = (t: string) => {
    if (tokens[i++] !== t) fail(`expected “${t}”${tokens[i - 1] ? ` before “${tokens[i - 1]}”` : ' at the end'}`);
  };
  const ternary = (): Fn => {
    const c = binary(0);
    if (peek() !== '?') return c;
    i++;
    const a = ternary();
    expect(':');
    const b = ternary();
    return (v) => (c(v) ? a(v) : b(v));
  };
  const binary = (min: number): Fn => {
    let left = unary();
    for (;;) {
      const op = BINARY[peek()];
      if (!op || op[0] <= min) return left;
      i++;
      const l = left;
      const r = binary(op[0]);
      const f = op[1];
      left = (v) => f(l(v), r(v));
    }
  };
  const unary = (): Fn => {
    if (peek() === '-') {
      i++;
      const a = unary();
      return (v) => -a(v);
    }
    if (peek() === '+') {
      i++;
      return unary();
    }
    const base = atom();
    if (peek() === '^') {
      i++;
      const ex = unary();
      return (v) => base(v) ** ex(v);
    }
    return base;
  };
  const atom = (): Fn => {
    const t = tokens[i++];
    if (t === undefined) return fail('something is missing at the end');
    if (/^[\d.]/.test(t)) {
      const n = Number(t);
      return Number.isNaN(n) ? fail(`“${t}” is not a number`) : () => n;
    }
    if (t === '(') {
      const e = ternary();
      expect(')');
      return e;
    }
    if (/^[a-zA-Z_]/.test(t)) {
      if (peek() === '(') {
        const f = Object.hasOwn(FUNCS, t) ? FUNCS[t] : fail(`there is no function called “${t}”`);
        i++;
        const args: Fn[] = [];
        if (peek() !== ')') {
          args.push(ternary());
          while (peek() === ',') {
            i++;
            args.push(ternary());
          }
        }
        expect(')');
        return (v) => f(...args.map((a) => a(v)));
      }
      const k = vars.indexOf(t);
      if (k >= 0) return (v) => v[k];
      if (Object.hasOwn(CONSTS, t)) return () => CONSTS[t];
      return fail(`“${t}” is not something I know`);
    }
    return fail(`did not expect “${t}”`);
  };
  if (!tokens.length) fail('write something first');
  const f = ternary();
  if (i < tokens.length) fail(`did not expect “${tokens[i]}”`);
  return f;
}
