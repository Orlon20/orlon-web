import { GPU_ROUTER_BASE_URL } from "@/lib/gpurouter"
import { resolveGpuRouterApiKey } from "@/lib/gpurouter-server"
import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { SESSION_COOKIE } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"

export const dynamic = "force-dynamic"

const DEVICE_RE = /^[a-f0-9]{32}$/
const MAX_BODY = 8 * 1024 * 1024

type GatewayTarget = {
  prefix: "martllm:" | "gpurouter:"
  name: string
  baseUrl: string
  errorCode: string
  resolveKey: () => Promise<string | undefined>
}

const GATEWAYS: GatewayTarget[] = [
  {
    prefix: "gpurouter:",
    name: "GPU Router",
    baseUrl: GPU_ROUTER_BASE_URL,
    errorCode: "gpurouter_unavailable",
    resolveKey: () => resolveGpuRouterApiKey(),
  },
  {
    prefix: "martllm:",
    name: "MartLLM",
    baseUrl: MARTLLM_BASE_URL,
    errorCode: "martllm_unavailable",
    resolveKey: () => resolveMartLLMApiKey(),
  },
]

function targetForModel(model: string): GatewayTarget {
  return (
    GATEWAYS.find((g) => model.startsWith(g.prefix)) ??
    GATEWAYS[1]
  )
}

function openAIError(message: string, status: number, code = "orlon_error") {
  return NextResponse.json(
    {
      error: {
        message,
        type: "orlon_error",
        code,
      },
    },
    { status, headers: { "Cache-Control": "no-store" } }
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

function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie") ?? ""
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=")
    if (k === name) return decodeURIComponent(v.join("=") || "")
  }
  return null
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

  const token = bearerToken(request) || readCookie(request, SESSION_COOKIE)
  if (!token) {
    return openAIError("Sign in to Orlon to use this model.", 401, "unauthorized")
  }

  const rl = await checkRateLimit(
    "RATE_API",
    `code-chat:${clientNetworkKey(request)}:${token.slice(0, 8)}`
  )
  if (!rl.success) {
    return openAIError("Too many requests. Try again shortly.", 429, "rate_limited")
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
  const catalogId = model.startsWith(gateway.prefix)
    ? model.slice(gateway.prefix.length)
    : model
  if (!catalogId) {
    return openAIError("Missing model.", 400, "invalid_request")
  }

  const apiKey = await gateway.resolveKey()
  if (!apiKey) {
    return openAIError(
      `${gateway.name} is not configured. Add a key in Admin → API keys.`,
      503,
      gateway.errorCode
    )
  }

  // Preferred: stream through when the client asked for it, otherwise buffer so
  // upstream errors surface as a clean OpenAI-shaped JSON error.
  const wantsStream = payload.stream === true
  const body = JSON.stringify({ ...payload, model: catalogId })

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
      err instanceof Error ? err.message : `${gateway.name} is unavailable.`,
      502,
      gateway.errorCode
    )
  }

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "")
    let message = `${gateway.name} ${upstream.status}`
    let code = "upstream_error"
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string; code?: string }
      }
      if (parsed.error?.message) message = parsed.error.message
      if (parsed.error?.code) code = parsed.error.code
    } catch {
      if (text.trim()) message = text.trim().slice(0, 500)
    }
    const status =
      upstream.status === 401 || upstream.status === 403
        ? 502
        : upstream.status === 429
          ? 429
          : upstream.status
    return openAIError(message, status === 0 ? 502 : status, code)
  }

  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  })
  const contentType = upstream.headers.get("content-type")
  if (contentType) headers.set("Content-Type", contentType)
  const retryAfter = upstream.headers.get("retry-after")
  if (retryAfter) headers.set("Retry-After", retryAfter)

  return new NextResponse(upstream.body, { status: upstream.status, headers })
}
