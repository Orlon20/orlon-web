import { getApprovedGatewayModels } from "@/lib/admin/gateway-models-server"
import { withinChatPrice } from "./chat-price"
import { martllmModels } from "@/lib/models/data/martllm"
import type { ModelConfig } from "@/lib/models/types"
import {
  canonicalModelKey,
  cleanModelDisplayName,
  companyLabelForId,
  companySlugForId,
  normalizedModelNameKey,
  sanitizePublicDescription,
} from "@/lib/orlon/provider-label"
import { keepAlive } from "@/lib/server/background"

const DEFAULT_API_ORIGIN = "https://api.orlon.org"
const ORLON_API_BASE_URL = (
  process.env.ORLON_API_BASE_URL || DEFAULT_API_ORIGIN
).replace(/\/$/, "")

type ServiceBinding = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>
}

async function catalogFetch(path: string, init: RequestInit): Promise<Response> {
  const target = `${ORLON_API_BASE_URL}${path}`
  if (
    !process.env.ORLON_API_BASE_URL ||
    process.env.ORLON_API_BASE_URL.replace(/\/$/, "") === DEFAULT_API_ORIGIN
  ) {
    try {
      const { getCloudflareContext } = await import("@opennextjs/cloudflare")
      const env = getCloudflareContext()?.env as
        | Record<string, unknown>
        | undefined
      const service = env?.API as ServiceBinding | undefined
      if (service && typeof service.fetch === "function") {
        const rest: RequestInit = { ...init }
        delete rest.cache
        try {
          const response = await service.fetch(target, rest)
          const contentType = response.headers.get("content-type") || ""
          if (
            process.env.NODE_ENV === "development" &&
            response.status === 503 &&
            !contentType.includes("application/json")
          ) {
            return await fetch(target, init)
          }
          return response
        } catch (error) {
          if (process.env.NODE_ENV === "development") {
            return await fetch(target, init)
          }
          throw error
        }
      }
    } catch {
      // Outside Cloudflare Workers runtime; fall back to standard fetch.
    }
  }
  return fetch(target, init)
}

const CACHE_DURATION_MS = 5 * 60 * 1000
/** A list this old is still shown at once while a newer one is fetched. */
const SERVE_STALE_MS = 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 8000

type OrlonTier = "free" | "go" | "plus" | "pro"

type OrlonModel = {
  id?: unknown
  name?: unknown
  description?: unknown
  automatic?: unknown
  free?: unknown
  unlimited?: unknown
  tier?: unknown
  locked?: unknown
  vision?: unknown
  reasoning?: unknown
  nativeTools?: unknown
  guestAllowed?: unknown
  requiresAccount?: unknown
  uncensored?: unknown
  context?: unknown
  relativeCost?: unknown
  logo?: unknown
}

type CatalogCache = {
  models: ModelConfig[]
  fetchedAt: number
}

type CatalogResult = {
  models: ModelConfig[]
  fetchedAt: number | null
  stale: boolean
  error?: string
}

/** Whose view of the catalog: a guest, or a signed-in person on a plan. */
export type CatalogViewer = { token: string | null; key: string }

const GUEST: CatalogViewer = { token: null, key: "guest" }

// Per viewer (guest, or username + plan): plans change which models unlock.
const caches = new Map<string, CatalogCache>()
const inFlight = new Map<string, Promise<CatalogResult>>()

export function invalidateOrlonCatalog() {
  caches.clear()
}

const KNOWN_TIERS = new Set<OrlonTier>(["free", "go", "plus", "pro"])

/**
 * GPU Router models ride along on the upstream catalog, appended after it.
 *
 * Their `gpurouter:` ids are namespaced, so they can never collide with an
 * upstream id — and if upstream ever serves one itself, the upstream entry
 * wins (the local copy is skipped). The local entries are direct-SDK models
 * (see `apiSdk` in lib/models/data/gpurouter.ts), never hosted by the Orlon
 * pipeline, so they must stay out of `/v1/models` requests. Locking mirrors
 * the guest rule below: guests see them listed but locked; signed-in users
 * reach them through the direct path in /api/chat once the platform key (or
 * their own BYOK key) is available.
 */
/**
 * Orlon Pro lineup overrides, applied to the upstream catalog at map time.
 *
 * Upstream (`api.orlon.org/v1/models`) owns tiers, display names and
 * `relativeCost` (the unit the pipeline charges). These overrides are the
 * local 2026-12 Pro lineup changes; each keeps the model reachable while
 * adjusting tier/price or removing it from the served catalog:
 *
 * - `cloudflare/@cf/qwen/qwen3.8-27b` ("Qwen 3.8 27B"): pro → go, and its
 *   charge multiplier 1.25 → 2.0 — locally encoded as relativeCost
 *   68 × (2.0/1.25) = 108.8.
 * - `amazon/ergo-1.0` ("Ergo 1.0"): pro → go, multiplier 1.3 → 2.0 —
 *   relativeCost 65 × (2.0/1.3) = 100.
 * - `anthropic/claude-sonnet-5.5`: stays pro, multiplier 2 → 2.5 —
 *   relativeCost 244.9 × 1.25 = 306.125.
 * - `moonshotai/kimi-k3`: renamed "Kimi K3.1 Pro" → "Kimi K3" (matches the
 *   id), promoted plus → pro, multiplier 2 → 4.0 — relativeCost 47.6 × 2 =
 *   95.2. (No `moonshotai/kimi-k3.1-pro` duplicate exists upstream, so there
 *   is nothing to delete.)
 * - `cloudflare/@cf/zai-org/glm-5.3` ("GLM 5.3"): superseded — the lineup
 *   ships `z-ai/glm-5.4` (pro, already upstream at 136.1) instead, with the
 *   full 1.5 → 3.0 upgrade applied: 136.1 × 2 = 272.2. Flagged: the
 *   cloudflare route's base rate is unknown locally, so the doubled value
 *   assumes the same 136.1 base.
 *
 * `anthropic/claude-opus-5.5` is absent upstream; it is available via GPU
 * Router (`gpurouter:anthropic/claude-opus-5.5`, multiplier 2.5 in the local
 * catalog) and stays there until upstream lists it.
 */
const PRO_LINEUP_OVERRIDES: Record<
  string,
  { name?: string; tier?: OrlonTier; relativeCost?: number; remove?: boolean }
> = {}

const PLAN_RANK: Record<OrlonTier, number> = { free: 0, go: 1, plus: 2, pro: 3 }

function viewerPlanFromKey(key: string): OrlonTier {
  const raw = key.split(":").pop()?.toLowerCase()
  return raw === "go" || raw === "plus" || raw === "pro" ? raw : "free"
}

function sanitizePublicModel(m: ModelConfig, viewer: CatalogViewer): ModelConfig {
  const companySlug = m.id === "orlon/auto" ? "orlon" : companySlugForId(m.icon, m.id)
  const providerLabel = m.id === "orlon/auto" ? "Orlon" : companyLabelForId(m.icon ?? null, m.id)
  const description = sanitizePublicDescription(m.description)
  const tier: OrlonTier | undefined = m.orlonTier
  const viewerPlan = viewerPlanFromKey(viewer.key)
  const isGateway = m.id.startsWith("martllm:") || m.id.startsWith("gpurouter:")
  const accessible = isGateway
    ? Boolean(viewer.token) && PLAN_RANK[viewerPlan] >= PLAN_RANK[tier ?? "free"]
    : m.accessible
  const requiresAccount = isGateway ? !viewer.token : m.requiresAccount

  const clean: ModelConfig = {
    ...m,
    name: cleanModelDisplayName(m.name),
    provider: providerLabel,
    providerId: companySlug,
    baseProviderId: companySlug,
    icon: companySlug,
    ...(description ? { description } : { description: undefined }),
    ...(tier ? { orlonTier: tier } : {}),
    accessible,
    requiresAccount,
  }
  delete clean.website
  delete clean.apiDocs
  delete clean.modelPage
  delete clean.apiSdk
  if (!clean.description) delete clean.description
  return clean
}

function modelPreferenceScore(m: ModelConfig) {
  const locked = m.accessible === false ? 1 : 0
  const unlimited = m.unlimited === true ? 0 : 1
  const tier = m.orlonTier ? (PLAN_RANK[m.orlonTier] ?? 9) : 9
  const cost =
    typeof m.relativeCost === "number" && Number.isFinite(m.relativeCost)
      ? m.relativeCost
      : typeof m.inputCost === "number" && typeof m.outputCost === "number"
        ? (m.inputCost + 4 * m.outputCost) * (m.pricingMultiplier ?? 1)
        : Number.POSITIVE_INFINITY
  const isGateway = m.id.startsWith("martllm:") || m.id.startsWith("gpurouter:") ? 0 : 1
  return [locked, unlimited, tier, cost, isGateway] as const
}

function prefersChatCandidate(candidate: ModelConfig, existing: ModelConfig): boolean {
  const a = modelPreferenceScore(candidate)
  const b = modelPreferenceScore(existing)
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i]
  }
  return false
}

function withGpuRouterModels(
  models: ModelConfig[],
  viewer: CatalogViewer,
  approvedMartLLM: ModelConfig[] = []
): ModelConfig[] {
  const merged = [...models, ...martllmModels, ...approvedMartLLM].map((m) =>
    sanitizePublicModel(m, viewer)
  )
  const deduped: ModelConfig[] = []
  const byKey = new Map<string, number>()
  const byName = new Map<string, number>()

  for (const model of merged) {
    if (model.id.startsWith("martllm:") && !withinChatPrice(model.inputCost, model.outputCost)) continue
    if (model.id === "orlon/auto") {
      deduped.push(model)
      continue
    }
    // A gateway row and the native row for the same model (e.g. Qwen 3.8 27B)
    // are one entry. The name key catches pairs whose ids differ in punctuation
    // (qwen3.8-27b vs qwen-3-8-27b), matching how Orlon Code collapses them.
    const key = canonicalModelKey(model.id)
    const nameKey = normalizedModelNameKey(model.name, model.provider)
    const idx = (key ? byKey.get(key) : undefined) ?? (nameKey ? byName.get(nameKey) : undefined)
    if (idx === undefined) {
      const at = deduped.length
      deduped.push(model)
      if (key) byKey.set(key, at)
      if (nameKey) byName.set(nameKey, at)
      continue
    }
    if (prefersChatCandidate(model, deduped[idx])) {
      deduped[idx] = model
    }
  }
  return deduped
}

function cleanText(value: unknown, max = 240): string {
  if (typeof value !== "string") return ""
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
}

function cleanLogo(value: unknown): string | null {
  if (typeof value !== "string") return null
  const logo = value.trim().toLowerCase()
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(logo) ? logo : null
}

function mapOrlonModel(model: OrlonModel): ModelConfig | null {
  const id = cleanText(model.id, 160)
  const rawName = cleanText(model.name, 120)
  const name = cleanModelDisplayName(rawName)

  if (!id || !name) return null

  const logo = cleanLogo(model.logo)
  const override = PRO_LINEUP_OVERRIDES[id]
  if (override?.remove) return null
  const tier = override?.tier ??
    (KNOWN_TIERS.has(model.tier as OrlonTier)
      ? (model.tier as OrlonTier)
      : undefined)
  const context =
    typeof model.context === "number" &&
    Number.isFinite(model.context) &&
    model.context > 0
      ? Math.floor(model.context)
      : undefined

  const description = sanitizePublicDescription(cleanText(model.description, 240))
  const companySlug = id === "orlon/auto" ? "orlon" : companySlugForId(logo, id)

  return {
    id,
    name: override?.name ?? name,
    provider: companyLabelForId(logo, id),
    providerId: companySlug,
    baseProviderId: companySlug,
    description,
    contextWindow: context,
    vision: model.vision === true,
    tools: model.nativeTools === true,
    reasoning: model.reasoning === true,
    // Orlon's chat pipeline decides when to search by itself, so there's
    // no separate search switch for these models.
    webSearch: false,
    icon: companySlug,
    iconUrl: logo && logo !== "orlon" ? `/api/orlon/logo/${logo}` : undefined,
    // Access always mirrors the backend catalog; the server enforces it again.
    accessible: model.locked !== true,
    automatic: model.automatic === true,
    free: model.free === true,
    unlimited: model.unlimited === true,
    guestAllowed: model.guestAllowed === true,
    requiresAccount: model.requiresAccount === true,
    uncensored: model.uncensored === true,
    orlonTier: tier,
    relativeCost:
      override?.relativeCost ??
      (typeof model.relativeCost === "number" &&
      Number.isFinite(model.relativeCost)
        ? model.relativeCost
        : undefined),
  }
}

function isFresh(entry: CatalogCache) {
  return Date.now() - entry.fetchedAt < CACHE_DURATION_MS
}

async function fetchCatalog(viewer: CatalogViewer): Promise<CatalogResult> {
  const cache = caches.get(viewer.key) ?? null
  try {
    const response = await catalogFetch("/v1/models", {
      headers: {
        Accept: "application/json",
        "X-Orlon-Client": "web",
        ...(viewer.token ? { Authorization: `Bearer ${viewer.token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!response.ok) {
      throw new Error(`Orlon models request failed (${response.status})`)
    }

    const data = await response.json()
    const rawModels: OrlonModel[] = Array.isArray(data?.models)
      ? (data.models as OrlonModel[])
      : []
    const models = rawModels
      .slice(0, 200)
      .map(mapOrlonModel)
      .filter((model): model is ModelConfig => Boolean(model))

    // Guests may only use Orlon Auto and models the server marks guest-allowed
    // (the same rule orlon.org applies). The server enforces it again.
    if (!viewer.token) {
      for (const model of models) {
        if (!model.automatic && !model.guestAllowed) {
          model.accessible = false
          model.requiresAccount = true
        }
      }
    }

    if (models.length === 0) {
      throw new Error("Orlon returned an empty model catalog")
    }

    const merged = withGpuRouterModels(
      models,
      viewer,
      await getApprovedGatewayModels()
    )
    const fetchedAt = Date.now()
    if (caches.size > 200) caches.clear()
    caches.set(viewer.key, { models: merged, fetchedAt })
    return { models: merged, fetchedAt, stale: false }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load Orlon models"
    console.error("Orlon model catalog:", message)

    if (cache) {
      return {
        models: cache.models,
        fetchedAt: cache.fetchedAt,
        stale: true,
        error: message,
      }
    }

    // The upstream list is down: still offer approved gateway models, so
    // the selector keeps real models instead of an error.
    const approved = await getApprovedGatewayModels()
    return {
      models: withGpuRouterModels([], viewer, approved),
      fetchedAt: null,
      stale: false,
      error: message,
    }
  }
}

export async function getOrlonModels(
  force = false,
  viewer: CatalogViewer = GUEST
): Promise<CatalogResult> {
  const cache = caches.get(viewer.key)
  if (!force && cache && isFresh(cache)) {
    return { models: cache.models, fetchedAt: cache.fetchedAt, stale: false }
  }

  const running = inFlight.get(viewer.key)
  const promise =
    !force && running
      ? running
      : fetchCatalog(viewer).finally(() => {
          if (inFlight.get(viewer.key) === promise) inFlight.delete(viewer.key)
        })
  if (promise !== running) inFlight.set(viewer.key, promise)
  // Nobody waits for a routine refresh. The plan is part of the viewer's key,
  // and the API checks access again, so an older list can't unlock anything.
  if (!force && cache && Date.now() - cache.fetchedAt < SERVE_STALE_MS) {
    if (promise !== running) void keepAlive(promise)
    return { models: cache.models, fetchedAt: cache.fetchedAt, stale: false }
  }
  return promise
}

export { ORLON_API_BASE_URL }
