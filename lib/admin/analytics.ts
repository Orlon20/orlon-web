import type { AdminCost, AdminDay, AdminModelDay } from "./types"

export type AdminRange = 7 | 14 | 30

export const ADMIN_RANGES: AdminRange[] = [7, 14, 30]

export type LatencySummary = {
  n: number
  average: number
  p50: number
  p95: number
}

export type ModelRollup = {
  id: string
  provider: string
  requests: number
  errors: number
  cost: number
  tokensIn: number
  tokensOut: number
  ms: number
  replies: number
  averageMs: number
}

export type ProviderRollup = {
  provider: string
  models: number
  requests: number
  errors: number
  cost: number
  tokensIn: number
  tokensOut: number
  replies: number
  averageMs: number
}

export type AdminSummary = {
  days: number
  requests: number
  ok: number
  errors: number
  signups: number
  dauLast: number
  dauAverage: number
  requestsByChannel: Record<string, number>
  errorCauses: Record<string, number>
  cost: number
  costByChannel: Record<string, number>
  tokensIn: number
  tokensOut: number
  chars: number
  limited: number
  capped: number
  signedOut: number
  devices: number
  auto: number
  explicit: number
  ratingsUp: number
  ratingsDown: number
  events: Record<string, number>
  byPlan: Record<string, number>
  clients: Record<string, number>
  models: Record<string, AdminModelDay>
  latency: Record<string, LatencySummary>
  averageReplyMs: number
}

export const EMPTY_SUMMARY: AdminSummary = {
  days: 0,
  requests: 0,
  ok: 0,
  errors: 0,
  signups: 0,
  dauLast: 0,
  dauAverage: 0,
  requestsByChannel: {},
  errorCauses: {},
  cost: 0,
  costByChannel: {},
  tokensIn: 0,
  tokensOut: 0,
  chars: 0,
  limited: 0,
  capped: 0,
  signedOut: 0,
  devices: 0,
  auto: 0,
  explicit: 0,
  ratingsUp: 0,
  ratingsDown: 0,
  events: {},
  byPlan: {},
  clients: {},
  models: {},
  latency: {},
  averageReplyMs: 0,
}

const LATENCY_EDGES = [100, 250, 500, 1000, 2000, 4000, 8000]

export function requestsIn(day: AdminDay | undefined) {
  if (!day?.req) return 0
  return Object.values(day.req).reduce((sum, count) => sum + (count || 0), 0)
}

/** Token totals cover all channels, so use the corresponding request count. */
export function tokensPerRequest(days: AdminDay[]) {
  let tokens = 0
  let requests = 0
  for (const day of days) {
    if (!day.req || typeof day.req !== "object") return null
    const count = requestsIn(day)
    if (count === 0) continue
    if (typeof day.tin !== "number" || typeof day.tout !== "number") return null
    tokens += day.tin + day.tout
    requests += count
  }
  return requests > 0 ? tokens / requests : null
}

export function costOf(day: AdminDay | undefined): AdminCost {
  if (!day?.cost) return {}
  if (typeof day.cost === "number") return { chat: day.cost }
  return day.cost
}

export function totalCost(day: AdminDay | undefined) {
  return Object.values(costOf(day)).reduce(
    (sum, value) => sum + (value || 0),
    0
  )
}

export function splitRange(days: AdminDay[], range: number) {
  const current = days.slice(-range)
  const previous = days.slice(-range * 2, -range)
  return { current, previous }
}

function add(
  target: Record<string, number>,
  source: Record<string, number> = {}
) {
  for (const [key, value] of Object.entries(source)) {
    target[key] = (target[key] || 0) + (Number(value) || 0)
  }
}

function mergeModels(
  target: Record<string, AdminModelDay>,
  source: Record<string, AdminModelDay> = {}
) {
  for (const [id, value] of Object.entries(source)) {
    const current = target[id] || {}
    target[id] = {
      n: (current.n || 0) + (value.n || 0),
      err: (current.err || 0) + (value.err || 0),
      cost: (current.cost || 0) + (value.cost || 0),
      tin: (current.tin || 0) + (value.tin || 0),
      tout: (current.tout || 0) + (value.tout || 0),
      ms: (current.ms || 0) + (value.ms || 0),
      c: (current.c || 0) + (value.c || 0),
    }
  }
}

type LatencyBucket = {
  n: number
  sum: number
  bands: number[]
}

function addLatency(
  target: Record<string, LatencyBucket>,
  raw: AdminDay["lat"] = {}
) {
  for (const [kind, sample] of Object.entries(raw)) {
    if (!sample) continue
    const current =
      target[kind] ||
      ({
        n: 0,
        sum: 0,
        bands: Array(LATENCY_EDGES.length + 1).fill(0),
      } as LatencyBucket)
    current.n += sample.n || 0
    current.sum += sample.sum || 0
    ;(sample.b ?? []).forEach((count, index) => {
      current.bands[index] = (current.bands[index] || 0) + (count || 0)
    })
    target[kind] = current
  }
}

function finishLatency(
  buckets: Record<string, LatencyBucket>
): Record<string, LatencySummary> {
  const result: Record<string, LatencySummary> = {}
  for (const [kind, bucket] of Object.entries(buckets)) {
    const percentile = (fraction: number) => {
      if (!bucket.n) return 0
      let seen = 0
      for (let index = 0; index < bucket.bands.length; index++) {
        seen += bucket.bands[index] || 0
        if (seen >= bucket.n * fraction) {
          return LATENCY_EDGES[index] ?? 9000
        }
      }
      return 9000
    }
    result[kind] = {
      n: bucket.n,
      average: bucket.n ? bucket.sum / bucket.n : 0,
      p50: percentile(0.5),
      p95: percentile(0.95),
    }
  }
  return result
}

export function summarize(days: AdminDay[]): AdminSummary {
  const summary: AdminSummary = {
    ...EMPTY_SUMMARY,
    days: days.length,
    requestsByChannel: {},
    errorCauses: {},
    costByChannel: {},
    events: {},
    byPlan: {},
    clients: {},
    models: {},
    latency: {},
  }

  let dauTotal = 0
  let dauDays = 0
  let latencyN = 0
  let latencySum = 0
  const latencyBuckets: Record<string, LatencyBucket> = {}
  const costByChannel = summary.costByChannel

  for (const day of days) {
    summary.requests += requestsIn(day)
    summary.ok += day.ok || 0
    summary.errors += day.errs || 0
    summary.signups += day.signupsTotal || 0
    summary.tokensIn += day.tin || 0
    summary.tokensOut += day.tout || 0
    summary.chars += day.chars || 0
    summary.limited += day.limited || 0
    summary.capped += day.capped || 0
    summary.signedOut += day.signedOut || 0
    summary.auto += day.auto || 0
    summary.explicit += day.explicit || 0
    add(summary.requestsByChannel, day.req)
    add(summary.errorCauses, day.err)
    add(costByChannel, costOf(day))
    add(summary.events, day.events)

    for (const [client, value] of Object.entries(day.clients ?? {})) {
      summary.clients[client] =
        (summary.clients[client] || 0) + (value.req || 0)
    }
    for (const [plan, value] of Object.entries(day.byPlan ?? {})) {
      summary.byPlan[plan] = (summary.byPlan[plan] || 0) + (value.req || 0)
    }
    for (const value of Object.values(day.ratings ?? {})) {
      summary.ratingsUp += value?.up || 0
      summary.ratingsDown += value?.down || 0
    }

    mergeModels(summary.models, day.models)
    addLatency(latencyBuckets, day.lat)

    if (typeof day.dau === "number") {
      summary.dauLast = day.dau
      dauTotal += day.dau
      dauDays += 1
    }
    if (typeof day.devices === "number") {
      summary.devices = day.devices
    }
    const chat = day.lat?.chat
    if (chat?.n) {
      latencyN += chat.n
      latencySum += chat.sum || 0
    }
  }

  summary.cost = Object.values(costByChannel).reduce(
    (sum, value) => sum + (value || 0),
    0
  )
  summary.dauAverage = dauDays ? dauTotal / dauDays : 0
  summary.averageReplyMs = latencyN ? latencySum / latencyN : 0
  summary.latency = finishLatency(latencyBuckets)
  return summary
}

export function percentChange(current: number, previous: number) {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

export function successRate(summary: AdminSummary) {
  if (!summary.requests) return null
  return Math.max(0, summary.requests - summary.errors) / summary.requests
}

const CHANNEL_LABELS: Record<string, string> = {
  chat: "Chat",
  code: "Code",
  speak: "Speak",
  stt: "Listen",
  voice: "Voice",
  auth: "Sign-in",
  models: "Models",
  image: "Images",
  model3d: "3D",
  other: "Other",
}

export function channelLabel(key: string) {
  return CHANNEL_LABELS[key] || key.replaceAll("_", " ")
}

const ERROR_GROUPS = {
  provider: "Provider failure",
  busy: "Provider busy",
  limit: "Rate limit",
  allowance: "Allowance",
  cancelled: "Cancelled",
  rejected: "Rejected",
  other: "Other",
} as const

export type ErrorGroup = keyof typeof ERROR_GROUPS

export function errorGroupLabel(group: ErrorGroup) {
  return ERROR_GROUPS[group]
}

const ERROR_MAP: Record<string, ErrorGroup> = {
  upstream: "provider",
  upstream_auth: "provider",
  upstream_credits: "provider",
  unavailable: "provider",
  usage_unavailable: "provider",
  timeout: "provider",
  timed_out: "provider",
  upstream_busy: "busy",
  platform_busy: "busy",
  chat_capacity: "busy",
  rate_limited: "limit",
  ip_limit: "limit",
  signup_limit: "limit",
  model_limit: "limit",
  daily_limit: "allowance",
  weekly_limit: "allowance",
  monthly_limit: "allowance",
  image_limit: "allowance",
  bad_request: "rejected",
  request_cost: "rejected",
  allowance_too_low: "rejected",
  bad_image: "rejected",
  too_large: "rejected",
  moderated: "rejected",
  disposable_email: "rejected",
  no_banked_resets: "rejected",
  bad_reservation: "rejected",
  already_settled: "rejected",
}

export function errorGroup(code: string): ErrorGroup {
  const known = ERROR_MAP[code]
  if (known) return known
  if (/cancel|abort|closed/i.test(code)) return "cancelled"
  if (/^http_5/.test(code)) return "provider"
  if (/^http_4/.test(code)) return "rejected"
  return "other"
}

export function groupErrors(causes: Record<string, number>) {
  const groups: Record<ErrorGroup, number> = {
    provider: 0,
    busy: 0,
    limit: 0,
    allowance: 0,
    cancelled: 0,
    rejected: 0,
    other: 0,
  }
  for (const [code, count] of Object.entries(causes)) {
    groups[errorGroup(code)] += count || 0
  }
  return groups
}

const PROVIDER_NAMES: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  deepseek: "DeepSeek",
  meta: "Meta",
  "meta-llama": "Meta",
  mistralai: "Mistral",
  qwen: "Qwen",
  "z-ai": "Z.ai",
  xiaomi: "Xiaomi",
  moonshotai: "Moonshot",
  nvidia: "NVIDIA",
  minimax: "MiniMax",
  cohere: "Cohere",
  microsoft: "Microsoft",
  amazon: "Amazon",
  "bytedance-seed": "ByteDance",
  stepfun: "StepFun",
  upstage: "Upstage",
  "gpu-router": "GPU Router",
  martllm: "MartLLM",
  tokenrouter: "TokenRouter",
  cloudflare: "Cloudflare",
  orlon: "Orlon",
  perception: "Perception",
  perplexity: "Perplexity",
  xai: "xAI",
}

export function providerName(id: string, explicit?: string) {
  if (explicit) return explicit
  if (id.startsWith("gpurouter:")) return "GPU Router"
  if (id.startsWith("martllm:")) return "MartLLM"
  if (id.startsWith("tokenrouter:")) return "TokenRouter"
  const prefix = id.split("/")[0]?.toLowerCase() || "other"
  return PROVIDER_NAMES[prefix] || prefix
}

export function modelRows(
  models: Record<string, AdminModelDay> = {},
  providerFor: (id: string) => string = (id) => providerName(id)
): ModelRollup[] {
  return Object.entries(models)
    .map(([id, value]) => ({
      id,
      provider: providerFor(id),
      requests: value.n || 0,
      errors: value.err || 0,
      cost: value.cost || 0,
      tokensIn: value.tin || 0,
      tokensOut: value.tout || 0,
      ms: value.ms || 0,
      replies: value.c || 0,
      averageMs: value.c ? (value.ms || 0) / value.c : 0,
    }))
    .sort((a, b) => b.requests - a.requests)
}

export function providerRows(models: ModelRollup[]): ProviderRollup[] {
  const grouped = new Map<string, ProviderRollup>()
  for (const model of models) {
    const current = grouped.get(model.provider) || {
      provider: model.provider,
      models: 0,
      requests: 0,
      errors: 0,
      cost: 0,
      tokensIn: 0,
      tokensOut: 0,
      replies: 0,
      averageMs: 0,
    }
    current.models += 1
    current.requests += model.requests
    current.errors += model.errors
    current.cost += model.cost
    current.tokensIn += model.tokensIn
    current.tokensOut += model.tokensOut
    current.replies += model.replies
    current.averageMs += model.averageMs * model.replies
    grouped.set(model.provider, current)
  }
  return [...grouped.values()]
    .map((provider) => ({
      ...provider,
      averageMs: provider.replies ? provider.averageMs / provider.replies : 0,
    }))
    .sort((a, b) => b.requests - a.requests)
}

export function compactNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—"
  }
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 10_000 ? 1 : 0,
  }).format(value)
}

export function errorCauseRows(causes: Record<string, number>) {
  return Object.entries(causes)
    .map(([code, count]) => ({
      code,
      count,
      group: errorGroup(code),
      label: code
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    }))
    .sort((a, b) => b.count - a.count)
}
