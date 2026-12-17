import { readGpuRouterModelState } from "@/lib/admin/gpurouter-model-store"
import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import { GPU_ROUTER_BASE_URL } from "@/lib/gpurouter"
import { resolveGpuRouterApiKey } from "@/lib/gpurouter-server"
import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { normalizeGatewayStream } from "@/lib/orlon/gateway-stream"
import { sanitizePublicDescription } from "@/lib/orlon/provider-label"
import { getSession, isValidToken, SESSION_COOKIE } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"

export const dynamic = "force-dynamic"

const DEVICE_RE = /^[a-f0-9]{32}$/
const MAX_BODY = 8 * 1024 * 1024
const PLAN_RANK: Record<string, number> = { free: 0, go: 1, plus: 2, pro: 3 }

type GatewayTarget = {
  prefix: "martllm:" | "gpurouter:"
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
]

function targetForModel(model: string): GatewayTarget | null {
  return GATEWAYS.find((g) => model.startsWith(g.prefix)) ?? null
}

function sanitizeCodeUpstreamError(raw: string, status: number): string {
  const safe = safeUpstreamMessage(raw, { status })
  return sanitizePublicDescription(safe) || "That model couldn't finish the request. Try again."
}

function approxPayloadChars(messages: unknown[]): number {
  let n = 0
  for (const m of messages) {
    if (!m || typeof m !== "object") continue
    const c = (m as { content?: unknown }).content
    if (typeof c === "string") n += c.length
    else if (Array.isArray(c)) {
      for (const p of c) {
        if (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string") {
          n += (p as { text: string }).text.length
        }
      }
    }
  }
  return n
}

function compactGatewayMessages(messages: unknown[]): unknown[] {
  if (!Array.isArray(messages) || approxPayloadChars(messages) <= 180_000) return messages
  const toolIndices: number[] = []
  for (let i = 0; i < messages.length; i++) {
    if ((messages[i] as { role?: unknown })?.role === "tool") toolIndices.push(i)
  }
  const cutoffTool = toolIndices.length > 10 ? toolIndices[toolIndices.length - 10] : Infinity
  const recentStart = Math.max(0, messages.length - 4)
  const clip = (s: string) =>
    s.length <= 1800
      ? s
      : `${s.slice(0, 900)}\n...[trimmed for context efficiency]...\n${s.slice(-700)}`
  return messages.map((m, i) => {
    if (!m || typeof m !== "object" || i >= recentStart) return m
    const msg = m as Record<string, unknown>
    if (msg.role === "system") return m
    if (msg.role === "tool" && i < cutoffTool) {
      if (typeof msg.content === "string") return { ...msg, content: clip(msg.content) }
      if (Array.isArray(msg.content)) {
        return {
          ...msg,
          content: msg.content.map((p) =>
            p && typeof p === "object" && (p as { type?: unknown }).type === "text" && typeof (p as { text?: unknown }).text === "string"
              ? { ...p, text: clip((p as { text: string }).text) }
              : p
          ),
        }
      }
    }
    return m
  })
}

function addMessageCacheControl(msg: unknown): unknown {
  if (!msg || typeof msg !== "object") return msg
  const record = msg as Record<string, unknown>
  if (typeof record.content === "string" && record.content.length >= 200) {
    return {
      ...record,
      content: [{ type: "text", text: record.content, cache_control: { type: "ephemeral" } }],
    }
  }
  if (Array.isArray(record.content) && record.content.length > 0) {
    const next = [...record.content]
    for (let i = next.length - 1; i >= 0; i--) {
      const part = next[i]
      if (part && typeof part === "object" && (part as { type?: unknown }).type === "text") {
        next[i] = { ...part, cache_control: { type: "ephemeral" } }
        return { ...record, content: next }
      }
    }
  }
  return msg
}

/** Add ephemeral cache breakpoints on Anthropic gateway routes (system, tools, multi-turn prefix). */
function prepareGatewayPayload(payload: Record<string, unknown>, catalogId: string): Record<string, unknown> {
  const next: Record<string, unknown> = { ...payload, model: catalogId }
  if (Array.isArray(next.messages)) {
    next.messages = compactGatewayMessages(next.messages)
  }
  const canonicalId = catalogId.toLowerCase()
  const isAnthropic = canonicalId.startsWith("anthropic/") || canonicalId.includes("claude")
  if (!isAnthropic || !Array.isArray(next.messages) || next.messages.length === 0) {
    return next
  }
  const msgs = [...next.messages]
  // Cache leading system prompt when non-trivial, plus rolling conversation anchor on multi-turn loops.
  const firstSystemIdx = msgs.findIndex((m) => (m as { role?: unknown })?.role === "system")
  if (firstSystemIdx >= 0) {
    const sys = msgs[firstSystemIdx] as { content?: unknown }
    const len = typeof sys.content === "string" ? sys.content.length : 0
    if (len >= 1024) msgs[firstSystemIdx] = addMessageCacheControl(sys)
  }
  if (msgs.length >= 6) {
    const anchorIdx = msgs.length - 3
    if (anchorIdx > firstSystemIdx) {
      msgs[anchorIdx] = addMessageCacheControl(msgs[anchorIdx])
    }
  }
  next.messages = msgs
  if (Array.isArray(next.tools) && next.tools.length > 0) {
    const tools = [...next.tools]
    const last = tools[tools.length - 1]
    if (last && typeof last === "object") {
      tools[tools.length - 1] = { ...last, cache_control: { type: "ephemeral" } }
      next.tools = tools
    }
  }
  return next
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
 * Proxy for gateway Code completions (`martllm:` / `gpurouter:`). Orlon Code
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
  const effectiveTier = approved ? (approved.codeTier ?? approved.tier) : "off"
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

  // Preferred: stream through when the client asked for it, otherwise buffer so
  // upstream errors surface as a clean OpenAI-shaped JSON error.
  const wantsStream = payload.stream === true
  const prepared = prepareGatewayPayload(payload, catalogId)
  // A named Code selection must not fail over to a different model.
  const body = JSON.stringify(gateway.prefix === "martllm:" ? { ...prepared, models: [catalogId] } : prepared)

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
      },
      body,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(300_000)]),
      cache: "no-store",
    })
  } catch (err) {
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
    const status =
      upstream.status === 401 || upstream.status === 403
        ? 502
        : upstream.status === 429
          ? 429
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
    return openAIError("The model did not return a response stream. Try again.", 502, "invalid_upstream_stream")
  }
  if (contentType) headers.set("Content-Type", contentType)
  const retryAfter = upstream.headers.get("retry-after")
  if (retryAfter) headers.set("Retry-After", retryAfter)

  const stream = wantsStream && upstream.body ? normalizeGatewayStream(upstream.body) : upstream.body
  return new NextResponse(stream, { status: upstream.status, headers })
}
