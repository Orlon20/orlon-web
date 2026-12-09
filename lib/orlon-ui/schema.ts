/**
 * Intelligent UI: validated, versioned specs the model writes in fenced
 * ```orlon-ui blocks (the original Orlon format). Every field is checked and
 * clamped here; a spec that doesn't fit returns null and the reply shows a
 * quiet text fallback instead. Nothing here is ever rendered as HTML or run.
 */
import { compileFormula } from "./formula"

const MAX_TEXT = 300
const str = (v: unknown, max = MAX_TEXT) =>
  typeof v === "string" ? v.trim().slice(0, max) : ""
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e15 ? v : null
const arr = (v: unknown, max: number) =>
  Array.isArray(v) ? v.slice(0, max) : []
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
const safeUrl = (v: unknown) => {
  if (typeof v !== "string") return null
  try {
    const u = new URL(v)
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null
  } catch {
    return null
  }
}

export type ChartSpec = {
  type: "chart"
  title: string
  kind: "line" | "bar" | "area" | "scatter" | "pie" | "donut"
  provenance: "user" | "estimate" | "example" | "sourced"
  labels: string[]
  series: { name: string; values: number[] }[]
  unit: string
  xLabel: string
  yLabel: string
}
export type CalculatorSpec = {
  type: "calculator"
  title: string
  note: string
  inputs: {
    id: string
    label: string
    value: number
    min?: number
    max?: number
    step?: number
    prefix: string
    suffix: string
    options?: { label: string; value: number }[]
  }[]
  outputs: {
    label: string
    formula: (v: Record<string, number>) => number
    prefix: string
    suffix: string
    decimals: number
  }[]
}
export type StepsSpec = {
  type: "steps"
  title: string
  items: { title: string; detail: string }[]
}
export type FlowStage = { title: string; detail: string }
export type FlowSpec = {
  type: "flow"
  title: string
  steps: (FlowStage | FlowStage[])[]
}
export type StatsSpec = {
  type: "stats"
  title: string
  items: { label: string; value: string; detail: string }[]
}
export type CompareSpec = {
  type: "compare"
  title: string
  options: { name: string; summary: string; pros: string[]; cons: string[] }[]
  rows: {
    label: string
    unit: string
    better: "high" | "low" | ""
    values: (string | number)[]
  }[]
  pick: string
}
export type TimelineSpec = {
  type: "timeline"
  title: string
  events: { when: string; title: string; detail: string }[]
}
export type QuizSpec = {
  type: "quiz"
  title: string
  question: string
  options: string[]
  answer: number
  explain: string
}
export type ChoicesSpec = {
  type: "choices"
  title: string
  question: string
  options: string[]
  /** Several answers allowed: the person picks, then presses Continue. */
  multi: boolean
}
export type FollowupsSpec = {
  type: "followups"
  options: string[]
}
export type PaletteSpec = {
  type: "palette"
  title: string
  colors: { name: string; hex: string; role: string }[]
}
export type DraftSpec = {
  type: "draft"
  title: string
  kind: string
  subject: string
  body: string
}
export type PicksSpec = {
  type: "picks"
  title: string
  items: {
    name: string
    subtitle: string
    description: string
    price: string
    url: string | null
  }[]
}

export type GallerySpec = {
  type: "gallery"
  title: string
  items: {
    url: string
    caption: string
    alt: string
    source: string | null
  }[]
}
export type CalloutSpec = {
  type: "callout"
  title: string
  tone: "info" | "tip" | "warning" | "success"
  body: string
  detail: string
}
export type AccordionSpec = {
  type: "accordion"
  title: string
  items: { title: string; detail: string }[]
}
export type QuoteSpec = {
  type: "quote"
  title: string
  kind: "stock" | "crypto"
  symbol: string
  name: string
  exchange: string
  currency: string
  price: number
  change: number | null
  changePct: number | null
  changeLabel: string
  asOf: string
  logo: string | null
  stats: [string, string][]
  spark: number[]
  sparkLabel: string
}

/* Pieces Orlon's web worker writes (see intelligent-ui.js there). */
export const ITEM_KINDS = ["product", "vehicle", "hotel", "restaurant", "place", "destination"] as const
export type ItemsSpec = {
  type: "items"
  title: string
  kind: (typeof ITEM_KINDS)[number]
  near: string
  items: {
    name: string
    label: string
    subtitle: string
    facts: string[]
    price: string
    url: string | null
  }[]
}
export type RecipeSpec = {
  type: "recipe"
  title: string
  servings: number
  ingredients: { amount: number | null; unit: string; item: string }[]
  steps: string[]
}
export type TimerSpec = {
  type: "timer"
  title: string
  mode: "countdown" | "stopwatch" | "date"
  seconds: number
  target: string
}
export type SavingsSpec = {
  type: "savings"
  title: string
  currency: string
  period: string
  rows: {
    current: string
    currentPrice: number
    alternative: string
    alternativePrice: number
    unverified: boolean
  }[]
  note: string
}
export type RankSpec = {
  type: "rank"
  title: string
  question: string
  scoreLabel: string
  goals: { name: string; rows: { name: string; score: number; note: string }[] }[]
  note: string
}
export type MapSpec = {
  type: "map"
  title: string
  near: string
  points: { label: string; note: string }[]
}
export type DashboardSpec = {
  type: "dashboard"
  title: string
  metrics: {
    name: string
    unit: string
    prefix: string
    periods: { name: string; labels: string[]; values: number[] }[]
  }[]
}

export type UiSpec =
  | ChartSpec
  | CalculatorSpec
  | StepsSpec
  | FlowSpec
  | StatsSpec
  | CompareSpec
  | TimelineSpec
  | QuizSpec
  | ChoicesSpec
  | PaletteSpec
  | DraftSpec
  | PicksSpec
  | FollowupsSpec
  | GallerySpec
  | CalloutSpec
  | AccordionSpec
  | QuoteSpec
  | FollowupsSpec
  | ItemsSpec
  | RecipeSpec
  | TimerSpec
  | SavingsSpec
  | RankSpec
  | MapSpec
  | DashboardSpec
  | GallerySpec
  | CalloutSpec
  | AccordionSpec

const CHART_KINDS = ["line", "bar", "area", "scatter", "pie", "donut"] as const
const PROVENANCE = ["user", "estimate", "example", "sourced"] as const

function chart(d: Record<string, unknown>, title: string): ChartSpec | null {
  const kind = CHART_KINDS.find((k) => k === d.kind) ?? "line"
  const labels = arr(d.labels, 48).map((l) => str(l, 40))
  const series = arr(d.series, 4)
    .map(obj)
    .filter(Boolean)
    .map((s) => ({
      name: str(s!.name, 40),
      values: arr(s!.values, 48).map(num),
    }))
  if (labels.length < 2 || labels.some((l) => !l) || !series.length) return null
  if (
    series.some(
      (s) =>
        s.values.length !== labels.length || s.values.some((v) => v === null)
    )
  )
    return null
  if (
    (kind === "pie" || kind === "donut") &&
    (series.length !== 1 ||
      labels.length > 12 ||
      series[0].values.some((v) => (v as number) < 0))
  )
    return null
  return {
    type: "chart",
    title,
    kind,
    provenance: PROVENANCE.find((p) => p === d.provenance) ?? "example",
    labels,
    series: series.map((s) => ({ name: s.name, values: s.values as number[] })),
    unit: str(d.unit, 12),
    xLabel: str(d.xLabel, 40),
    yLabel: str(d.yLabel, 40),
  }
}

function calculator(
  d: Record<string, unknown>,
  title: string
): CalculatorSpec | null {
  const inputs = arr(d.inputs, 8)
    .map(obj)
    .filter(Boolean)
    .map((i) => {
      const options = arr(i!.options, 6)
        .map(obj)
        .filter(Boolean)
        .map((o) => ({ label: str(o!.label, 30), value: num(o!.value) }))
      return {
        id: str(i!.id, 24),
        label: str(i!.label, 40),
        value: num(i!.value) ?? options[0]?.value ?? 0,
        min: num(i!.min) ?? undefined,
        max: num(i!.max) ?? undefined,
        step: num(i!.step) ?? undefined,
        prefix: str(i!.prefix, 4),
        suffix: str(i!.suffix, 8),
        options:
          options.length >= 2 &&
          options.every((o) => o.label && o.value !== null)
            ? (options as { label: string; value: number }[])
            : undefined,
      }
    })
  if (
    !inputs.length ||
    inputs.some((i) => !/^[A-Za-z_]\w*$/.test(i.id) || !i.label)
  )
    return null
  const ids = inputs.map((i) => i.id)
  const outputs = arr(d.outputs, 6)
    .map(obj)
    .filter(Boolean)
    .map((o) => ({
      label: str(o!.label, 40),
      formula: compileFormula(str(o!.formula, 300), ids),
      prefix: str(o!.prefix, 4),
      suffix: str(o!.suffix, 8),
      decimals: Math.min(6, Math.max(0, num(o!.decimals) ?? 2)),
    }))
  if (!outputs.length || outputs.some((o) => !o.label || !o.formula))
    return null
  return {
    type: "calculator",
    title,
    note: str(d.note),
    inputs,
    outputs: outputs as CalculatorSpec["outputs"],
  }
}

function textItems<K extends string>(list: unknown, max: number, keys: K[]) {
  return arr(list, max)
    .map(obj)
    .filter(Boolean)
    .map(
      (i) =>
        Object.fromEntries(keys.map((k) => [k, str(i![k])])) as Record<
          K,
          string
        >
    )
}

const HEX = /^#[0-9a-f]{6}$/i

/** Validates one parsed object into a renderable spec, or null. */
export function validateSpec(raw: unknown): UiSpec | null {
  const d = obj(raw)
  if (!d || (d.v !== undefined && d.v !== 1)) return null
  const title = str(d.title, 80)
  switch (d.type) {
    case "chart":
      return chart(d, title)
    case "calculator":
      return calculator(d, title)
    case "steps": {
      const items = textItems(d.items, 20, ["title", "detail"]).filter(
        (i) => i.title
      )
      return items.length >= 2 ? { type: "steps", title, items } : null
    }
    case "flow": {
      const steps = arr(d.steps, 10)
        .map((s) =>
          Array.isArray(s)
            ? textItems(s, 3, ["title", "detail"]).filter((x) => x.title)
            : textItems([s], 1, ["title", "detail"])[0]
        )
        .filter((s) =>
          Array.isArray(s) ? s.length > 0 : s?.title
        ) as FlowSpec["steps"]
      return steps.length >= 2 ? { type: "flow", title, steps } : null
    }
    case "stats": {
      const items = textItems(d.items, 6, ["label", "value", "detail"]).filter(
        (i) => i.label && i.value
      )
      return items.length >= 2 ? { type: "stats", title, items } : null
    }
    case "compare": {
      const options = arr(d.options, 4)
        .map(obj)
        .filter(Boolean)
        .map((o) => ({
          name: str(o!.name, 60),
          summary: str(o!.summary),
          pros: arr(o!.pros, 5)
            .map((p) => str(p, 120))
            .filter(Boolean),
          cons: arr(o!.cons, 5)
            .map((p) => str(p, 120))
            .filter(Boolean),
        }))
      if (options.length < 2 || options.some((o) => !o.name)) return null
      const rows = arr(d.rows, 16)
        .map(obj)
        .filter(Boolean)
        .map((r) => ({
          label: str(r!.label, 60),
          unit: str(r!.unit, 10),
          better: (r!.better === "high" || r!.better === "low"
            ? r!.better
            : "") as "high" | "low" | "",
          values: arr(r!.values, 4).map((v) =>
            typeof v === "number" ? (num(v) ?? "") : str(v, 60)
          ),
        }))
        .filter((r) => r.label && r.values.length === options.length)
      return { type: "compare", title, options, rows, pick: str(d.pick, 60) }
    }
    case "timeline": {
      const events = textItems(d.events, 16, [
        "when",
        "title",
        "detail",
      ]).filter((e) => e.title)
      return events.length >= 2 ? { type: "timeline", title, events } : null
    }
    case "quiz": {
      const options = arr(d.options, 4)
        .map((o) => str(o, 120))
        .filter(Boolean)
      const answer = num(d.answer)
      if (
        options.length < 2 ||
        answer === null ||
        answer < 0 ||
        answer >= options.length
      )
        return null
      return {
        type: "quiz",
        title,
        question: str(d.question),
        options,
        answer,
        explain: str(d.explain),
      }
    }
    case "choices": {
      const multi = d.multi === true
      const options = [
        ...new Set(
          arr(d.options, multi ? 8 : 6)
            .map((o) => str(o, 80))
            .filter(Boolean)
        ),
      ]
      return options.length >= 2
        ? { type: "choices", title, question: str(d.question), options, multi }
        : null
    }
    case "followups": {
      const options = [
        ...new Set(
          arr(d.options, 3)
            .map((o) => str(o, 90))
            .filter(Boolean)
        ),
      ]
      return options.length ? { type: "followups", options } : null
    }
    case "palette": {
      const colors = arr(d.colors, 10)
        .map(obj)
        .filter(Boolean)
        .map((c) => ({
          name: str(c!.name, 30),
          hex: str(c!.hex, 7),
          role: str(c!.role, 40),
        }))
        .filter((c) => HEX.test(c.hex))
      return colors.length >= 2 ? { type: "palette", title, colors } : null
    }
    case "draft": {
      const body = str(d.body, 8000)
      return body
        ? {
            type: "draft",
            title,
            kind: str(d.kind, 30),
            subject: str(d.subject, 160),
            body,
          }
        : null
    }
    case "picks": {
      const items = arr(d.items, 8)
        .map(obj)
        .filter(Boolean)
        .map((i) => ({
          name: str(i!.name, 60),
          subtitle: str(i!.subtitle, 80),
          description: str(i!.description, 200),
          price: str(i!.price, 60),
          url: safeUrl(i!.url),
        }))
        .filter((i) => i.name)
      return items.length ? { type: "picks", title, items } : null
    }
    case "gallery": {
      const items = arr(d.items, 6)
        .map(obj)
        .filter(Boolean)
        .map((i) => ({
          url: safeUrl(i!.url),
          caption: str(i!.caption, 160),
          alt: str(i!.alt, 120),
          source: safeUrl(i!.source),
        }))
        .filter((i): i is { url: string; caption: string; alt: string; source: string | null } => Boolean(i.url))
      return items.length ? { type: "gallery", title, items } : null
    }
    case "callout": {
      const body = str(d.body, 800)
      if (!body) return null
      const tone = (["info", "tip", "warning", "success"] as const).find(
        (t) => t === d.tone
      ) ?? "info"
      return {
        type: "callout",
        title,
        tone,
        body,
        detail: str(d.detail, 400),
      }
    }
    case "accordion": {
      const items = textItems(d.items, 12, ["title", "detail"]).filter(
        (i) => i.title && i.detail
      )
      return items.length >= 2 ? { type: "accordion", title, items } : null
    }
    case "quote": {
      const price = num(d.price)
      const symbol = str(d.symbol, 24)
      const name = str(d.name, 80) || symbol
      if (price === null || (!symbol && !name)) return null
      const rawStats = Array.isArray(d.stats) ? d.stats.slice(0, 9) : []
      const stats = rawStats
        .map((entry): [string, string] | null => {
          if (Array.isArray(entry) && entry.length >= 2) {
            const k = str(entry[0], 32)
            const v = str(entry[1], 48)
            return k && v ? [k, v] : null
          }
          const item = obj(entry)
          if (item) {
            const k = str(item.label, 32)
            const v = str(item.value, 48)
            return k && v ? [k, v] : null
          }
          return null
        })
        .filter((x): x is [string, string] => x !== null)
      const historyObj = obj(d.history)
      const historyPoints = Array.isArray(historyObj?.points)
        ? historyObj.points
            .slice(0, 120)
            .map((pt) => (Array.isArray(pt) ? num(pt[1]) : num(pt)))
            .filter((n): n is number => n !== null && n > 0)
        : []
      const directSpark = Array.isArray(d.spark)
        ? d.spark
            .slice(0, 120)
            .map(num)
            .filter((n): n is number => n !== null && n > 0)
        : []
      const spark = directSpark.length >= 2 ? directSpark : historyPoints
      const sparkLabel =
        str(d.sparkLabel, 24) || str(historyObj?.label, 24) || ""
      return {
        type: "quote",
        title: name,
        kind: d.kind === "crypto" ? "crypto" : "stock",
        symbol: symbol || name,
        name,
        exchange: str(d.exchange, 24),
        currency: str(d.currency, 8) || "USD",
        price,
        change: num(d.change),
        changePct: num(d.changePct),
        changeLabel: str(d.changeLabel, 24),
        asOf: str(d.asOf, 40),
        logo: safeUrl(d.logo),
        stats,
        spark,
        sparkLabel,
      }
    }
    case "items": {
      const items = arr(d.items, 6)
        .map(obj)
        .filter(Boolean)
        .map((i) => ({
          name: str(i!.name, 100),
          label: str(i!.label, 30),
          subtitle: str(i!.subtitle, 100),
          facts: arr(i!.facts, 4).map((f) => str(f, 60)).filter(Boolean),
          price: str(i!.price, 40),
          url: safeUrl(i!.url),
        }))
        .filter((i) => i.name)
      if (!items.length) return null
      return {
        type: "items",
        title,
        kind: ITEM_KINDS.find((k) => k === d.kind) ?? "product",
        near: str(d.near, 60),
        items,
      }
    }
    case "recipe": {
      const ingredients = arr(d.ingredients, 30)
        .map((i) =>
          typeof i === "string"
            ? { amount: null, unit: "", item: str(i, 100) }
            : (() => {
                const o = obj(i)
                return o
                  ? { amount: num(o.amount), unit: str(o.unit, 16), item: str(o.item, 100) }
                  : null
              })()
        )
        .filter((i): i is RecipeSpec["ingredients"][number] => Boolean(i?.item))
      const steps = arr(d.steps, 20).map((x) => str(x, 400)).filter(Boolean)
      if (!ingredients.length || !steps.length) return null
      const servings = num(d.servings)
      return {
        type: "recipe",
        title,
        servings: servings && servings > 0 && servings <= 100 ? Math.round(servings) : 0,
        ingredients,
        steps,
      }
    }
    case "timer": {
      const mode = d.mode === "stopwatch" || d.mode === "date" ? d.mode : "countdown"
      const seconds = Math.round(num(d.seconds) ?? 0)
      const target = str(d.target, 40)
      if (mode === "countdown" && !(seconds >= 1 && seconds <= 7 * 86400)) return null
      if (mode === "date" && !Number.isFinite(Date.parse(target))) return null
      return { type: "timer", title, mode, seconds, target }
    }
    case "savings": {
      const rows = arr(d.rows, 12)
        .map(obj)
        .filter(Boolean)
        .map((r) => ({
          current: str(r!.current, 60),
          currentPrice: num(r!.currentPrice),
          alternative: str(r!.alternative, 60),
          alternativePrice: num(r!.alternativePrice),
          unverified: r!.unverified === true,
        }))
        .filter(
          (r) =>
            r.current &&
            r.alternative &&
            r.currentPrice !== null &&
            r.alternativePrice !== null &&
            r.currentPrice >= 0 &&
            r.alternativePrice >= 0
        ) as SavingsSpec["rows"]
      if (!rows.length) return null
      return {
        type: "savings",
        title,
        currency: /^[A-Z]{3}$/.test(str(d.currency, 3)) ? str(d.currency, 3) : "USD",
        period: str(d.period, 12) || "month",
        rows,
        note: str(d.note, 160),
      }
    }
    case "rank": {
      const goals = arr(d.goals, 4)
        .map(obj)
        .filter(Boolean)
        .map((g) => ({
          name: str(g!.name, 40),
          rows: arr(g!.rows, 8)
            .map(obj)
            .filter(Boolean)
            .map((r) => ({ name: str(r!.name, 60), score: num(r!.score), note: str(r!.note, 80) }))
            .filter((r) => r.name && r.score !== null && r.score >= 0 && r.score <= 100) as RankSpec["goals"][number]["rows"],
        }))
        .filter((g) => g.name && g.rows.length)
      if (!goals.length) return null
      return {
        type: "rank",
        title,
        question: str(d.question, 120),
        scoreLabel: str(d.scoreLabel, 20) || "Score",
        goals,
        note: str(d.note, 160),
      }
    }
    case "map": {
      const points = arr(d.points, 12)
        .map(obj)
        .filter(Boolean)
        .map((p) => ({ label: str(p!.label, 80), note: str(p!.note, 120) }))
        .filter((p) => p.label)
      if (!points.length) return null
      return { type: "map", title, near: str(d.near, 60), points }
    }
    case "dashboard": {
      const metrics = arr(d.metrics, 4)
        .map(obj)
        .filter(Boolean)
        .map((m) => ({
          name: str(m!.name, 40),
          unit: str(m!.unit, 12),
          prefix: str(m!.prefix, 4),
          periods: arr(m!.periods, 3)
            .map(obj)
            .filter(Boolean)
            .map((p) => ({
              name: str(p!.name, 12),
              labels: arr(p!.labels, 60).map((l) => str(l, 20)),
              values: arr(p!.values, 60).map(num),
            }))
            .filter(
              (p) =>
                p.name &&
                p.labels.length >= 2 &&
                p.labels.length === p.values.length &&
                p.values.every((v) => v !== null)
            ) as DashboardSpec["metrics"][number]["periods"],
        }))
        .filter((m) => m.name && m.periods.length)
      if (!metrics.length) return null
      return { type: "dashboard", title, metrics }
    }
    default:
      return null
  }
}

/**
 * Some models write a spec loosely on one line, keys and words unquoted and
 * sometimes without braces: `v: 1, type: followups, options: ["…"]`. Quote
 * the bare keys and words outside string literals so it parses as JSON.
 */
const LOOSE_HEAD = /^\{?\s*v\s*:\s*1\s*,\s*type\s*:\s*"?[a-z]+/
function repairLooseSpec(source: string): string | null {
  const text = source.trim()
  if (!LOOSE_HEAD.test(text)) return null
  const body = text.startsWith("{") ? text : `{${text}}`
  return body
    .split(/("(?:[^"\\]|\\.)*")/)
    .map((part, i) => {
      if (i % 2) return part
      return part
        .replace(/([{,]\s*)([A-Za-z_][\w-]*)\s*:/g, '$1"$2":')
        .replace(/:\s*([A-Za-z_][\w-]*)\s*(?=[,}])/g, (match, word: string) =>
          ["true", "false", "null"].includes(word) ? match : `:"${word}"`
        )
    })
    .join("")
}

/** Parses a block's text: null while incomplete or invalid. */
export function parseSpec(source: string): UiSpec | null {
  if (source.length > 16000) return null
  try {
    return validateSpec(JSON.parse(source))
  } catch {
    const repaired = repairLooseSpec(source)
    if (!repaired) return null
    try {
      return validateSpec(JSON.parse(repaired))
    } catch {
      return null
    }
  }
}

/** The language names a fenced block may use for Intelligent UI. */
export const UI_LANGUAGES = new Set([
  "orlon-ui",
  "orlon_ui",
  "orlonui",
  "intelligent-ui",
  "intelligent_ui",
  "intelligentui",
  "smart-ui",
  "smart_ui",
  "smartui",
])

const UI_TYPES =
  "chart|calculator|steps|flow|stats|compare|timeline|quiz|choices|palette|draft|picks|followups|gallery|callout|accordion|quote|items|images|recipe|timer|savings|rank|map|dashboard"

/**
 * Whether a fenced block is a Smart UI piece, even when the model fenced it
 * as plain ```json (or gave no language). A spec is recognised by its
 * opening: the versioned "v":1 marker and a known "type", in either order,
 * at the very start of the object, which an ordinary JSON example the
 * person asked for will not have. Works on partial text while it streams,
 * so the raw payload never shows.
 */
export function isUiBlock(language: string | undefined, text: string) {
  const lang = (language ?? "").toLowerCase()
  if (UI_LANGUAGES.has(lang)) return true
  if (lang && lang !== "json" && lang !== "jsonc" && lang !== "json5") return false
  const head = text.trimStart().slice(0, 120)
  const loose = new RegExp(`^\\{?\\s*v\\s*:\\s*1\\s*,\\s*type\\s*:\\s*"?(?:${UI_TYPES})\\b`)
  if (loose.test(head)) return true
  if (!head.startsWith("{")) return false
  const v = /^\{\s*(?:"type"\s*:\s*"[a-z]+"\s*,\s*)?"v"\s*:\s*1\b/
  const type = new RegExp(
    `^\\{\\s*(?:"v"\\s*:\\s*1\\s*,\\s*)?"type"\\s*:\\s*"(?:${UI_TYPES})"`
  )
  return v.test(head) && type.test(head)
}
