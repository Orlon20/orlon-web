import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { gatewayCachedFetch } from "@/lib/orlon/prompt-cache"
import { withMartLLMMaxPrice } from "@/lib/orlon/chat-price"

/**
 * MartLLM (https://martllm.com) — an OpenAI-compatible marketplace. One key
 * reaches Claude, GPT, Gemini, Grok, DeepSeek, GLM, Qwen, MiniMax and more;
 * each request is sent to an available third-party provider for the exact
 * model named and billed at its price as served (no MartLLM fee).
 *
 * Docs: https://martllm.com/docs
 *   - baseURL `https://api.martllm.com/v1`, `Authorization: Bearer <ull_ key>`
 *   - Chat Completions at /chat/completions — the compatible provider posts
 *     there, which is exactly what it implements.
 *
 * The key is server-only. Set MARTLLM_API_KEY in the environment — never
 * commit a real key. Callers may pass a BYOK key; it takes precedence over
 * the environment key.
 *
 * Precedence with no explicit key: the dashboard-saved platform key
 * (/admin/keys, see lib/admin/martllm-key-store.ts) beats the environment
 * variable, so replacing the key in the console takes effect everywhere.
 * That resolution is async and server-only — see lib/martllm-server.ts.
 * This module stays client-safe (the model catalog imports it), so
 * `martllmApiKey()` here is synchronous and environment-only.
 */

export const MARTLLM_BASE_URL = "https://api.martllm.com/v1"

export function martllmApiKey(explicit?: string): string | undefined {
  const key =
    explicit?.trim() ||
    process.env.MARTLLM_API_KEY?.trim() ||
    undefined
  return key || undefined
}

export function createMartLLM(apiKey?: string) {
  return createOpenAICompatible({
    name: "martllm",
    baseURL: MARTLLM_BASE_URL,
    apiKey: martllmApiKey(apiKey),
    fetch: gatewayCachedFetch,
  })
}

export type MartLLMCatalogEntry = {
  catalogId: string
  name: string
  context?: number
  /** USD per 1M tokens (list price when available, else the live offer price). */
  inputUsd?: number
  outputUsd?: number
  /**
   * USD per 1M cached input tokens, in the same terms as `inputUsd`: MartLLM's cached-to-input ratio applied to the
   * input price we bill. Without it a cached token was billed as a full input token.
   */
  cacheReadUsd?: number
  vision: boolean
  reasoning: boolean
  tools: boolean
  created?: number
}

function catalogNumber(value: unknown): number | undefined {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/**
 * Parses GET /v1/models into chat-usable entries. The public listing needs
 * no key. Only available entries that expose a chat-completions endpoint are
 * kept; prices are per 1M tokens. The `offers_now` prices swing with the
 * marketplace, so the stable list price wins when MartLLM provides one.
 */
export function parseMartLLMCatalog(payload: unknown): MartLLMCatalogEntry[] {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data as unknown[])
      : []
  const out: MartLLMCatalogEntry[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue
    const m = raw as Record<string, unknown>
    const catalogId = typeof m.id === "string" ? m.id.trim() : ""
    if (!catalogId) continue
    if (m.available === false) continue
    if (typeof m.type === "string" && m.type !== "chat") continue
    const endpoints = Array.isArray(m.endpoints)
      ? m.endpoints.filter((x): x is string => typeof x === "string")
      : []
    if (
      endpoints.length > 0 &&
      !endpoints.some((e) => e.includes("chat/completions"))
    ) {
      continue
    }
    const pricing =
      m.pricing && typeof m.pricing === "object"
        ? (m.pricing as Record<string, unknown>)
        : {}
    const arch =
      m.architecture && typeof m.architecture === "object"
        ? (m.architecture as Record<string, unknown>)
        : {}
    const modalities = [
      ...(Array.isArray(arch.input_modalities) ? arch.input_modalities : []),
      ...(Array.isArray(m.input_modalities) ? m.input_modalities : []),
    ].filter((x): x is string => typeof x === "string")
    const params = Array.isArray(m.supported_parameters)
      ? m.supported_parameters
      : []
    const context = catalogNumber(m.context_length)
    const created = catalogNumber(m.created)
    const inputUsd = catalogNumber(pricing.list_input_usd) ?? catalogNumber(pricing.input_usd)
    const offerInput = catalogNumber(pricing.input_usd)
    const offerCacheRead = catalogNumber(pricing.cache_read_usd)
    const cacheRatio =
      offerInput && offerCacheRead !== undefined && offerCacheRead < offerInput ? offerCacheRead / offerInput : undefined
    out.push({
      catalogId,
      name:
        typeof m.display_name === "string" && m.display_name.trim()
          ? m.display_name.trim().slice(0, 120)
          : catalogId.split("/").pop() || catalogId,
      context: context && context > 0 ? Math.floor(context) : undefined,
      inputUsd,
      ...(inputUsd !== undefined && cacheRatio !== undefined ? { cacheReadUsd: inputUsd * cacheRatio } : {}),
      outputUsd:
        catalogNumber(pricing.list_output_usd) ??
        catalogNumber(pricing.output_usd),
      vision: m.supports_vision === true || modalities.includes("image"),
      reasoning: m.supports_reasoning === true,
      tools: m.supports_tools === true || params.includes("tools"),
      created,
    })
  }
  return out
}

let catalogCache: { at: number; entries: MartLLMCatalogEntry[] } | null = null
let catalogInflight: Promise<MartLLMCatalogEntry[]> | null = null
const CATALOG_CACHE_MS = 5 * 60 * 1000

export async function fetchMartLLMCatalog(
  apiKey?: string,
  opts?: { force?: boolean }
): Promise<MartLLMCatalogEntry[]> {
  if (!opts?.force && catalogCache && Date.now() - catalogCache.at < CATALOG_CACHE_MS) {
    return catalogCache.entries
  }
  if (!opts?.force && catalogInflight) {
    return catalogInflight
  }
  const load = (async () => {
    const key = martllmApiKey(apiKey)
    const requestCatalog = (bearer?: string) =>
      fetch(`${MARTLLM_BASE_URL}/models`, {
        headers: {
          Accept: "application/json",
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      })
    let res = await requestCatalog(key)
    // MartLLM's /v1/models listing is public; fall back cleanly if a saved/env key fails auth.
    if (key && (res.status === 401 || res.status === 403)) {
      await res.body?.cancel().catch(() => undefined)
      res = await requestCatalog(undefined)
    }
    if (!res.ok) {
      throw new Error(`MartLLM catalog request failed (${res.status})`)
    }
    const entries = parseMartLLMCatalog(await res.json())
    catalogCache = { at: Date.now(), entries }
    return entries
  })()
  if (!opts?.force) {
    const inflight = load.finally(() => {
      if (catalogInflight === inflight) catalogInflight = null
    })
    // Callers handle `load`'s rejection; mark the tracking promise handled so
    // a failed fetch cannot surface as an unhandled rejection.
    inflight.catch(() => {})
    catalogInflight = inflight
  }
  return load
}

export type MartLLMImageCatalogEntry = {
  catalogId: string
  name: string
  ownedBy?: string
  endpoints: string[]
  supportsGenerate: boolean
  supportsEdit: boolean
  /** USD per generated image (list price / live offer). */
  listUsd?: number
  offerUsd?: number
  nsfw?: boolean
}

/**
 * Parses GET /v1/models?type=image into image generation / edit entries.
 */
export function parseMartLLMImageCatalog(
  payload: unknown
): MartLLMImageCatalogEntry[] {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data as unknown[])
      : []
  const out: MartLLMImageCatalogEntry[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue
    const m = raw as Record<string, unknown>
    const catalogId = typeof m.id === "string" ? m.id.trim() : ""
    if (!catalogId || seen.has(catalogId)) continue
    if (m.available === false) continue
    if (typeof m.type === "string" && m.type !== "image") continue
    const endpoints = Array.isArray(m.endpoints)
      ? m.endpoints.filter((x): x is string => typeof x === "string")
      : []
    const supportsGenerate =
      endpoints.length === 0 ||
      endpoints.some((e) => e.includes("images/generations"))
    const supportsEdit = endpoints.some((e) => e.includes("images/edits"))
    if (!supportsGenerate && !supportsEdit) continue

    const pricing =
      m.pricing && typeof m.pricing === "object"
        ? (m.pricing as Record<string, unknown>)
        : {}
    seen.add(catalogId)
    out.push({
      catalogId,
      name:
        typeof m.display_name === "string" && m.display_name.trim()
          ? m.display_name.trim().slice(0, 120)
          : catalogId.split("/").pop() || catalogId,
      ownedBy:
        typeof m.owned_by === "string" && m.owned_by.trim()
          ? m.owned_by.trim().slice(0, 80)
          : undefined,
      endpoints,
      supportsGenerate,
      supportsEdit,
      listUsd: catalogNumber(pricing.list_usd),
      offerUsd: catalogNumber(pricing.usd),
      nsfw: m.nsfw === true,
    })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

let imageCatalogCache: {
  at: number
  entries: MartLLMImageCatalogEntry[]
} | null = null
let imageCatalogInflight: Promise<MartLLMImageCatalogEntry[]> | null = null

export async function fetchMartLLMImageCatalog(
  apiKey?: string,
  opts?: { force?: boolean }
): Promise<MartLLMImageCatalogEntry[]> {
  if (
    !opts?.force &&
    imageCatalogCache &&
    Date.now() - imageCatalogCache.at < CATALOG_CACHE_MS
  ) {
    return imageCatalogCache.entries
  }
  if (!opts?.force && imageCatalogInflight) {
    return imageCatalogInflight
  }
  const load = (async () => {
    const key = martllmApiKey(apiKey)
    const requestCatalog = (bearer?: string) =>
      fetch(`${MARTLLM_BASE_URL}/models?type=image`, {
        headers: {
          Accept: "application/json",
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      })
    let res = await requestCatalog(key)
    if (key && (res.status === 401 || res.status === 403)) {
      await res.body?.cancel().catch(() => undefined)
      res = await requestCatalog(undefined)
    }
    if (!res.ok) {
      throw new Error(`MartLLM image catalog request failed (${res.status})`)
    }
    const entries = parseMartLLMImageCatalog(await res.json())
    imageCatalogCache = { at: Date.now(), entries }
    return entries
  })()
  if (!opts?.force) {
    const inflight = load.finally(() => {
      if (imageCatalogInflight === inflight) imageCatalogInflight = null
    })
    // Callers handle `load`'s rejection; mark the tracking promise handled so
    // a failed fetch cannot surface as an unhandled rejection.
    inflight.catch(() => {})
    imageCatalogInflight = inflight
  }
  return load
}

/** True when a key exists (BYOK or environment), so selection can fail soft. */
export function isMartLLMConfigured(apiKey?: string): boolean {
  return Boolean(martllmApiKey(apiKey))
}

/**
 * Sends one chat completion through the same provider the catalog uses.
 * Environment/explicit key only — server routes that must honour the
 * dashboard-saved key resolve it first and pass it in (see
 * lib/martllm-server.ts).
 */
export async function pingMartLLM(
  modelId: string,
  apiKey?: string
): Promise<{ text: string; model: string }> {
  const key = martllmApiKey(apiKey)
  if (!key) {
    throw new Error(
      "No MartLLM key is set. Add one in Admin → API keys, set MARTLLM_API_KEY (see .env.example), or pass a key."
    )
  }
  const res = await fetch(`${MARTLLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(withMartLLMMaxPrice({
      model: modelId,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
      max_tokens: 512,
    })),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[]
    model?: string
    error?: { message?: string }
  }
  if (!res.ok) {
    throw new Error(
      `MartLLM ${res.status}: ${body.error?.message ?? res.statusText}`
    )
  }
  const text = body.choices?.[0]?.message?.content?.trim() ?? ""
  if (!text) throw new Error("MartLLM returned an empty response")
  return { text, model: body.model ?? modelId }
}
