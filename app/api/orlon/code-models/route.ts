import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import { readUnlimitedModels } from "@/lib/admin/unlimited-store"
import { fetchMartLLMCatalog } from "@/lib/martllm"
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

  const [unlimited, martState, liveCatalog] = await Promise.all([
    readUnlimitedModels().catch(() => ({
      chat: [] as string[],
      code: [] as string[],
      codeWeights: {} as Record<string, number>,
    })),
    readMartLLMModelState().catch(() => ({
      approved: [],
      dismissed: [] as string[],
      removed: [] as string[],
    })),
    fetchMartLLMCatalog(undefined, { force: true }).catch(() => []),
  ])

  const codeSet = new Set(unlimited.code)
  const codeWeights = unlimited.codeWeights ?? {}
  const liveByCatalogId = new Map(liveCatalog.map((e) => [e.catalogId, e]))
  const removed = new Set(martState.removed)

  const mapped = Array.isArray((body as { data?: unknown })?.data)
    ? (body as { data: Record<string, unknown>[] }).data.map((item) => {
        if (!item || typeof item !== "object") return item
        const id = typeof item.id === "string" ? item.id : ""
        const weight =
          (id ? codeWeights[id] : undefined) ??
          (typeof item.usageWeight === "number" ? item.usageWeight : 1)
        const out: Record<string, unknown> = {
          ...item,
          ...(id && codeSet.has(id) ? { unlimited: true } : {}),
          usageWeight: weight,
        }
        // Overlay live MartLLM prices onto any martllm: row upstream may list.
        if (id.startsWith("martllm:")) {
          const live = liveByCatalogId.get(id.slice("martllm:".length))
          if (live) {
            if (live.inputUsd !== undefined) out.inputUsd = live.inputUsd
            if (live.outputUsd !== undefined) out.outputUsd = live.outputUsd
            if (typeof item.context_length !== "number" && live.context)
              out.context_length = live.context
          }
        }
        return out
      })
    : []

  // Approved MartLLM models are served by the web proxy, not the Orlon
  // gateway, so they ride along on this catalog. Upstream rows win on id
  // collision; removed approvals stay hidden.
  const known = new Set(
    mapped.map((m) =>
      m && typeof m === "object" && typeof (m as { id?: unknown }).id === "string"
        ? ((m as { id: string }).id as string)
        : ""
    ).filter(Boolean)
  )
  const extra = martState.approved
    .filter((m) => !removed.has(m.id) && !known.has(m.id))
    .map((m) => {
      const live = liveByCatalogId.get(m.catalogId)
      const inputUsd = live?.inputUsd ?? m.inputUsd
      const outputUsd = live?.outputUsd ?? m.outputUsd
      return {
        id: m.id,
        object: "model",
        name: m.name,
        owned_by: "martllm",
        sourceApi: "MartLLM",
        provider: "MartLLM",
        tier: m.tier,
        unlimited: m.unlimited || codeSet.has(m.id),
        locked: false,
        context_length: live?.context ?? m.context ?? 200_000,
        capabilities: {
          vision: m.vision,
          reasoning: m.reasoning,
          tools: m.tools,
        },
        ...(m.description ? { description: m.description } : {}),
        ...(inputUsd !== undefined ? { inputUsd } : {}),
        ...(outputUsd !== undefined ? { outputUsd } : {}),
        usageWeight: codeWeights[m.id] ?? 1,
      }
    })

  const data = [...mapped, ...extra]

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
