import { readGpuRouterModelState } from "@/lib/admin/gpurouter-model-store"
import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import { readTokenRouterModelState } from "@/lib/admin/tokenrouter-model-store"
import { GPU_ROUTER_BASE_URL } from "@/lib/gpurouter"
import { resolveGpuRouterApiKey } from "@/lib/gpurouter-server"
import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { TOKENROUTER_BASE_URL } from "@/lib/tokenrouter"
import { resolveTokenRouterApiKey } from "@/lib/tokenrouter-server"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { normalizeGatewayStream } from "@/lib/orlon/gateway-stream"
import { sanitizePublicDescription } from "@/lib/orlon/provider-label"
import { injectGatewayCacheControl } from "@/lib/orlon/prompt-cache"
import { withMartLLMMaxPrice } from "@/lib/orlon/chat-price"
import { enabledPromo, promoLimitFor, readPromoModels, refundPromo, reservePromo, settlePromo } from "@/lib/orlon/promo"
import { getSession, isValidToken, SESSION_COOKIE } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"

export const dynamic = "force-dynamic"

const DEVICE_RE = /^[a-f0-9]{32}$/
const MAX_BODY = 8 * 1024 * 1024
const PLAN_RANK: Record<string, number> = { free: 0, plus: 1, pro: 2 }

type GatewayTarget = {
  prefix: "martllm:" | "gpurouter:" | "tokenrouter:"
  name: string
  baseUrl: string
  errorCode: string
  resolveKey: () => Promise<string | undefined>
  readState: () => ReturnType<typeof readGpuRouterModelState>
}

const GATEWAYS: GatewayTarget[] = [
  {
    prefix: "gpurouter:",
    name: "GPU Router",
    baseUrl: GPU_ROUTER_BASE_URL,
    errorCode: "gpurouter_unavailable",
    resolveKey: () => resolveGpuRouterApiKey(),
    readState: () => readGpuRouterModelState(),
  },
  {
    prefix: "martllm:",
    name: "MartLLM",
    baseUrl: MARTLLM_BASE_URL,
    errorCode: "martllm_unavailable",
    resolveKey: () => resolveMartLLMApiKey(),
    readState: () => readMartLLMModelState(),
  },
  {
    prefix: "tokenrouter:",
    name: "TokenRouter",
    baseUrl: TOKENROUTER_BASE_URL,
    errorCode: "tokenrouter_unavailable",
    resolveKey: () => resolveTokenRouterApiKey(),
    readState: () => readTokenRouterModelState(),
  },
]

function targetForModel(model: string): GatewayTarget | null {
  return GATEWAYS.find((g) => model.startsWith(g.prefix)) ?? null
}

function sanitizeCodeUpstreamError(raw: string, status: number): string {
  const safe = safeUpstreamMessage(raw, { status })
  return sanitizePublicDescription(safe) || "That model couldn't finish the request. Try again."
}

function openAIError(message: string, status: number, code = "orlon_error", retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" })
  if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter))
  return NextResponse.json(
    {
      error: {
        message,
        type: "orlon_error",
        code,
      },
    },
    { status, headers }
  )
}

function bearerToken(request: Request) {
  const auth = request.headers.get("authorization") ?? ""
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim())
  return match?.[1]?.trim() || null
}

/** The desktop client sends a `orlon-code-<uuid>` device id; normalise for logs. */
function deviceFor(request: Request) {
  const raw = request.headers.get("x-quark-device")?.trim().toLowerCase() ?? ""
  return DEVICE_RE.test(raw) ? raw : randomBytes(16).toString("hex").slice(0, 32)
}

/**
 * Proxy for gateway Code completions (`martllm:` / `gpurouter:` / `tokenrouter:`). Orlon Code
 * models with a gateway id get this as their per-model baseURL (see
 * packages/core deriveModel), so only signed-in desktop requests reach the
 * gateway with platform keys kept server-side.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ path?: string[] }> }
) {
  const { path = [] } = await context.params
  const route = path.join("/")

  if (route !== "chat/completions") {
    return openAIError("Unsupported Orlon endpoint.", 404, "not_found")
  }

  // Only an explicit verified bearer token counts (never cookie auth, preventing CSRF).
  const token = bearerToken(request)
  if (!isValidToken(token)) {
    return openAIError("Sign in to Orlon to use this model.", 401, "unauthorized")
  }
  const session = await getSession(
    new Request(request.url, {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
  )
  if (session.state === "unsure") {
    return openAIError("Orlon could not confirm your sign-in. Try again.", 503, "session_unavailable")
  }
  if (session.state !== "signedIn") {
    return openAIError("Sign in to Orlon to use this model.", 401, "unauthorized")
  }
  if (session.user.plan === null) {
    return openAIError("Orlon could not confirm your plan just now. Try again shortly.", 503, "plan_unavailable")
  }

  const rl = await checkRateLimit(
    "RATE_API",
    `code-chat:${session.user.username.toLowerCase()}:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    // RATE_API uses a 60-second window. Let desktop retries wait for the next window.
    return openAIError("Too many requests. Try again shortly.", 429, "rate_limited", 60)
  }

  let raw: string
  try {
    raw = await request.text()
  } catch {
    return openAIError("Could not read the request.", 400, "invalid_request")
  }
  if (raw.length > MAX_BODY) {
    return openAIError("That request is too large.", 413, "request_too_large")
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return openAIError("Invalid JSON body.", 400, "invalid_request")
  }

  const model = typeof payload.model === "string" ? payload.model.trim() : ""
  if (!model) {
    return openAIError("Missing model.", 400, "invalid_request")
  }

  const gateway = targetForModel(model)
  if (!gateway) {
    return openAIError("That model route is not handled by this gateway.", 400, "model_not_allowed")
  }
  const catalogId = model.slice(gateway.prefix.length)
  if (!catalogId) {
    return openAIError("Missing model.", 400, "invalid_request")
  }

  const state = await gateway.readState().catch(() => null)
  if (!state) {
    return openAIError("Orlon could not verify model access right now. Try again.", 503, "catalog_unavailable")
  }
  const approved = state.approved.find((m) => m.id === model)
  const effectiveTier = approved ? approved.tier : "off"
  if (!approved || state.removed.includes(model) || effectiveTier === "off") {
    return openAIError("That model is not available in Orlon Code.", 403, "model_not_allowed")
  }
  const userRank = PLAN_RANK[session.user.plan] ?? 0
  const modelRank = PLAN_RANK[effectiveTier] ?? 99
  if (userRank < modelRank) {
    return openAIError(
      `${approved.name} requires a higher Orlon plan. Upgrade to use it.`,
      403,
      "plan_required"
    )
  }

  const apiKey = await gateway.resolveKey()
  if (!apiKey) {
    return openAIError(
      "This model is temporarily unavailable. Try again in a moment, or pick another model.",
      503,
      "provider_unavailable"
    )
  }

  // A promotional model counts requests against its own window rather than the shared daily allowance.
  const promos = await readPromoModels().catch(() => ({}))
  const promo = enabledPromo(promos, model)
  const promoLimit = promoLimitFor(promo, session.user.plan)
  const promoId = promo ? `promo:${randomBytes(16).toString("hex")}` : null
  if (promo && promoId) {
    let reserved
    try {
      reserved = await reservePromo({
        user: session.user.username,
        id: promoId,
        model,
        promo,
        plan: session.user.plan,
      })
    } catch {
      return openAIError(
        "Orlon could not check your promotional allowance right now. Try again in a moment.",
        503,
        "usage_unavailable"
      )
    }
    if (!reserved.ok) {
      const retryAfter = reserved.resetsAt
        ? Math.max(1, Math.ceil((reserved.resetsAt - Date.now()) / 1000))
        : undefined
      return openAIError(
        `You've used your ${promoLimit} requests on ${approved.name}. Pick another model or wait for it to reset.`,
        429,
        "promo_limit",
        retryAfter
      )
    }
  }
  const settlePromoMessage = () => {
    if (promo && promoId) void settlePromo(session.user.username, promoId)
  }
  const refundPromoMessage = () => {
    if (promo && promoId) void refundPromo(session.user.username, promoId)
  }

  // Preferred: stream through when the client asked for it, otherwise buffer so
  // upstream errors surface as a clean OpenAI-shaped JSON error.
  const wantsStream = payload.stream === true
  const prepared = injectGatewayCacheControl({ ...payload, model: catalogId }, catalogId)
  // A named Code selection must not fail over to a different model.
  const body = JSON.stringify(gateway.prefix === "martllm:"
    ? withMartLLMMaxPrice({ ...prepared, models: [catalogId] }, effectiveTier)
    : prepared)
  const affinity = request.headers.get("x-session-id") ?? request.headers.get("x-session-affinity")
  const affinityHeaders = affinity && /^[\w.:-]{1,256}$/.test(affinity)
    ? { "X-Session-Id": affinity, "X-Session-Affinity": affinity }
    : undefined

  let upstream: Response
  try {
    upstream = await fetch(`${gateway.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: wantsStream ? "text/event-stream" : "application/json",
        "X-Orlon-Device": deviceFor(request),
        "User-Agent": "Orlon-Code",
        ...affinityHeaders,
      },
      body,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(300_000)]),
      cache: "no-store",
    })
  } catch (err) {
    refundPromoMessage()
    if (request.signal.aborted) {
      return openAIError("Request cancelled.", 499, "cancelled")
    }
    return openAIError(
      sanitizeCodeUpstreamError(err instanceof Error ? err.message : "", 502),
      502,
      "provider_unavailable"
    )
  }

  if (!upstream.ok) {
    refundPromoMessage()
    const text = await upstream.text().catch(() => "")
    let rawMessage = ""
    let code = "upstream_error"
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string; code?: string }
      }
      if (parsed.error?.message) rawMessage = parsed.error.message
      if (parsed.error?.code) code = parsed.error.code
    } catch {
      if (text.trim()) rawMessage = text.trim().slice(0, 500)
    }
    if (gateway.prefix === "martllm:" && code === "max_price_exceeded") {
      return openAIError("This model isn’t available within the price limit right now. Pick another model or try again later.", 503, code)
    }
    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get("retry-after")
      return openAIError(sanitizeCodeUpstreamError(rawMessage, 429), 429, "upstream_busy",
        retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined)
    }
    const status =
      upstream.status === 401 || upstream.status === 403
        ? 502
        : upstream.status
    const normalizedStatus = status === 0 ? 502 : status
    return openAIError(
      sanitizeCodeUpstreamError(rawMessage, upstream.status),
      normalizedStatus,
      code
    )
  }

  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  })
  const contentType = upstream.headers.get("content-type")
  if (wantsStream && (!upstream.body || !contentType?.toLowerCase().includes("text/event-stream"))) {
    await upstream.body?.cancel().catch(() => {})
    refundPromoMessage()
    return openAIError("The model did not return a response stream. Try again.", 502, "invalid_upstream_stream")
  }
  settlePromoMessage()
  if (contentType) headers.set("Content-Type", contentType)
  const retryAfter = upstream.headers.get("retry-after")
  if (retryAfter) headers.set("Retry-After", retryAfter)

  const stream = wantsStream && upstream.body ? normalizeGatewayStream(upstream.body) : upstream.body
  return new NextResponse(stream, { status: upstream.status, headers })
}
