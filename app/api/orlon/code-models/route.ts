import { readUnlimitedModels } from "@/lib/admin/unlimited-store"
import { apiFetch } from "@/lib/orlon/api-client"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const FORWARD_HEADERS = [
  "authorization",
  "x-quark-device",
  "x-orlon-client",
  "x-orlon-version",
] as const

export async function GET(request: Request) {
  const rl = await checkRateLimit(
    "RATE_API",
    `code-models:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return NextResponse.json(
      { code: "rate_limited", error: "Too many requests. Try again shortly." },
      {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": "60" },
      }
    )
  }

  const headers = new Headers({ Accept: "application/json" })
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }

  let upstream: Response
  try {
    upstream = await apiFetch("/v1/code/models", {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return NextResponse.json(
      { code: "upstream_unavailable", error: "Orlon catalog is unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    )
  }

  const body = await upstream.json().catch(() => null)
  if (!upstream.ok) {
    return NextResponse.json(
      body ?? { error: "Failed to load code models." },
      { status: upstream.status, headers: { "Cache-Control": "no-store" } }
    )
  }

  const unlimited = await readUnlimitedModels().catch(() => ({
    chat: [],
    code: [],
    codeWeights: {} as Record<string, number>,
  }))
  const codeSet = new Set(unlimited.code)
  const codeWeights = unlimited.codeWeights ?? {}
  const data = Array.isArray((body as { data?: unknown })?.data)
    ? (body as { data: Record<string, unknown>[] }).data.map((item) => {
        if (!item || typeof item !== "object") return item
        const id = typeof item.id === "string" ? item.id : ""
        const weight =
          (id ? codeWeights[id] : undefined) ??
          (typeof item.usageWeight === "number" ? item.usageWeight : 1)
        return {
          ...item,
          ...(id && codeSet.has(id) ? { unlimited: true } : {}),
          usageWeight: weight,
        }
      })
    : []

  return NextResponse.json(
    { ...(typeof body === "object" && body ? body : {}), data },
    {
      status: 200,
      headers: {
        // The upstream catalog is plan-aware (`locked` per plan), so it is
        // per-account and must never be shared by a public cache.
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    }
  )
}
