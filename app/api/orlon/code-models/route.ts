import { fetchEnrichedGpuRouterCatalog } from "@/lib/admin/gateway-models-server"
import { readGpuRouterModelState } from "@/lib/admin/gpurouter-model-store"
import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import { readTokenRouterModelState } from "@/lib/admin/tokenrouter-model-store"
import { readUnlimitedModels } from "@/lib/admin/unlimited-store"
import { fetchMartLLMCatalog } from "@/lib/martllm"
import { fetchTokenRouterCatalog } from "@/lib/tokenrouter"
import { apiFetch } from "@/lib/orlon/api-client"
import { withinChatPrice } from "@/lib/orlon/chat-price"
import { enabledPromo, promoLimitFor, readPromoModels } from "@/lib/orlon/promo"
import {
  canonicalModelKey,
  cleanModelDisplayName,
  companyLabelForId,
  companySlugForId,
  normalizedModelNameKey,
  sanitizePublicDescription,
} from "@/lib/orlon/provider-label"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"

const PLAN_RANK: Record<string, number> = { free: 0, plus: 1, pro: 2 }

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

  const emptyGatewayState = () => ({
    approved: [],
    dismissed: [] as string[],
    removed: [] as string[],
  })
  const [unlimited, martState, gpuState, tokenState] = await Promise.all([
    readUnlimitedModels().catch(() => ({
      chat: [] as string[],
      weights: {} as Record<string, number>,
    })),
    readMartLLMModelState().catch(emptyGatewayState),
    readGpuRouterModelState().catch(emptyGatewayState),
    readTokenRouterModelState().catch(emptyGatewayState),
  ])

  const rawData = Array.isArray((body as { data?: unknown })?.data)
    ? ((body as { data: Record<string, unknown>[] }).data ?? [])
    : []
  const hasPrefix = (prefix: string) =>
    rawData.some(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        item.id.startsWith(prefix)
    )
  const needsMartCatalog = martState.approved.length > 0 || hasPrefix("martllm:")
  const needsGpuCatalog = gpuState.approved.length > 0 || hasPrefix("gpurouter:")
  const needsTokenCatalog =
    tokenState.approved.length > 0 || hasPrefix("tokenrouter:")
  const hasApprovedGateway =
    martState.approved.length > 0 ||
    gpuState.approved.length > 0 ||
    tokenState.approved.length > 0

  const refresh = new URL(request.url).searchParams.get("refresh") === "1"
  const martPromise = needsMartCatalog
    ? fetchMartLLMCatalog(undefined, { force: refresh }).catch(() => [])
    : Promise.resolve([])
  const gpuPromise = needsGpuCatalog
    ? (needsMartCatalog
        ? martPromise.then((martCatalog) =>
            fetchEnrichedGpuRouterCatalog(undefined, { force: refresh, martCatalog })
          )
        : fetchEnrichedGpuRouterCatalog(undefined, { force: refresh })
      ).catch(() => [])
    : Promise.resolve([])
  const tokenPromise = needsTokenCatalog
    ? fetchTokenRouterCatalog(undefined, { force: refresh }).catch(() => [])
    : Promise.resolve([])

  const [martCatalog, gpuCatalog, tokenCatalog, viewerPlan, promoModels] =
    await Promise.all([
    martPromise,
    gpuPromise,
    tokenPromise,
    hasApprovedGateway && headers.has("authorization")
      ? apiFetch("/v1/auth/me", {
          method: "GET",
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(4_000),
        })
          .then(async (r) => {
            if (!r.ok) return "free"
            const me = (await r.json().catch(() => null)) as {
              user?: { plan?: unknown }
            } | null
            return typeof me?.user?.plan === "string" ? me.user.plan : "free"
          })
          .catch(() => "free")
      : Promise.resolve("free"),
    readPromoModels().catch(() => ({})),
  ])

  const sharedSet = new Set(unlimited.chat)
  const sharedWeights = unlimited.weights ?? {}
  const liveGatewayMap = new Map<
    string,
    { inputUsd?: number; outputUsd?: number; cacheReadUsd?: number; context?: number }
  >()
  for (const e of martCatalog) liveGatewayMap.set(`martllm:${e.catalogId}`, e)
  for (const e of gpuCatalog) liveGatewayMap.set(`gpurouter:${e.catalogId}`, e)
  for (const e of tokenCatalog) liveGatewayMap.set(`tokenrouter:${e.catalogId}`, e)

  const removed = new Set([
    ...martState.removed,
    ...gpuState.removed,
    ...tokenState.removed,
  ])

  const mapped = rawData.length
    ? rawData
        .map((item) => {
          if (!item || typeof item !== "object") return null
          const id = typeof item.id === "string" ? item.id : ""
          const rawName = typeof item.name === "string" ? item.name : id
          const name = cleanModelDisplayName(rawName) || id
          const weight =
            (id ? sharedWeights[id] : undefined) ??
            (typeof item.usageWeight === "number" ? item.usageWeight : 1)
          const company = companyLabelForId(null, id)
          const companySlug = companySlugForId(null, id)
          const desc = sanitizePublicDescription(
            typeof item.description === "string" ? item.description : undefined
          )
          const out: Record<string, unknown> = {
            ...item,
            name,
            owned_by: id === "orlon/auto" ? "orlon" : companySlug,
            provider: id === "orlon/auto" ? "Orlon" : company,
            ...(id === "orlon/auto" ? { tier: "free" } : {}),
            ...(desc ? { description: desc } : {}),
            ...(id && sharedSet.has(id) ? { unlimited: true } : {}),
            usageWeight: weight,
          }
          const promo = enabledPromo(promoModels, id)
          if (promo) {
            out.promo = {
              name: promo.name ?? name,
              limit: promoLimitFor(promo, viewerPlan),
              windowHours: promo.windowHours,
            }
          } else {
            delete out.promo
          }
          delete out.sourceApi
          if (!desc) delete out.description
          const live = liveGatewayMap.get(id)
          if (live) {
            if (live.inputUsd !== undefined) out.inputUsd = live.inputUsd
            if (live.outputUsd !== undefined) out.outputUsd = live.outputUsd
            if (live.cacheReadUsd !== undefined) out.cacheReadUsd = live.cacheReadUsd
            if (typeof item.context_length !== "number" && live.context)
              out.context_length = live.context
          }
          return out
        })
        .filter((x): x is Record<string, unknown> => x !== null)
    : []

  // Approved gateway models (MartLLM / GPU Router / TokenRouter) are served by the web proxy,
  // so they ride along on this catalog. Canonical duplicates collapse so users
  // never see two rows (e.g. Pro locked + Free) for the same model.
  const viewerRank = PLAN_RANK[viewerPlan.toLowerCase()] ?? 0
  const extra = [
    ...martState.approved,
    ...gpuState.approved,
    ...tokenState.approved,
  ]
    .filter((m) => {
      const tier = m.tier
      if (removed.has(m.id) || tier === "off") return false
      // Orlon Code mirrors Chat: a gateway model Chat hides for price is hidden here too.
      if (m.id.startsWith("martllm:") && !withinChatPrice(m.inputUsd, m.outputUsd)) return false
      return true
    })
    .map((m): Record<string, unknown> => {
      const live = liveGatewayMap.get(m.id)
      // Chat shows the curated price saved with the model; a live list price must not
      // replace it here or Code would quote (and meter) a different number than Chat.
      const inputUsd = m.inputUsd ?? live?.inputUsd
      const outputUsd = m.outputUsd ?? live?.outputUsd
      // A cached price only follows the live catalog; an admin price override leaves cached tokens at the input price.
      const cacheReadUsd = m.priceOverride ? undefined : live?.cacheReadUsd
      const effectiveTier = m.tier
      const tierRank = PLAN_RANK[effectiveTier] ?? 0
      const company = companyLabelForId(null, m.catalogId)
      const desc = sanitizePublicDescription(m.description)
      const promo = enabledPromo(promoModels, m.id)
      return {
        id: m.id,
        object: "model",
        name: cleanModelDisplayName(m.name),
        owned_by: companySlugForId(null, m.catalogId),
        provider: company,
        tier: effectiveTier,
        unlimited: m.unlimited || sharedSet.has(m.id),
        locked: viewerRank < tierRank,
        context_length: live?.context ?? m.context ?? 200_000,
        capabilities: {
          vision: m.vision,
          reasoning: m.reasoning,
          tools: m.tools,
        },
        ...(desc ? { description: desc } : {}),
        ...(inputUsd !== undefined ? { inputUsd } : {}),
        ...(outputUsd !== undefined ? { outputUsd } : {}),
        ...(cacheReadUsd !== undefined ? { cacheReadUsd } : {}),
        usageWeight: sharedWeights[m.id] ?? m.usageWeight ?? 1,
        ...(promo
          ? {
              promo: {
                name: promo.name ?? m.name,
                limit: promoLimitFor(promo, viewerPlan),
                windowHours: promo.windowHours,
              },
            }
          : {}),
      }
    })

  // Deduplicate across proxy and approved gateway routes: unlocked beats locked,
  // then unlimited/gateway override or lower effective token cost.
  const modelScore = (row: Record<string, unknown>) => {
    const unlocked = row.locked === true ? 1 : 0
    const unlimited = row.unlimited === true ? 0 : 1
    const tier = typeof row.tier === "string" ? (PLAN_RANK[row.tier.toLowerCase()] ?? 9) : 9
    const inUsd = typeof row.inputUsd === "number" ? row.inputUsd : Number.POSITIVE_INFINITY
    const outUsd = typeof row.outputUsd === "number" ? row.outputUsd : Number.POSITIVE_INFINITY
    const weight = typeof row.usageWeight === "number" ? row.usageWeight : 1
    const cost = Number.isFinite(inUsd) && Number.isFinite(outUsd) ? (inUsd + 4 * outUsd) * weight : Number.POSITIVE_INFINITY
    const isGateway =
      typeof row.id === "string" &&
      (row.id.startsWith("martllm:") ||
        row.id.startsWith("gpurouter:") ||
        row.id.startsWith("tokenrouter:"))
        ? 0
        : 1
    return [unlocked, unlimited, tier, cost, isGateway] as const
  }
  const prefersCandidate = (candidate: Record<string, unknown>, existing: Record<string, unknown>) => {
    const a = modelScore(candidate)
    const b = modelScore(existing)
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] < b[i]
    }
    return false
  }

  const deduped: Record<string, unknown>[] = []
  const byIdKey = new Map<string, number>()
  const byNameKey = new Map<string, number>()
  for (const row of [...mapped, ...extra]) {
    const id = typeof row.id === "string" ? row.id : ""
    const name = typeof row.name === "string" ? row.name : id
    const provider = typeof row.provider === "string" ? row.provider : "Orlon"
    if (!id) continue
    if (id === "orlon/auto") {
      deduped.push(row)
      continue
    }
    const idKey = canonicalModelKey(id)
    const nameKey = normalizedModelNameKey(name, "")
    const existingIdx = byIdKey.get(idKey) ?? (nameKey ? byNameKey.get(nameKey) : undefined)
    if (existingIdx === undefined) {
      const idx = deduped.length
      deduped.push(row)
      if (idKey) byIdKey.set(idKey, idx)
      if (nameKey) byNameKey.set(nameKey, idx)
      continue
    }
    if (prefersCandidate(row, deduped[existingIdx])) {
      deduped[existingIdx] = row
    }
  }

  // Keep Auto available whenever there is a model to choose from, even when
  // upstream returns a curated list without it (or is empty but approved
  // gateway models exist). An intentionally empty catalog stays empty.
  if (deduped.length > 0 && !deduped.some((row) => row.id === "orlon/auto")) {
    const vision = deduped.some((row) => {
      const caps = row.capabilities as Record<string, unknown> | undefined
      return caps?.vision === true || row.vision === true
    })
    deduped.unshift({
      id: "orlon/auto",
      object: "model",
      name: "Orlon Auto",
      owned_by: "orlon",
      provider: "Orlon",
      tier: "free",
      description: "Picks the best approved model for the task",
      automatic: true,
      free: true,
      guestAllowed: true,
      locked: false,
      unlimited: false,
      context_length: 200_000,
      capabilities: { vision, reasoning: true, tools: true },
      usageWeight: 1,
    })
  }

  return NextResponse.json(
    { ...(typeof body === "object" && body ? body : {}), data: deduped },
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
