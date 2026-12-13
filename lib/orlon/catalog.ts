import { getApprovedMartLLMModels } from "@/lib/admin/martllm-models-server"
import { gpurouterModels } from "@/lib/models/data/gpurouter"
import { martllmModels } from "@/lib/models/data/martllm"
import type { ModelConfig } from "@/lib/models/types"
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

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  baidu: "Baidu",
  cloudflare: "Cloudflare",
  cohere: "Cohere",
  deepseek: "DeepSeek",
  "deepseek-ai": "DeepSeek",
  google: "Google",
  "ibm-granite": "IBM Granite",
  inclusionai: "InclusionAI",
  liquid: "Liquid AI",
  meta: "Meta",
  "meta-llama": "Meta",
  minimax: "MiniMax",
  minimaxai: "MiniMax",
  mistral: "Mistral",
  mistralai: "Mistral",
  moonshotai: "Moonshot AI",
  nousresearch: "Nous Research",
  nvidia: "NVIDIA",
  openai: "OpenAI",
  orlon: "Orlon",
  qwen: "Qwen",
  stepfun: "StepFun",
  "stepfun-ai": "StepFun",
  tencent: "Tencent",
  thinkingmachines: "Thinking Machines",
  "x-ai": "xAI",
  xai: "xAI",
  xiaomi: "Xiaomi",
  "z-ai": "Z.ai",
  "zai-org": "Z.ai",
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
> = {
  "cloudflare/@cf/qwen/qwen3.8-27b": { tier: "go", relativeCost: 108.8 },
  "amazon/ergo-1.0": { tier: "go", relativeCost: 100 },
  "anthropic/claude-sonnet-5.5": { tier: "pro", relativeCost: 306.125 },
  "moonshotai/kimi-k3": { name: "Kimi K3", tier: "pro", relativeCost: 95.2 },
  "cloudflare/@cf/zai-org/glm-5.3": { remove: true },
  "z-ai/glm-5.4": { tier: "pro", relativeCost: 272.2 },
}

function withGpuRouterModels(
  models: ModelConfig[],
  viewer: CatalogViewer,
  approvedMartLLM: ModelConfig[] = []
): ModelConfig[] {
  const known = new Set(models.map((m) => m.id))
  const extra = [...gpurouterModels, ...martllmModels, ...approvedMartLLM].filter(
    (m) => !known.has(m.id)
  )
  if (extra.length === 0) return models
  const mapped = extra.map((m) =>
    viewer.token
      ? { ...m, accessible: true, requiresAccount: false }
      : { ...m, accessible: false, requiresAccount: true }
  )
  return [...models, ...mapped]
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

function providerLabel(logo: string | null, id: string): string {
  if (logo && PROVIDER_LABELS[logo]) return PROVIDER_LABELS[logo]

  const prefix = id.split("/")[0]
  if (prefix && PROVIDER_LABELS[prefix]) return PROVIDER_LABELS[prefix]

  if (prefix) {
    return prefix
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  }

  return "Orlon"
}

function mapOrlonModel(model: OrlonModel): ModelConfig | null {
  const id = cleanText(model.id, 160)
  const name = cleanText(model.name, 120)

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

  return {
    id,
    name: override?.name ?? name,
    provider: providerLabel(logo, id),
    providerId: logo || id.split("/")[0] || "orlon",
    baseProviderId: logo || id.split("/")[0] || "orlon",
    description: cleanText(model.description, 240) || undefined,
    contextWindow: context,
    vision: model.vision === true,
    tools: model.nativeTools === true,
    reasoning: model.reasoning === true,
    // Orlon's chat pipeline decides when to search by itself, so there's
    // no separate search switch for these models.
    webSearch: false,
    icon: logo || "orlon",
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
      await getApprovedMartLLMModels()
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

    // The upstream list is down: still offer the direct GPU Router and
    // MartLLM models, so the selector keeps real models instead of an error.
    const approved = await getApprovedMartLLMModels()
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
