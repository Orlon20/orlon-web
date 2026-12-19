import { adminApi, ownerApiKey } from "@/lib/admin/server"

export type PromoModelConfig = {
  name?: string
  limit: number
  windowHours: number
  enabled?: boolean
}
export type PromoModels = Record<string, PromoModelConfig>

const FRESH_MS = 30_000
let cache: { at: number; value: PromoModels } | undefined

function toMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function normalizePromoModel(raw: unknown): PromoModelConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const limit = Math.round(Number(value.limit))
  const windowHours = Number(value.windowHours)
  if (!Number.isFinite(limit) || limit < 1 || limit > 1_000_000) return null
  if (!Number.isFinite(windowHours) || windowHours < 1 || windowHours > 24 * 90) return null
  const name =
    typeof value.name === "string" && value.name.trim()
      ? value.name.trim().slice(0, 80)
      : undefined
  return {
    ...(name ? { name } : {}),
    limit,
    windowHours: Math.round(windowHours * 100) / 100,
    enabled: value.enabled !== false,
  }
}

export function enabledPromo(
  models: PromoModels,
  id: string
): PromoModelConfig | null {
  const promo = models[id]
  return promo && promo.enabled !== false && promo.limit > 0 && promo.windowHours > 0
    ? promo
    : null
}

/** Same paid-plan boost the proxy applies: Free keeps the configured base. */
export function promoLimitFor(
  promo: Pick<PromoModelConfig, "limit"> | null | undefined,
  plan?: string | null
) {
  const base = Math.floor(Number(promo?.limit) || 0)
  if (base <= 0) return 0
  const name = String(plan || "free").trim().toLowerCase()
  const normalized = name === "go" ? "plus" : name
  const boost = normalized === "pro" ? 1.5 : normalized === "plus" ? 1.25 : 1
  return Math.ceil(base * boost)
}

/**
 * Promotional model config lives in the proxy's registry config so /v1/usage,
 * /v1/code/models and this web gateway agree. One cached read serves requests
 * for a few seconds; admin writes clear it.
 */
export async function readPromoModels(): Promise<PromoModels> {
  if (cache && Date.now() - cache.at < FRESH_MS) return cache.value
  try {
    const data = await adminApi<{ promoModels?: unknown }>(
      ownerApiKey(),
      "/promo/models"
    )
    const out: PromoModels = {}
    const raw = data?.promoModels
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
        const parsed = normalizePromoModel(entry)
        if (parsed) out[id] = parsed
      }
    }
    cache = { at: Date.now(), value: out }
    return out
  } catch {
    return cache?.value ?? {}
  }
}

export function invalidatePromoCache() {
  cache = undefined
}

export type PromoReserveResult =
  | { ok: true; spent: number; limit: number; resetsAt: number | null }
  | { ok: false; code: "promo_limit" | "unavailable"; resetsAt: number | null }

export async function reservePromo(input: {
  user: string
  id: string
  model: string
  promo: PromoModelConfig
  plan?: string | null
}): Promise<PromoReserveResult> {
  const limit = promoLimitFor(input.promo, input.plan)
  const data = await adminApi<{
    ok?: boolean
    code?: string
    spent?: number
    limit?: number
    resetsAt?: string | number | null
  }>(ownerApiKey(), "/promo/reserve", {
    method: "POST",
    body: {
      user: input.user,
      id: input.id,
      model: input.model,
      limit,
      windowHours: input.promo.windowHours,
    },
  })
  if (data?.ok === false) {
    return {
      ok: false,
      code: data.code === "promo_limit" ? "promo_limit" : "unavailable",
      resetsAt: toMs(data.resetsAt),
    }
  }
  return {
    ok: true,
    spent: Number(data?.spent) || 0,
    limit: Number(data?.limit) || limit,
    resetsAt: toMs(data?.resetsAt),
  }
}

export async function settlePromo(user: string, id: string) {
  await adminApi(ownerApiKey(), "/promo/settle", {
    method: "POST",
    body: { user, id },
  }).catch(() => undefined)
}

export async function refundPromo(user: string, id: string) {
  await adminApi(ownerApiKey(), "/promo/refund", {
    method: "POST",
    body: { user, id },
  }).catch(() => undefined)
}
