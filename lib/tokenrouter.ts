import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { gatewayCachedFetch } from "@/lib/orlon/prompt-cache"

/**
 * TokenRouter (https://www.tokenrouter.com) — an OpenAI-compatible gateway.
 * One key reaches Claude, GPT, Gemini, Grok, DeepSeek and more through a
 * single drop-in Chat Completions endpoint.
 *
 * Docs: https://www.tokenrouter.com/docs/tokenrouter-feature-guide/
 *   - baseURL `https://api.tokenrouter.com/v1`, `Authorization: Bearer <tr_ key>`
 *   - GET /models requires the same Bearer key (no anonymous listing)
 *   - Chat Completions at /chat/completions — the compatible provider posts
 *     there, which is exactly what it implements.
 *
 * The key is server-only. Set TOKENROUTER_API_KEY in the environment — never
 * commit a real key. Callers may pass a BYOK key; it takes precedence over
 * the environment key.
 *
 * Precedence with no explicit key: the dashboard-saved platform key
 * (/admin/keys, see lib/admin/tokenrouter-key-store.ts) beats the environment
 * variable, so replacing the key in the console takes effect everywhere.
 * That resolution is async and server-only — see lib/tokenrouter-server.ts.
 * This module stays client-safe (the model catalog imports it), so
 * `tokenrouterApiKey()` here is synchronous and environment-only.
 */

export const TOKENROUTER_BASE_URL = "https://api.tokenrouter.com/v1"

export function tokenrouterApiKey(explicit?: string): string | undefined {
  const key =
    explicit?.trim() ||
    process.env.TOKENROUTER_API_KEY?.trim() ||
    process.env.TOKEN_ROUTER_API_KEY?.trim() ||
    undefined
  return key || undefined
}

export function createTokenRouter(apiKey?: string) {
  return createOpenAICompatible({
    name: "tokenrouter",
    baseURL: TOKENROUTER_BASE_URL,
    apiKey: tokenrouterApiKey(apiKey),
    fetch: gatewayCachedFetch,
  })
}

export type TokenRouterCatalogEntry = {
  catalogId: string
  name: string
  context?: number
  /** USD per 1M tokens when published or enriched. */
  inputUsd?: number
  outputUsd?: number
  cacheReadUsd?: number
  vision: boolean
  reasoning: boolean
  tools: boolean
  created?: number
}

const SKIP_SLUG =
  /(?:^|\/)(whisper|tts-|speech|orpheus|dall-e|imagen|veo-|music-|sound-|embed|rerank|bge-|nv-embed)|:batch$/i
const VISION_SLUG =
  /vision|\bvl\b|-vl|llava|pixtral|gemma-3|gemma-4|llama-4|scout|maverick|gemini|gpt-4o|gpt-4\.1|gpt-5|gpt-6|claude-|sonnet-|opus-|haiku-|fable-|grok-4|kimi-k2\.6|kimi-k3|qwen2\.5-vl|qwen3-vl|qwen3\.5|qwen3\.6|qwen3\.8|mistral-small-3|mistral-small-26|mistral-medium|mistral-large-3/i
const REASON_SLUG =
  /reason|think|\br1\b|gpt-oss|qwq|\bo1\b|\bo3\b|\bo4\b|claude-|gemini-2\.5|gemini-3|gemini-4|deepseek-v|gpt-5|gpt-6|qwen3|glm-4\.7|glm-5|kimi-k/i

function catalogNumber(value: unknown): number | undefined {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

function prettyCatalogName(catalogId: string): string {
  const tail = catalogId.includes("/")
    ? catalogId.split("/").slice(1).join("/")
    : catalogId
  return (
    tail
      .replace(/:free$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b(gpt|ai|vl|oss|llm)\b/gi, (m) => m.toUpperCase())
      .replace(/\b([a-z])/g, (c) => c.toUpperCase())
      .trim()
      .slice(0, 120) || catalogId
  )
}

/**
 * Parses GET /v1/models (OpenAI-compatible list) into chat-capable entries.
 * Prices may be published per 1M tokens (`input_usd` / `output_usd`) or per
 * token (`prompt` / `completion`); missing prices stay undefined so the admin
 * can set them on approval.
 */
export function parseTokenRouterCatalog(payload: unknown): TokenRouterCatalogEntry[] {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data as unknown[])
      : []
  const out: TokenRouterCatalogEntry[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue
    const m = raw as Record<string, unknown>
    const catalogId = typeof m.id === "string" ? m.id.trim() : ""
    if (!catalogId || seen.has(catalogId)) continue
    if (m.available === false) continue
    if (SKIP_SLUG.test(catalogId)) continue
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
    seen.add(catalogId)

    const params = Array.isArray(m.supported_parameters)
      ? m.supported_parameters.filter((x): x is string => typeof x === "string")
      : []
    const modalities = [
      ...(Array.isArray(m.input_modalities) ? m.input_modalities : []),
      ...(m.architecture &&
      typeof m.architecture === "object" &&
      Array.isArray((m.architecture as Record<string, unknown>).input_modalities)
        ? ((m.architecture as Record<string, unknown>).input_modalities as unknown[])
        : []),
    ].filter((x): x is string => typeof x === "string")
    const pricing =
      m.pricing && typeof m.pricing === "object"
        ? (m.pricing as Record<string, unknown>)
        : {}
    const promptPerTok = catalogNumber(pricing.prompt)
    const compPerTok = catalogNumber(pricing.completion)
    const inputUsd =
      catalogNumber(pricing.list_input_usd) ??
      catalogNumber(pricing.input_usd) ??
      (promptPerTok !== undefined ? promptPerTok * 1_000_000 : undefined)
    const outputUsd =
      catalogNumber(pricing.list_output_usd) ??
      catalogNumber(pricing.output_usd) ??
      (compPerTok !== undefined ? compPerTok * 1_000_000 : undefined)
    const cachePerTok = catalogNumber(pricing.cache_read)
    const cacheUsd =
      catalogNumber(pricing.list_cache_read_usd) ??
      catalogNumber(pricing.cache_read_usd) ??
      (cachePerTok !== undefined ? cachePerTok * 1_000_000 : undefined)
    const context = catalogNumber(m.context_length)
    const created = catalogNumber(m.created)

    out.push({
      catalogId,
      name:
        typeof m.display_name === "string" && m.display_name.trim()
          ? m.display_name.trim().slice(0, 120)
          : typeof m.name === "string" && m.name.trim()
            ? m.name.trim().slice(0, 120)
            : prettyCatalogName(catalogId),
      context: context && context > 0 ? Math.floor(context) : undefined,
      inputUsd,
      outputUsd,
      ...(cacheUsd !== undefined ? { cacheReadUsd: cacheUsd } : {}),
      vision:
        m.supports_vision === true ||
        modalities.includes("image") ||
        VISION_SLUG.test(catalogId),
      reasoning:
        m.supports_reasoning === true ||
        params.includes("reasoning") ||
        params.includes("include_reasoning") ||
        REASON_SLUG.test(catalogId),
      tools:
        m.supports_tools === true ||
        params.length === 0 ||
        params.includes("tools") ||
        params.includes("tool_choice"),
      created,
    })
  }
  return out
}

let tokenRouterCatalogCache: {
  at: number
  entries: TokenRouterCatalogEntry[]
} | null = null
let tokenRouterCatalogInflight: Promise<TokenRouterCatalogEntry[]> | null = null
const TOKENROUTER_CATALOG_CACHE_MS = 5 * 60 * 1000

export async function fetchTokenRouterCatalog(
  apiKey?: string,
  opts?: { force?: boolean }
): Promise<TokenRouterCatalogEntry[]> {
  if (
    !opts?.force &&
    tokenRouterCatalogCache &&
    Date.now() - tokenRouterCatalogCache.at < TOKENROUTER_CATALOG_CACHE_MS
  ) {
    return tokenRouterCatalogCache.entries
  }
  if (!opts?.force && tokenRouterCatalogInflight) {
    return tokenRouterCatalogInflight
  }
  const load = (async () => {
    const key = tokenrouterApiKey(apiKey)
    if (!key) {
      throw new Error(
        "No TokenRouter key is set. Add one in Admin → API keys or set TOKENROUTER_API_KEY."
      )
    }
    const res = await fetch(`${TOKENROUTER_BASE_URL}/models`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${key}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) {
      throw new Error(
        res.status === 401 || res.status === 403
          ? "TokenRouter rejected the API key. Check the key and save it again."
          : `TokenRouter catalog request failed (${res.status})`
      )
    }
    const entries = parseTokenRouterCatalog(await res.json())
    tokenRouterCatalogCache = { at: Date.now(), entries }
    return entries
  })()
  if (!opts?.force) {
    const inflight = load.finally(() => {
      if (tokenRouterCatalogInflight === inflight) {
        tokenRouterCatalogInflight = null
      }
    })
    // Callers handle `load`'s rejection; mark the tracking promise handled so
    // a failed fetch cannot surface as an unhandled rejection.
    inflight.catch(() => {})
    tokenRouterCatalogInflight = inflight
  }
  return load
}

/** True when a key exists (BYOK or environment), so selection can fail soft. */
export function isTokenRouterConfigured(apiKey?: string): boolean {
  return Boolean(tokenrouterApiKey(apiKey))
}

/**
 * Sends one chat completion through the same provider the catalog uses.
 * Environment/explicit key only — server routes that must honour the
 * dashboard-saved key resolve it first and pass it in (see
 * lib/tokenrouter-server.ts).
 */
export async function pingTokenRouter(
  modelId: string,
  apiKey?: string
): Promise<{ text: string; model: string }> {
  const key = tokenrouterApiKey(apiKey)
  if (!key) {
    throw new Error(
      "No TokenRouter key is set. Add one in Admin → API keys, set TOKENROUTER_API_KEY (see .env.example), or pass a key."
    )
  }
  const res = await fetch(`${TOKENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
      max_tokens: 512,
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[]
    model?: string
    error?: { message?: string }
  }
  if (!res.ok) {
    throw new Error(
      `TokenRouter ${res.status}: ${body.error?.message ?? res.statusText}`
    )
  }
  const text = body.choices?.[0]?.message?.content?.trim() ?? ""
  if (!text) throw new Error("TokenRouter returned an empty response")
  return { text, model: body.model ?? modelId }
}
