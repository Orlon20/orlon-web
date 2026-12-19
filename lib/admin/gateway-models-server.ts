import {
  fetchGpuRouterCatalog,
  type GpuRouterCatalogEntry,
} from "@/lib/gpurouter"
import { createGpuRouter } from "@/lib/gpurouter"
import { createMartLLM, fetchMartLLMCatalog } from "@/lib/martllm"
import { createTokenRouter, fetchTokenRouterCatalog } from "@/lib/tokenrouter"
import { gpurouterModels } from "@/lib/models/data/gpurouter"
import type { ModelConfig } from "@/lib/models/types"
import { cleanModelDisplayName, companyLabelForId } from "@/lib/orlon/provider-label"
import { enabledPromo, promoLimitFor, readPromoModels } from "@/lib/orlon/promo"
import {
  readGpuRouterModelState,
} from "./gpurouter-model-store.ts"
import {
  readMartLLMModelState,
} from "./martllm-model-store.ts"
import {
  readTokenRouterModelState,
} from "./tokenrouter-model-store.ts"
import type { GatewayApprovedModel, GatewayModelState } from "./gateway-model-store.ts"

export type GatewayMeta = {
  idPrefix: "martllm:" | "gpurouter:" | "tokenrouter:"
  providerId: "martllm" | "gpu-router" | "tokenrouter"
  sourceApi: "via MartLLM" | "via GPU Router" | "via TokenRouter"
  website: string
  apiDocs: string
  modelPage: string
  readState: () => Promise<GatewayModelState>
  sdkFor: (catalogId: string) => (apiKey?: string) => unknown
}

export const MARTLLM_GATEWAY_META: GatewayMeta = {
  idPrefix: "martllm:",
  providerId: "martllm",
  sourceApi: "via MartLLM",
  website: "https://martllm.com",
  apiDocs: "https://martllm.com/docs",
  modelPage: "https://martllm.com/models",
  readState: readMartLLMModelState,
  sdkFor: (catalogId) => (apiKey?: string) => createMartLLM(apiKey)(catalogId),
}

export const GPUROUTER_GATEWAY_META: GatewayMeta = {
  idPrefix: "gpurouter:",
  providerId: "gpu-router",
  sourceApi: "via GPU Router",
  website: "https://gpurouter.io",
  apiDocs: "https://gpurouter.io/models",
  modelPage: "https://gpurouter.io/models",
  readState: readGpuRouterModelState,
  sdkFor: (catalogId) => (apiKey?: string) => createGpuRouter(apiKey)(catalogId),
}

export const TOKENROUTER_GATEWAY_META: GatewayMeta = {
  idPrefix: "tokenrouter:",
  providerId: "tokenrouter",
  sourceApi: "via TokenRouter",
  website: "https://www.tokenrouter.com",
  apiDocs: "https://www.tokenrouter.com/docs/tokenrouter-feature-guide/",
  modelPage: "https://www.tokenrouter.com/",
  readState: readTokenRouterModelState,
  sdkFor: (catalogId) => (apiKey?: string) =>
    createTokenRouter(apiKey)(catalogId),
}

/** Converts an approved gateway model into a direct ModelConfig for chat routing & pickers. */
export function gatewayApprovedToModelConfig(
  m: GatewayApprovedModel,
  meta: GatewayMeta
): ModelConfig {
  const family = m.catalogId.includes("/")
    ? m.catalogId.split("/")[0]
    : m.catalogId.split(/[-.:]/)[0] || meta.providerId
  return {
    id: m.id,
    name: cleanModelDisplayName(m.name),
    provider: companyLabelForId(null, m.catalogId),
    providerId: meta.providerId,
    modelFamily: family,
    baseProviderId: meta.providerId,
    description: m.description,
    contextWindow: m.context,
    inputCost: m.inputUsd,
    outputCost: m.outputUsd,
    priceUnit: "per 1M tokens",
    vision: m.vision,
    reasoning: m.reasoning,
    tools: m.tools,
    audio: false,
    webSearch: false,
    openSource: false,
    website: meta.website,
    apiDocs: meta.apiDocs,
    modelPage: meta.modelPage,
    icon: family.toLowerCase(),
    orlonTier:
      m.tier === "free" || m.tier === "plus" || m.tier === "pro"
        ? m.tier
        : undefined,
    unlimited: m.unlimited,
    ...(typeof m.usageWeight === "number" ? { pricingMultiplier: m.usageWeight } : {}),
    free: m.tier === "free",
    apiSdk: meta.sdkFor(m.catalogId) as ModelConfig["apiSdk"],
  }
}

export async function getApprovedForGateway(
  meta: GatewayMeta
): Promise<ModelConfig[]> {
  try {
    const state = await meta.readState()
    const removed = new Set(state.removed)
    return state.approved
      .filter((m) => !removed.has(m.id) && m.tier !== "off")
      .map((m) => gatewayApprovedToModelConfig(m, meta))
  } catch {
    return []
  }
}

export async function getApprovedGatewayModels(
  plan?: string | null
): Promise<ModelConfig[]> {
  const [mart, gpu, token, promoModels] = await Promise.all([
    getApprovedForGateway(MARTLLM_GATEWAY_META),
    getApprovedForGateway(GPUROUTER_GATEWAY_META),
    getApprovedForGateway(TOKENROUTER_GATEWAY_META),
    readPromoModels().catch(() => ({})),
  ])
  return [...mart, ...gpu, ...token].map((model) => {
    const promo = enabledPromo(promoModels, model.id)
    if (!promo) return model
    return {
      ...model,
      promo: {
        name: promo.name ?? model.name,
        limit: promoLimitFor(promo, plan),
        windowHours: promo.windowHours,
      },
    }
  })
}

type PriceHint = {
  inputUsd?: number
  outputUsd?: number
  name?: string
  vision?: boolean
  context?: number
}

type OpenRouterPriceMaps = {
  at: number
  exact: Map<string, PriceHint>
  normalized: Map<string, PriceHint>
}

let openRouterPriceCache: OpenRouterPriceMaps | null = null
const OPENROUTER_PRICE_CACHE_MS = 5 * 60 * 1000

function normalizeLookupSlug(id: string): string {
  return id
    .toLowerCase()
    .replace(/:free$/i, "")
    .replace(/^[^/]+\//, "")
    .replace(/[^a-z0-9]+/g, "")
}

function normalizeFullSlug(id: string): string {
  return id
    .toLowerCase()
    .replace(/:free$/i, "")
    .replace(/[^a-z0-9]+/g, "")
}

let openRouterPriceInflight: Promise<OpenRouterPriceMaps> | null = null

async function getOpenRouterPriceMaps(force = false) {
  if (
    !force &&
    openRouterPriceCache &&
    Date.now() - openRouterPriceCache.at < OPENROUTER_PRICE_CACHE_MS
  ) {
    return openRouterPriceCache
  }
  if (!force && openRouterPriceInflight) {
    return openRouterPriceInflight
  }
  const load = (async () => {
    const exact = new Map<string, PriceHint>()
    const normalized = new Map<string, PriceHint>()
    try {
      const res = await fetch("https://openrouter.ai/api/v1/models", {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      })
      if (res.ok) {
        const json = (await res.json()) as { data?: unknown[] }
        for (const raw of Array.isArray(json?.data) ? json.data : []) {
          if (!raw || typeof raw !== "object") continue
          const m = raw as Record<string, unknown>
          const id = typeof m.id === "string" ? m.id.trim() : ""
          if (!id) continue
          const pricing =
            m.pricing && typeof m.pricing === "object"
              ? (m.pricing as Record<string, unknown>)
              : {}
          const pIn = Number(pricing.prompt)
          const pOut = Number(pricing.completion)
          if (!Number.isFinite(pIn) || pIn < 0 || !Number.isFinite(pOut) || pOut < 0) {
            continue
          }
          const arch =
            m.architecture && typeof m.architecture === "object"
              ? (m.architecture as Record<string, unknown>)
              : {}
          const ins = Array.isArray(arch.input_modalities) ? arch.input_modalities : []
          const rawName = typeof m.name === "string" ? m.name.replace(/^[^:]+:\s*/, "").trim() : undefined
          const hint: PriceHint = {
            inputUsd: Math.round(pIn * 1_000_000 * 1e6) / 1e6,
            outputUsd: Math.round(pOut * 1_000_000 * 1e6) / 1e6,
            name: rawName || undefined,
            vision: ins.includes("image"),
            context:
              typeof m.context_length === "number" && m.context_length > 0
                ? Math.floor(m.context_length)
                : undefined,
          }
          exact.set(id.toLowerCase(), hint)
          normalized.set(normalizeFullSlug(id), hint)
          const short = normalizeLookupSlug(id)
          if (short && !normalized.has(short)) normalized.set(short, hint)
        }
      }
    } catch {
      /* keep previous cache on transient failure */
    }
    if (exact.size > 0) {
      openRouterPriceCache = { at: Date.now(), exact, normalized }
      return openRouterPriceCache
    }
    return openRouterPriceCache ?? { at: 0, exact, normalized }
  })()
  const inflight = load.finally(() => {
    if (openRouterPriceInflight === inflight) openRouterPriceInflight = null
  })
  // Callers handle `load`'s rejection; mark the tracking promise handled so
  // a failed fetch cannot surface as an unhandled rejection.
  inflight.catch(() => {})
  openRouterPriceInflight = inflight
  return load
}

/**
 * Fetches GPU Router's live catalog (all models) and fills missing per-1M token
 * pricing from static gpurouterModels, live MartLLM rates, and OpenRouter.
 */
export async function fetchEnrichedGpuRouterCatalog(
  apiKey?: string,
  opts?: { force?: boolean; martCatalog?: Awaited<ReturnType<typeof fetchMartLLMCatalog>> }
): Promise<GpuRouterCatalogEntry[]> {
  const [entries, martEntries, orMaps] = await Promise.all([
    fetchGpuRouterCatalog(apiKey, opts),
    opts?.martCatalog
      ? Promise.resolve(opts.martCatalog)
      : fetchMartLLMCatalog(undefined, { force: opts?.force }).catch(() => []),
    getOpenRouterPriceMaps(opts?.force),
  ])

  const staticExact = new Map<string, PriceHint>()
  for (const m of gpurouterModels) {
    const cid = m.id.replace(/^gpurouter:/, "").toLowerCase()
    staticExact.set(cid, {
      inputUsd: m.inputCost,
      outputUsd: m.outputCost,
      name: m.name.replace(/\s*\(GPU Router\)\s*$/i, ""),
      vision: m.vision,
      context: m.contextWindow,
    })
  }

  const martExact = new Map<string, PriceHint>()
  const martNorm = new Map<string, PriceHint>()
  for (const m of martEntries) {
    const hint: PriceHint = {
      inputUsd: m.inputUsd,
      outputUsd: m.outputUsd,
      name: m.name,
      vision: m.vision,
      context: m.context,
    }
    martExact.set(m.catalogId.toLowerCase(), hint)
    martNorm.set(normalizeFullSlug(m.catalogId), hint)
    const short = normalizeLookupSlug(m.catalogId)
    if (short && !martNorm.has(short)) martNorm.set(short, hint)
  }

  return entries.map((e) => {
    const lower = e.catalogId.toLowerCase()
    const fullKey = normalizeFullSlug(lower)
    const shortKey = normalizeLookupSlug(lower)
    const hint =
      staticExact.get(lower) ??
      martExact.get(lower) ??
      orMaps.exact.get(lower) ??
      martNorm.get(fullKey) ??
      orMaps.normalized.get(fullKey) ??
      martNorm.get(shortKey) ??
      orMaps.normalized.get(shortKey)

    return {
      ...e,
      name: hint?.name ?? e.name,
      inputUsd: e.inputUsd ?? hint?.inputUsd,
      outputUsd: e.outputUsd ?? hint?.outputUsd,
      vision: e.vision || hint?.vision === true,
      context: e.context ?? hint?.context,
    }
  })
}
