/**
 * A tiny, safe arithmetic evaluator for calculator widgets. It understands
 * numbers, the calculator's own input ids, + - * / % ^, parentheses and a
 * fixed list of maths functions. Nothing else: no property access, no calls
 * to anything outside the list, no strings, so model-written formulas can
 * never run code.
 */

const FUNCS: Record<string, (...a: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  sqrt: Math.sqrt,
  pow: Math.pow,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
}

type Token =
  | { t: "num"; v: number }
  | { t: "id"; v: string }
  | { t: "op"; v: string }

function tokenize(src: string): Token[] | null {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    const num = /^(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i))
    if (num) {
      out.push({ t: "num", v: Number(num[0]) })
      i += num[0].length
      continue
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))
    if (id) {
      out.push({ t: "id", v: id[0] })
      i += id[0].length
      continue
    }
    if ("+-*/%^(),".includes(c)) {
      out.push({ t: "op", v: c })
      i++
      continue
    }
    return null
  }
  return out
}

/** Parses once; returns an evaluator, or null if the formula isn't valid. */
export function compileFormula(
  src: string,
  ids: readonly string[]
): ((vars: Record<string, number>) => number) | null {
  if (typeof src !== "string" || src.length > 300) return null
  const tokens = tokenize(src)
  if (!tokens?.length) return null
  let p = 0
  const peek = () => tokens[p]
  const eat = (v?: string) => {
    const t = tokens[p]
    if (!t || (v !== undefined && !(t.t === "op" && t.v === v)))
      throw new Error("syntax")
    p++
    return t
  }
  type Node = (vars: Record<string, number>) => number
  const expr = (): Node => {
    let left = term()
    while (peek()?.t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = eat().v
      const right = term()
      const l = left
      left = op === "+" ? (v) => l(v) + right(v) : (v) => l(v) - right(v)
    }
    return left
  }
  const term = (): Node => {
    let left = power()
    while (peek()?.t === "op" && "*/%".includes(String(peek().v))) {
      const op = eat().v
      const right = power()
      const l = left
      left =
        op === "*"
          ? (v) => l(v) * right(v)
          : op === "/"
            ? (v) => l(v) / right(v)
            : (v) => l(v) % right(v)
    }
    return left
  }
  const power = (): Node => {
    const base = unary()
    if (peek()?.t === "op" && peek().v === "^") {
      eat()
      const exponent = power()
      return (v) => base(v) ** exponent(v)
    }
    return base
  }
  const unary = (): Node => {
    if (peek()?.t === "op" && peek().v === "-") {
      eat()
      const inner = unary()
      return (v) => -inner(v)
    }
    if (peek()?.t === "op" && peek().v === "+") {
      eat()
      return unary()
    }
    return primary()
  }
  const primary = (): Node => {
    const t = eat()
    if (t.t === "num") return () => t.v
    if (t.t === "op" && t.v === "(") {
      const inner = expr()
      eat(")")
      return inner
    }
    if (t.t === "id") {
      if (peek()?.t === "op" && peek().v === "(") {
        const fn = FUNCS[t.v]
        if (!fn) throw new Error("unknown function")
        eat("(")
        const args: Node[] = []
        if (!(peek()?.t === "op" && peek().v === ")")) {
          args.push(expr())
          while (peek()?.t === "op" && peek().v === ",") {
            eat()
            args.push(expr())
          }
        }
        eat(")")
        return (v) => fn(...args.map((a) => a(v)))
      }
      if (!ids.includes(t.v)) throw new Error("unknown input")
      const name = t.v
      return (v) => v[name] ?? 0
    }
    throw new Error("syntax")
  }
  try {
    const root = expr()
    if (p !== tokens.length) return null
    return (vars) => {
      const value = root(vars)
      return Number.isFinite(value) ? value : NaN
    }
  } catch {
    return null
  }
}
