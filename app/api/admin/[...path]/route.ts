import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { adminPath } from "@/lib/admin/paths"
import { sameOrigin } from "@/lib/admin/request"
import { ADMIN_API_ORIGIN, adminApi, ownerApiKey } from "@/lib/admin/server"
import { apiFetch } from "@/lib/orlon/api-client"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import {
  MAX_USAGE_WEIGHT,
  MIN_USAGE_WEIGHT,
  normalizeUsageWeight,
  readUnlimitedModels,
  setChatUnlimitedList,
  setChatUnlimitedModel,
  setModelWeight,
} from "@/lib/admin/unlimited-store"
import {
  deleteGpuRouterKey,
  GPU_ROUTER_PLATFORM_KEY_NAME,
  gpuRouterKeyView,
  readGpuRouterKeyRecord,
  saveGpuRouterKey,
} from "@/lib/admin/gpu-router-key-store"
import {
  deleteMartLLMKey,
  MARTLLM_PLATFORM_KEY_NAME,
  martllmKeyView,
  readMartLLMKeyRecord,
  saveMartLLMKey,
} from "@/lib/admin/martllm-key-store"
import {
  deleteTokenRouterKey,
  TOKENROUTER_PLATFORM_KEY_NAME,
  tokenrouterKeyView,
  readTokenRouterKeyRecord,
  saveTokenRouterKey,
} from "@/lib/admin/tokenrouter-key-store"
import { pingGpuRouter } from "@/lib/gpurouter"
import { resolveGpuRouterApiKey } from "@/lib/gpurouter-server"
import {
  approveGpuRouterModel,
  dismissGpuRouterModel,
  editGpuRouterModel,
  readGpuRouterModelState,
  removeGpuRouterModel,
  setGpuRouterRemovedList,
} from "@/lib/admin/gpurouter-model-store"
import {
  approveMartLLMModel,
  dismissMartLLMModel,
  editMartLLMModel,
  readMartLLMModelState,
  removeMartLLMModel,
  setMartLLMRemovedList,
} from "@/lib/admin/martllm-model-store"
import {
  approveTokenRouterModel,
  dismissTokenRouterModel,
  editTokenRouterModel,
  readTokenRouterModelState,
  removeTokenRouterModel,
  setTokenRouterRemovedList,
} from "@/lib/admin/tokenrouter-model-store"
import type { GatewayApprovedModel, GatewayModelState } from "@/lib/admin/gateway-model-store"
import { fetchEnrichedGpuRouterCatalog } from "@/lib/admin/gateway-models-server"
import { fetchMartLLMCatalog, pingMartLLM } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { fetchTokenRouterCatalog, pingTokenRouter } from "@/lib/tokenrouter"
import { resolveTokenRouterApiKey } from "@/lib/tokenrouter-server"
import { invalidateOrlonCatalog } from "@/lib/orlon/catalog"
import { invalidatePromoCache } from "@/lib/orlon/promo"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const MAX_BODY = 1_000_000
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"])
const GPU_ROUTER_CHECK_MODEL = "openai/gpt-4.1-mini"
const MARTLLM_CHECK_MODEL = "google/gemini-3.1-flash-lite"
const TOKENROUTER_CHECK_MODEL = "openai/gpt-4.1-mini"

type PlatformKeyView = {
  name: string
  label: string
  use: string
  source: "dashboard" | "cloudflare" | "missing"
  lastFour: string | null
  changedAt: number | null
  unreadable: boolean
}

function parseBodyJson(body: string | undefined): Record<string, unknown> {
  if (!body) return {}
  try {
    const parsed = JSON.parse(body) as unknown
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

/**
 * GPU Router is not known to the upstream console's platform-keys list, so
 * its row (and its save/delete/check) is handled here against the local
 * encrypted store. Every other key keeps proxying upstream unchanged.
 */
async function handleGpuRouterPlatformKey(
  request: NextRequest,
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  const isList = path === "/platform-keys"
  const isCheck = path === "/platform-keys/check"
  if (!isList && !isCheck) return null

  // GET /platform-keys proxies upstream and merges this key into the list
  // (see appendGpuRouterKeyToList); only writes/checks for this one key are
  // handled locally here.
  if (method === "GET") return null

  if (method === "POST" && isList) {
    const payload = parseBodyJson(body)
    if (payload.name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const value = typeof payload.value === "string" ? payload.value : ""
    if (!value.trim()) {
      return authJson({ error: "Paste the GPU Router key first." }, 400)
    }
    try {
      const record = await saveGpuRouterKey(value)
      return authJson(
        {
          ok: true,
          name: GPU_ROUTER_PLATFORM_KEY_NAME,
          source: "dashboard",
          lastFour: record.lastFour,
          changedAt: record.changedAt,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t save that key. Try again.",
        },
        400
      )
    }
  }

  if (method === "DELETE" && isList) {
    const name = request.nextUrl.searchParams.get("name")
    if (name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const existed = await deleteGpuRouterKey().catch(() => false)
    return authJson(
      { ok: true, name: GPU_ROUTER_PLATFORM_KEY_NAME, removed: existed },
      200
    )
  }

  if (method === "POST" && isCheck) {
    const payload = parseBodyJson(body)
    if (payload.name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const candidate = typeof payload.value === "string" ? payload.value.trim() : ""
    const key = candidate || (await resolveGpuRouterApiKey())
    if (!key) {
      return authJson(
        {
          ok: false,
          detail:
            "No GPU Router key is set. Add one here, or set GPU_ROUTER_API_KEY on the server.",
        },
        200
      )
    }
    try {
      const { text, model } = await pingGpuRouter(GPU_ROUTER_CHECK_MODEL, key)
      void text
      return authJson(
        {
          ok: true,
          detail: `This key works — GPU Router answered with ${model}.`,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          ok: false,
          detail:
            error instanceof Error
              ? error.message
              : "GPU Router didn’t answer. Check the key and try again.",
        },
        200
      )
    }
  }

  return null
}

/**
 * MartLLM is not known to the upstream console either, so its platform key
 * gets the same local handling as GPU Router (see above).
 */
async function handleMartLLMPlatformKey(
  request: NextRequest,
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  const isList = path === "/platform-keys"
  const isCheck = path === "/platform-keys/check"
  if (!isList && !isCheck) return null
  if (method === "GET") return null

  if (method === "POST" && isList) {
    const payload = parseBodyJson(body)
    if (payload.name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const value = typeof payload.value === "string" ? payload.value : ""
    if (!value.trim()) {
      return authJson({ error: "Paste the MartLLM key first." }, 400)
    }
    try {
      const record = await saveMartLLMKey(value)
      return authJson(
        {
          ok: true,
          name: MARTLLM_PLATFORM_KEY_NAME,
          source: "dashboard",
          lastFour: record.lastFour,
          changedAt: record.changedAt,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t save that key. Try again.",
        },
        400
      )
    }
  }

  if (method === "DELETE" && isList) {
    const name = request.nextUrl.searchParams.get("name")
    if (name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const existed = await deleteMartLLMKey().catch(() => false)
    return authJson(
      { ok: true, name: MARTLLM_PLATFORM_KEY_NAME, removed: existed },
      200
    )
  }

  if (method === "POST" && isCheck) {
    const payload = parseBodyJson(body)
    if (payload.name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const candidate = typeof payload.value === "string" ? payload.value.trim() : ""
    const key = candidate || (await resolveMartLLMApiKey())
    if (!key) {
      return authJson(
        {
          ok: false,
          detail:
            "No MartLLM key is set. Add one here, or set MARTLLM_API_KEY on the server.",
        },
        200
      )
    }
    try {
      const { text, model } = await pingMartLLM(MARTLLM_CHECK_MODEL, key)
      void text
      return authJson(
        {
          ok: true,
          detail: `This key works — MartLLM answered with ${model}.`,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          ok: false,
          detail:
            error instanceof Error
              ? error.message
              : "MartLLM didn’t answer. Check the key and try again.",
        },
        200
      )
    }
  }

  return null
}

/**
 * TokenRouter is not known to the upstream console either, so its platform
 * key gets the same local handling as GPU Router and MartLLM (see above).
 */
async function handleTokenRouterPlatformKey(
  request: NextRequest,
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  const isList = path === "/platform-keys"
  const isCheck = path === "/platform-keys/check"
  if (!isList && !isCheck) return null
  if (method === "GET") return null

  if (method === "POST" && isList) {
    const payload = parseBodyJson(body)
    if (payload.name !== TOKENROUTER_PLATFORM_KEY_NAME) return null
    const value = typeof payload.value === "string" ? payload.value : ""
    if (!value.trim()) {
      return authJson({ error: "Paste the TokenRouter key first." }, 400)
    }
    try {
      const record = await saveTokenRouterKey(value)
      return authJson(
        {
          ok: true,
          name: TOKENROUTER_PLATFORM_KEY_NAME,
          source: "dashboard",
          lastFour: record.lastFour,
          changedAt: record.changedAt,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t save that key. Try again.",
        },
        400
      )
    }
  }

  if (method === "DELETE" && isList) {
    const name = request.nextUrl.searchParams.get("name")
    if (name !== TOKENROUTER_PLATFORM_KEY_NAME) return null
    const existed = await deleteTokenRouterKey().catch(() => false)
    return authJson(
      { ok: true, name: TOKENROUTER_PLATFORM_KEY_NAME, removed: existed },
      200
    )
  }

  if (method === "POST" && isCheck) {
    const payload = parseBodyJson(body)
    if (payload.name !== TOKENROUTER_PLATFORM_KEY_NAME) return null
    const candidate = typeof payload.value === "string" ? payload.value.trim() : ""
    const key = candidate || (await resolveTokenRouterApiKey())
    if (!key) {
      return authJson(
        {
          ok: false,
          detail:
            "No TokenRouter key is set. Add one here, or set TOKENROUTER_API_KEY on the server.",
        },
        200
      )
    }
    try {
      const { text, model } = await pingTokenRouter(TOKENROUTER_CHECK_MODEL, key)
      void text
      return authJson(
        {
          ok: true,
          detail: `This key works — TokenRouter answered with ${model}.`,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          ok: false,
          detail:
            error instanceof Error
              ? error.message
              : "TokenRouter didn’t answer. Check the key and try again.",
        },
        200
      )
    }
  }

  return null
}

const GATEWAY_TIERS = new Set(["free", "plus", "pro", "off"])

type GatewayCatalogItem = {
  catalogId: string
  name: string
  context?: number
  inputUsd?: number
  outputUsd?: number
  vision: boolean
  reasoning: boolean
  tools: boolean
  created?: number
}

type GatewayDefinition = {
  prefix: "martllm:" | "gpurouter:" | "tokenrouter:"
  providerName: "MartLLM" | "GPU Router" | "TokenRouter"
  sourceApi: "via MartLLM" | "via GPU Router" | "via TokenRouter"
  readState: () => Promise<GatewayModelState>
  approveModel: (model: GatewayApprovedModel) => Promise<GatewayModelState>
  dismissModel: (id: string) => Promise<GatewayModelState>
  editModel: (id: string, patch: Partial<GatewayApprovedModel>) => Promise<GatewayModelState>
  removeModel: (id: string) => Promise<GatewayModelState>
  setRemovedList: (ids: string[]) => Promise<GatewayModelState>
  fetchCatalog: (opts?: { force?: boolean; martCatalog?: GatewayCatalogItem[] }) => Promise<GatewayCatalogItem[]>
}

const GATEWAY_DEFS: GatewayDefinition[] = [
  {
    prefix: "martllm:",
    providerName: "MartLLM",
    sourceApi: "via MartLLM",
    readState: readMartLLMModelState,
    approveModel: approveMartLLMModel,
    dismissModel: dismissMartLLMModel,
    editModel: editMartLLMModel,
    removeModel: removeMartLLMModel,
    setRemovedList: setMartLLMRemovedList,
    fetchCatalog: async (opts) =>
      fetchMartLLMCatalog(
        await resolveMartLLMApiKey().catch(() => undefined),
        { force: opts?.force }
      ),
  },
  {
    prefix: "gpurouter:",
    providerName: "GPU Router",
    sourceApi: "via GPU Router",
    readState: readGpuRouterModelState,
    approveModel: approveGpuRouterModel,
    dismissModel: dismissGpuRouterModel,
    editModel: editGpuRouterModel,
    removeModel: removeGpuRouterModel,
    setRemovedList: setGpuRouterRemovedList,
    fetchCatalog: async (opts) =>
      fetchEnrichedGpuRouterCatalog(
        await resolveGpuRouterApiKey().catch(() => undefined),
        { force: opts?.force, martCatalog: opts?.martCatalog }
      ),
  },
  {
    prefix: "tokenrouter:",
    providerName: "TokenRouter",
    sourceApi: "via TokenRouter",
    readState: readTokenRouterModelState,
    approveModel: approveTokenRouterModel,
    dismissModel: dismissTokenRouterModel,
    editModel: editTokenRouterModel,
    removeModel: removeTokenRouterModel,
    setRemovedList: setTokenRouterRemovedList,
    fetchCatalog: async (opts) =>
      fetchTokenRouterCatalog(
        await resolveTokenRouterApiKey().catch(() => undefined),
        { force: opts?.force }
      ),
  },
]

function gatewayForId(id: string): GatewayDefinition | null {
  return GATEWAY_DEFS.find((g) => id.startsWith(g.prefix)) ?? null
}

/**
 * MartLLM, GPU Router and TokenRouter models are curated manually in Admin →
 * Models. The upstream console does not know `martllm:`, `gpurouter:` or
 * `tokenrouter:` ids, so approve/dismiss/edit/tier/remove for those ids are
 * handled locally.
 */
async function handleGatewayModelAction(
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  if (method !== "POST") return null
  if (
    path !== "/models/approve" &&
    path !== "/models/dismiss" &&
    path !== "/models/edit" &&
    path !== "/models/tier" &&
    path !== "/models/remove" &&
    path !== "/code/models"
  ) {
    return null
  }
  const payload = parseBodyJson(body)
  const id = typeof payload.id === "string" ? payload.id.trim() : ""
  const gateway = gatewayForId(id)
  if (!gateway) return null

  try {
    if (path === "/models/dismiss") {
      await gateway.dismissModel(id)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    // `/code/models` and `/models/tier` are the same shared curation: Chat and
    // Orlon Code always mirror tier, unlimited, multiplier and promo.
    if (path === "/code/models" || path === "/models/tier") {
      const state = await gateway.readState()
      const existing = state.approved.find((m) => m.id === id)
      const tier =
        payload.tier === undefined
          ? existing?.tier ?? "free"
          : typeof payload.tier === "string" && GATEWAY_TIERS.has(payload.tier)
            ? payload.tier
            : null
      if (!tier) {
        return authJson({ error: "Pick Free, Plus, Pro or Off." }, 400)
      }
      const patch: Partial<GatewayApprovedModel> = { tier }
      if (typeof payload.unlimited === "boolean") {
        patch.unlimited = payload.unlimited
      }
      if (payload.usageWeight !== undefined) {
        const w = normalizeUsageWeight(payload.usageWeight)
        if (w === null) {
          return authJson(
            {
              error: `Usage weight must be between ${MIN_USAGE_WEIGHT}x and ${MAX_USAGE_WEIGHT}x.`,
            },
            400
          )
        }
        patch.usageWeight = w
      }
      const updated = await gateway.editModel(id, patch)
      const savedModel = updated.approved.find((m) => m.id === id)
      // Promotional usage lives in the proxy's registry config keyed by model
      // id. Gateway models share that config even though their tiers live in
      // this app's own gateway state.
      let promo: unknown
      if (payload.promo !== undefined) {
        try {
          const saved = await adminApi<{ promo?: unknown }>(
            ownerApiKey(),
            "/promo/models",
            { method: "POST", body: { id, promo: payload.promo } }
          )
          promo = saved?.promo ?? null
          invalidatePromoCache()
        } catch (error) {
          return authJson(
            {
              error:
                error instanceof Error
                  ? error.message
                  : "Could not save promotional usage.",
            },
            400
          )
        }
      }
      invalidateOrlonCatalog()
      return authJson(
        {
          ok: true,
          id,
          tier,
          unlimited: savedModel?.unlimited ?? false,
          usageWeight: savedModel?.usageWeight ?? 1,
          ...(payload.promo !== undefined ? { promo } : {}),
        },
        200
      )
    }

    if (path === "/models/remove") {
      await gateway.removeModel(id)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    if (path === "/models/edit") {
      const state = await gateway.readState()
      const existing = state.approved.find((m) => m.id === id)
      const patch: Partial<GatewayApprovedModel> = {}
      if (typeof payload.name === "string" && payload.name.trim()) {
        patch.name = payload.name.trim()
      }
      if (typeof payload.description === "string") {
        patch.description = payload.description.trim() || undefined
      }
      if (typeof payload.vision === "boolean") patch.vision = payload.vision
      if (typeof payload.reasoning === "boolean") {
        patch.reasoning = payload.reasoning
      }
      const input = typeof payload.in === "number" ? payload.in : NaN
      const output = typeof payload.out === "number" ? payload.out : NaN
      let priceChanged = false
      if (Number.isFinite(input) && input >= 0) {
        const nextIn = Math.round(input * 1_000_000 * 1e6) / 1e6
        if (
          existing?.inputUsd === undefined ||
          Math.abs(nextIn - existing.inputUsd) > 1e-6
        ) {
          patch.inputUsd = nextIn
          priceChanged = true
        }
      }
      if (Number.isFinite(output) && output >= 0) {
        const nextOut = Math.round(output * 1_000_000 * 1e6) / 1e6
        if (
          existing?.outputUsd === undefined ||
          Math.abs(nextOut - existing.outputUsd) > 1e-6
        ) {
          patch.outputUsd = nextOut
          priceChanged = true
        }
      }
      if (priceChanged) {
        patch.priceOverride = true
      }
      await gateway.editModel(id, patch)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    // /models/approve — { id, tier, unlimited, usageWeight?, in?, out? }
    const catalogId = id.slice(gateway.prefix.length)
    const [existingState, entries] = await Promise.all([
      gateway.readState(),
      gateway.fetchCatalog().catch(() => []),
    ])
    const existing = existingState.approved.find((m) => m.id === id)
    const found = entries.find((e) => e.catalogId === catalogId)
    const requestedTier =
      typeof payload.tier === "string" && GATEWAY_TIERS.has(payload.tier)
        ? payload.tier
        : "free"
    const tier = requestedTier
    const weight =
      payload.usageWeight !== undefined
        ? normalizeUsageWeight(payload.usageWeight)
        : null
    const overrideIn =
      typeof payload.in === "number" ||
      (typeof payload.in === "string" && payload.in.trim() !== "")
        ? Number(payload.in)
        : NaN
    const overrideOut =
      typeof payload.out === "number" ||
      (typeof payload.out === "string" && payload.out.trim() !== "")
        ? Number(payload.out)
        : NaN
    const hasCustomIn = Number.isFinite(overrideIn) && overrideIn >= 0
    const hasCustomOut = Number.isFinite(overrideOut) && overrideOut >= 0
    const inputUsd = hasCustomIn
      ? Math.round(overrideIn * 1_000_000 * 1e6) / 1e6
      : (existing?.inputUsd ?? found?.inputUsd)
    const outputUsd = hasCustomOut
      ? Math.round(overrideOut * 1_000_000 * 1e6) / 1e6
      : (existing?.outputUsd ?? found?.outputUsd)

    const priceChanged =
      existing?.priceOverride === true ||
      (hasCustomIn &&
        (found?.inputUsd === undefined ||
          Math.abs((inputUsd ?? 0) - found.inputUsd) > 1e-6)) ||
      (hasCustomOut &&
        (found?.outputUsd === undefined ||
          Math.abs((outputUsd ?? 0) - found.outputUsd) > 1e-6))

    await gateway.approveModel({
      id,
      catalogId,
      name: existing?.name ?? found?.name ?? catalogId.split("/").pop() ?? catalogId,
      tier,
      unlimited: payload.unlimited === true,
      ...(weight !== null && weight !== 1 ? { usageWeight: weight } : {}),
      vision: existing?.vision ?? found?.vision ?? false,
      reasoning: existing?.reasoning ?? found?.reasoning ?? false,
      tools: existing?.tools ?? found?.tools ?? true,
      context: existing?.context ?? found?.context,
      inputUsd,
      outputUsd,
      ...(priceChanged ? { priceOverride: true } : {}),
      ...(existing?.description ? { description: existing.description } : {}),
    })
    invalidateOrlonCatalog()
    return authJson({ ok: true, id, tier: requestedTier }, 200)
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Couldn’t save that model. Try again.",
      },
      400
    )
  }
}

/**
 * Merges live MartLLM, GPU Router and TokenRouter catalog entries (minus
 * approved/dismissed ids) into the upstream pending list so the owner can
 * inspect prices and approve from any provider in Admin → Models.
 */
async function mergeGatewayPendingIntoNewModels(
  text: string,
  refresh = false
): Promise<string> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const models: Array<Record<string, unknown>> = Array.isArray(parsed.models)
      ? (parsed.models as Array<Record<string, unknown>>).map((m) => {
          const id = typeof m?.id === "string" ? m.id : ""
          const provider = typeof m?.provider === "string" ? m.provider : undefined
          return {
            ...m,
            provider: provider || "openrouter",
            sourceApi:
              typeof m?.sourceApi === "string"
                ? m.sourceApi
                : sourceApiOfAdmin(id, provider || "openrouter"),
          }
        })
      : []
    const known = new Set(
      models
        .map((m) => (typeof m?.id === "string" ? m.id : ""))
        .filter(Boolean)
    )

    const emptyState = (): GatewayModelState => ({
      approved: [],
      dismissed: [],
      removed: [],
    })
    const gatewayErrors: string[] = []
    const [martState, gpuState, tokenState, martEntries] = await Promise.all([
      GATEWAY_DEFS[0].readState().catch(emptyState),
      GATEWAY_DEFS[1].readState().catch(emptyState),
      GATEWAY_DEFS[2].readState().catch(emptyState),
      GATEWAY_DEFS[0]
        .fetchCatalog({ force: refresh })
        .catch((err) => {
          gatewayErrors.push(
            `MartLLM: ${err instanceof Error ? err.message : "catalog unavailable"}`
          )
          return [] as GatewayCatalogItem[]
        }),
    ])
    const gpuEntries = await GATEWAY_DEFS[1]
      .fetchCatalog({ force: refresh, martCatalog: martEntries })
      .catch((err) => {
        gatewayErrors.push(
          `GPU Router: ${err instanceof Error ? err.message : "catalog unavailable"}`
        )
        return [] as GatewayCatalogItem[]
      })
    const tokenEntries = await GATEWAY_DEFS[2]
      .fetchCatalog({ force: refresh })
      .catch((err) => {
        gatewayErrors.push(
          `TokenRouter: ${err instanceof Error ? err.message : "catalog unavailable"}`
        )
        return [] as GatewayCatalogItem[]
      })

    const states = [martState, gpuState, tokenState]
    const catalogs = [martEntries, gpuEntries, tokenEntries]
    const pending: Array<Record<string, unknown>> = []

    GATEWAY_DEFS.forEach((gateway, idx) => {
      const state = states[idx]
      const entries = catalogs[idx]
      const hidden = new Set([
        ...state.dismissed,
        ...state.approved.map((m) => m.id),
      ])
      for (const e of entries) {
        const id = `${gateway.prefix}${e.catalogId}`
        if (known.has(id) || hidden.has(id)) continue
        known.add(id)
        pending.push({
          id,
          name: e.name,
          provider: gateway.providerName,
          sourceApi: gateway.sourceApi,
          vision: e.vision,
          reasoning: e.reasoning,
          tools: e.tools,
          created: e.created,
          context: e.context,
          in: e.inputUsd !== undefined ? e.inputUsd / 1_000_000 : undefined,
          out: e.outputUsd !== undefined ? e.outputUsd / 1_000_000 : undefined,
          inputUsd: e.inputUsd,
          outputUsd: e.outputUsd,
        })
      }
    })

    if (
      pending.length === 0 &&
      gatewayErrors.length === 0 &&
      models.length === (Array.isArray(parsed.models) ? parsed.models.length : 0)
    ) {
      parsed.models = models
      return JSON.stringify(parsed)
    }
    parsed.models = [...models, ...pending]
    if (gatewayErrors.length > 0) parsed.gatewayErrors = gatewayErrors
    return JSON.stringify(parsed)
  } catch {
    return text
  }
}

const DIRECT_PROVIDER_LABELS: Record<string, string> = {
  cloudflare: "via Cloudflare",
  refuseless: "via Refuseless",
  groq: "via Groq",
  cerebras: "via Cerebras",
  gemini: "via Gemini",
  mistral: "via Mistral",
  sambanova: "via SambaNova",
  nim: "via NVIDIA NIM",
  huggingface: "via Hugging Face",
  github: "via GitHub Models",
  openrouter: "via OpenRouter",
}

/** Which API serves a model, for pills in the admin menu + model adder. */
function sourceApiOfAdmin(id: string, provider?: string): string {
  if (id.startsWith("martllm:")) return "via MartLLM"
  if (id.startsWith("gpurouter:")) return "via GPU Router"
  if (id.startsWith("tokenrouter:")) return "via TokenRouter"
  const norm = provider?.trim().toLowerCase()
  if (norm && DIRECT_PROVIDER_LABELS[norm]) return DIRECT_PROVIDER_LABELS[norm]
  const idVendor = id.includes("/") ? id.split("/")[0].toLowerCase() : ""
  if (norm && norm === idVendor) return "via OpenRouter"
  return provider ? `via ${provider}` : "via OpenRouter"
}

function approvedGatewayAdminModel(
  m: GatewayApprovedModel,
  gateway: GatewayDefinition,
  live?: { inputUsd?: number; outputUsd?: number; context?: number }
) {
  const inputUsd =
    m.priceOverride && m.inputUsd !== undefined
      ? m.inputUsd
      : (live?.inputUsd ?? m.inputUsd)
  const outputUsd =
    m.priceOverride && m.outputUsd !== undefined
      ? m.outputUsd
      : (live?.outputUsd ?? m.outputUsd)
  return {
    id: m.id,
    name: m.name,
    provider: gateway.providerName,
    sourceApi: gateway.sourceApi,
    description: m.description,
    vision: m.vision,
    reasoning: m.reasoning,
    unlimited: m.unlimited,
    usageWeight: m.usageWeight ?? 1,
    defaultTier: m.tier,
    context: live?.context ?? m.context,
    in: inputUsd !== undefined ? inputUsd / 1_000_000 : undefined,
    out: outputUsd !== undefined ? outputUsd / 1_000_000 : undefined,
    inputUsd,
    outputUsd,
    priceOverride: m.priceOverride === true,
    added: true,
  }
}

async function appendGpuRouterKeyToList(
  text: string
): Promise<{ text: string; appended: boolean }> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const keys = Array.isArray(parsed.keys)
      ? (parsed.keys as PlatformKeyView[])
      : []
    if (keys.some((k) => k?.name === GPU_ROUTER_PLATFORM_KEY_NAME)) {
      return { text, appended: false }
    }
    const record = await readGpuRouterKeyRecord({ fresh: true }).catch(() => null)
    const view = await gpuRouterKeyView(record)
    parsed.keys = [...keys, view]
    return { text: JSON.stringify(parsed), appended: true }
  } catch {
    return { text, appended: false }
  }
}

async function appendMartLLMKeyToList(
  text: string
): Promise<{ text: string; appended: boolean }> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const keys = Array.isArray(parsed.keys)
      ? (parsed.keys as PlatformKeyView[])
      : []
    if (keys.some((k) => k?.name === MARTLLM_PLATFORM_KEY_NAME)) {
      return { text, appended: false }
    }
    const record = await readMartLLMKeyRecord({ fresh: true }).catch(() => null)
    const view = await martllmKeyView(record)
    parsed.keys = [...keys, view]
    return { text: JSON.stringify(parsed), appended: true }
  } catch {
    return { text, appended: false }
  }
}

async function appendTokenRouterKeyToList(
  text: string
): Promise<{ text: string; appended: boolean }> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const keys = Array.isArray(parsed.keys)
      ? (parsed.keys as PlatformKeyView[])
      : []
    if (keys.some((k) => k?.name === TOKENROUTER_PLATFORM_KEY_NAME)) {
      return { text, appended: false }
    }
    const record = await readTokenRouterKeyRecord({ fresh: true }).catch(
      () => null
    )
    const view = await tokenrouterKeyView(record)
    parsed.keys = [...keys, view]
    return { text: JSON.stringify(parsed), appended: true }
  } catch {
    return { text, appended: false }
  }
}

async function forward(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> }
) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }

  const method = request.method.toUpperCase()
  if (!METHODS.has(method)) {
    return authJson({ error: "Method not allowed." }, 405)
  }
  if (method !== "GET" && !sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }

  const segments = (await context.params).path ?? []
  const path = adminPath(segments)
  if (!path) {
    return authJson({ error: "Not found." }, 404)
  }

  if (!canUseAdminApi(gate, method, path)) {
    return authJson(
      { error: "You don’t have access to that part of the console." },
      403
    )
  }

  // Writes are the operations that can suspend people, change pricing or
  // pause the platform. A session older than ten minutes confirms TOTP again.
  if (method !== "GET" && !isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  let body: string | undefined
  let auditExtra: Record<string, unknown> | undefined
  if (method !== "GET" && method !== "DELETE") {
    body = await request.text()
    if (body.length > MAX_BODY) {
      return authJson({ error: "That request is too large." }, 413)
    }
    if (path === "/code/models" && body) {
      try {
        const parsed = JSON.parse(body) as Record<string, unknown>
        if (parsed.usageWeight !== undefined) {
          const w = normalizeUsageWeight(parsed.usageWeight)
          if (w === null) {
            return authJson(
              {
                error: `Usage weight must be between ${MIN_USAGE_WEIGHT}x and ${MAX_USAGE_WEIGHT}x.`,
              },
              400
            )
          }
          parsed.usageWeight = w
          body = JSON.stringify(parsed)
        }
        auditExtra = {
          ...(typeof parsed.id === "string" ? { modelId: parsed.id } : {}),
          ...(typeof parsed.tier === "string" ? { tier: parsed.tier } : {}),
          ...(typeof parsed.unlimited === "boolean"
            ? { unlimited: parsed.unlimited }
            : {}),
          ...(parsed.usageWeight !== undefined
            ? { usageWeight: parsed.usageWeight }
            : {}),
        }
      } catch {
        /* let upstream handle malformed JSON */
      }
    }
  }

  // GPU Router, MartLLM and TokenRouter platform keys are stored locally (the
  // upstream console does not know these providers). Their check/save/delete
  // never leave this server; the audit trail below still records the write.
  const localHandlers = [
    { run: handleGpuRouterPlatformKey, label: "gpu-router-platform-key" },
    { run: handleMartLLMPlatformKey, label: "martllm-platform-key" },
    { run: handleTokenRouterPlatformKey, label: "tokenrouter-platform-key" },
    {
      run: (_req: NextRequest, m: string, p: string, b: string | undefined) =>
        handleGatewayModelAction(m, p, b),
      label: "gateway-model",
    },
  ]
  for (const handler of localHandlers) {
    const local = await handler.run(request, method, path, body)
    if (local) {
      if (method !== "GET") {
        await appendAudit({
          actorId: String(gate.user.created),
          actorUsername: gate.user.username,
          action: "api.write.finished",
          target: path,
          detail: {
            method,
            status: local.status,
            local: handler.label,
          },
        }).catch(() => undefined)
      }
      return local
    }
  }

  let serverKey: string
  try {
    serverKey = ownerApiKey()
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "The owner API is not configured.",
      },
      503
    )
  }

  if (method !== "GET") {
    try {
      await appendAudit({
        actorId: String(gate.user.created),
        actorUsername: gate.user.username,
        action: "api.write.started",
        target: path,
        detail: { method },
      })
    } catch {
      return authJson(
        { error: "The security log is unavailable. Try again shortly." },
        503
      )
    }
  }

  let upstream: Response
  try {
    const reqInit: RequestInit = {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${serverKey}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }
    const targetPath = `/v1/console${path}${request.nextUrl.search}`
    upstream = process.env.ORLON_ADMIN_API_ORIGIN
      ? await fetch(`${ADMIN_API_ORIGIN}${targetPath}`, reqInit)
      : await apiFetch(targetPath, reqInit)
  } catch {
    if (method !== "GET") {
      await appendAudit({
        actorId: String(gate.user.created),
        actorUsername: gate.user.username,
        action: "api.write.failed",
        target: path,
        detail: { method, reason: "unreachable" },
      }).catch(() => undefined)
    }
    if (method === "GET" && path === "/platform-keys") {
      const [gpuRecord, martRecord, tokenRecord] = await Promise.all([
        readGpuRouterKeyRecord({ fresh: true }).catch(() => null),
        readMartLLMKeyRecord({ fresh: true }).catch(() => null),
        readTokenRouterKeyRecord({ fresh: true }).catch(() => null),
      ])
      const [gpuView, martView, tokenView] = await Promise.all([
        gpuRouterKeyView(gpuRecord),
        martllmKeyView(martRecord),
        tokenrouterKeyView(tokenRecord),
      ])
      return authJson(
        {
          keys: [gpuView, martView, tokenView],
          refreshSeconds: 30,
          degraded: true,
        },
        200
      )
    }
    return authJson(
      { error: "The admin API can’t be reached right now. Try again." },
      503
    )
  }

  let text = await upstream.text()

  if (upstream.ok && method === "GET" && path === "/platform-keys") {
    text = (await appendGpuRouterKeyToList(text)).text
    text = (await appendMartLLMKeyToList(text)).text
    text = (await appendTokenRouterKeyToList(text)).text
  }

  if (upstream.ok && method === "GET" && path === "/models/new") {
    const refresh = request.nextUrl.searchParams.get("refresh") === "1"
    text = await mergeGatewayPendingIntoNewModels(text, refresh)
  }

  if (upstream.ok) {
    if (method === "GET" && (path === "/config" || path === "/code/models")) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>
        const rawModels = Array.isArray(parsed.models)
          ? (parsed.models as Array<Record<string, unknown>>)
          : []
        const [store, martState, gpuState, tokenState] = await Promise.all([
          readUnlimitedModels().catch(() => ({
            chat: [] as string[],
            weights: {} as Record<string, number>,
          })),
          GATEWAY_DEFS[0].readState().catch(() => ({
            approved: [] as GatewayApprovedModel[],
            dismissed: [] as string[],
            removed: [] as string[],
          })),
          GATEWAY_DEFS[1].readState().catch(() => ({
            approved: [] as GatewayApprovedModel[],
            dismissed: [] as string[],
            removed: [] as string[],
          })),
          GATEWAY_DEFS[2].readState().catch(() => ({
            approved: [] as GatewayApprovedModel[],
            dismissed: [] as string[],
            removed: [] as string[],
          })),
        ])
        const states = [martState, gpuState, tokenState]
        const needsCatalog = GATEWAY_DEFS.map(
          (g, idx) =>
            states[idx].approved.length > 0 ||
            rawModels.some(
              (m) => typeof m?.id === "string" && m.id.startsWith(g.prefix)
            )
        )
        const refresh = request.nextUrl.searchParams.get("refresh") === "1"
        const martPromise = needsCatalog[0]
          ? GATEWAY_DEFS[0].fetchCatalog({ force: refresh }).catch(() => [])
          : Promise.resolve([])
        const gpuPromise = needsCatalog[1]
          ? (needsCatalog[0]
              ? martPromise.then((martCatalog) =>
                  GATEWAY_DEFS[1].fetchCatalog({ force: refresh, martCatalog })
                )
              : GATEWAY_DEFS[1].fetchCatalog({ force: refresh })
            ).catch(() => [])
          : Promise.resolve([])
        const tokenPromise = needsCatalog[2]
          ? GATEWAY_DEFS[2].fetchCatalog({ force: refresh }).catch(() => [])
          : Promise.resolve([])
        const [martLive, gpuLive, tokenLive] = await Promise.all([
          martPromise,
          gpuPromise,
          tokenPromise,
        ])

        const liveById = new Map<string, GatewayCatalogItem>()
        for (const e of martLive) liveById.set(`martllm:${e.catalogId}`, e)
        for (const e of gpuLive) liveById.set(`gpurouter:${e.catalogId}`, e)
        for (const e of tokenLive)
          liveById.set(`tokenrouter:${e.catalogId}`, e)

        const overlayRow = (
          m: Record<string, unknown>,
          extraFields: Record<string, unknown>
        ) => {
          const id = typeof m?.id === "string" ? m.id : ""
          const provider =
            typeof m?.provider === "string" ? m.provider : undefined
          const out: Record<string, unknown> = {
            ...m,
            ...extraFields,
            sourceApi:
              typeof m?.sourceApi === "string"
                ? m.sourceApi
                : sourceApiOfAdmin(id, provider),
            ...(provider
              ? {}
              : {
                  provider: id.startsWith("martllm:")
                    ? "MartLLM"
                    : id.startsWith("gpurouter:")
                      ? "GPU Router"
                      : id.startsWith("tokenrouter:")
                        ? "TokenRouter"
                        : id.split("/")[0] || undefined,
                }),
          }
          const live = liveById.get(id)
          if (live && m?.priceOverride !== true) {
            if (live.inputUsd !== undefined) {
              out.in = live.inputUsd / 1_000_000
              out.inputUsd = live.inputUsd
            }
            if (live.outputUsd !== undefined) {
              out.out = live.outputUsd / 1_000_000
              out.outputUsd = live.outputUsd
            }
            if (typeof m.context !== "number" && live.context) {
              out.context = live.context
            }
          }
          return out
        }

        const isGatewayId = (id: string) =>
          id.startsWith("martllm:") ||
          id.startsWith("gpurouter:") ||
          id.startsWith("tokenrouter:")
        const localUnlimited = store.chat.filter((id) => !isGatewayId(id))
        const storeWeights = store.weights ?? {}
        const promoModels =
          parsed.promoModels &&
          typeof parsed.promoModels === "object" &&
          !Array.isArray(parsed.promoModels)
            ? (parsed.promoModels as Record<string, unknown>)
            : {}

        if (path === "/config") {
          const cfg =
            parsed.config && typeof parsed.config === "object"
              ? (parsed.config as Record<string, unknown>)
              : {}
          const removedExisting = Array.isArray(cfg.removed)
            ? (cfg.removed as unknown[]).filter(
                (x): x is string => typeof x === "string"
              )
            : []
          const cfgPromo =
            cfg.promoModels &&
            typeof cfg.promoModels === "object" &&
            !Array.isArray(cfg.promoModels)
              ? (cfg.promoModels as Record<string, unknown>)
              : promoModels
          parsed.config = {
            ...cfg,
            unlimited: localUnlimited,
            removed: [
              ...new Set([
                ...removedExisting,
                ...martState.removed,
                ...gpuState.removed,
                ...tokenState.removed,
              ]),
            ],
          }
          parsed.chatWeights = storeWeights
          const stampedModels = rawModels.map((m) => {
            const id = typeof m?.id === "string" ? m.id : ""
            return overlayRow(m, {
              usageWeight:
                (id ? storeWeights[id] : undefined) ??
                normalizeUsageWeight(m.usageWeight) ??
                1,
              promo: (id ? cfgPromo[id] : undefined) ?? null,
            })
          })
          const knownIds = new Set(
            stampedModels
              .map((m) => (typeof m.id === "string" ? m.id : ""))
              .filter(Boolean)
          )
          const extra = GATEWAY_DEFS.flatMap((g, idx) =>
            states[idx].approved
              .filter((m) => !knownIds.has(m.id))
              .map((m) => ({
                ...approvedGatewayAdminModel(m, g, liveById.get(m.id)),
                promo: promoModels[m.id] ?? cfgPromo[m.id] ?? null,
              }))
          )
          parsed.models =
            extra.length > 0 ? [...stampedModels, ...extra] : stampedModels
          parsed.promoModels = { ...cfgPromo, ...promoModels }
          text = JSON.stringify(parsed)
        } else {
          const sharedSet = new Set(localUnlimited)
          const mergedWeights: Record<string, number> = {
            ...(parsed.codeWeights && typeof parsed.codeWeights === "object"
              ? (parsed.codeWeights as Record<string, number>)
              : {}),
            ...storeWeights,
          }
          const stamped = rawModels.map((m) => {
            if (!m || typeof m !== "object") return m
            const id = typeof m.id === "string" ? m.id : ""
            const w =
              (id ? storeWeights[id] : undefined) ??
              normalizeUsageWeight(m.usageWeight) ??
              1
            return overlayRow(m, {
              unlimited: m.unlimited === true || sharedSet.has(id),
              usageWeight: w,
            })
          })
          const knownIds = new Set(
            stamped
              .map((m) => (typeof m.id === "string" ? m.id : ""))
              .filter(Boolean)
          )
          const removedSet = new Set([
            ...martState.removed,
            ...gpuState.removed,
            ...tokenState.removed,
          ])
          const extra = GATEWAY_DEFS.flatMap((g, idx) =>
            states[idx].approved
              .filter((m) => !knownIds.has(m.id) && !removedSet.has(m.id))
              .map((m) => {
                const base = approvedGatewayAdminModel(m, g, liveById.get(m.id))
                const effectiveTier = m.tier
                const effectiveUnlimited =
                  m.unlimited || sharedSet.has(m.id)
                const effectiveWeight =
                  storeWeights[m.id] ?? m.usageWeight ?? 1
                return {
                  ...base,
                  tier: effectiveTier,
                  eligible: true,
                  enabled: effectiveTier !== "off",
                  usageWeight: effectiveWeight,
                  unlimited: effectiveUnlimited,
                  promo: promoModels[m.id] ?? null,
                }
              })
          )
          const mergedModels = extra.length > 0 ? [...stamped, ...extra] : stamped
          if (extra.length > 0) {
            const codeTiers =
              parsed.codeTiers && typeof parsed.codeTiers === "object"
                ? { ...(parsed.codeTiers as Record<string, string>) }
                : {}
            for (const row of extra) {
              if (typeof row.id === "string") {
                if (typeof row.tier === "string") codeTiers[row.id] = row.tier
                if (typeof row.usageWeight === "number" && row.usageWeight !== 1) {
                  mergedWeights[row.id] = row.usageWeight
                }
              }
            }
            parsed.codeTiers = codeTiers
          }
          parsed.models = mergedModels
          parsed.total = mergedModels.length
          parsed.enabled = mergedModels.filter(
            (m) =>
              m &&
              typeof m === "object" &&
              (m as Record<string, unknown>).enabled === true
          ).length
          parsed.codeWeights = mergedWeights
          text = JSON.stringify(parsed)
        }
      } catch {
        /* keep original upstream response */
      }
    } else if (method !== "GET" && body) {
      try {
        const payload = JSON.parse(body) as Record<string, unknown>
        if (path === "/config" && Array.isArray(payload.unlimited)) {
          const unlimitedList = payload.unlimited.filter(
            (x): x is string => typeof x === "string"
          )
          const localList = unlimitedList.filter(
            (id) =>
              !id.startsWith("martllm:") &&
              !id.startsWith("gpurouter:") &&
              !id.startsWith("tokenrouter:")
          )
          await setChatUnlimitedList(localList)
          const unlimitedSet = new Set(unlimitedList)
          let syncedGateway = false
          for (const g of GATEWAY_DEFS) {
            const state = await g.readState().catch(() => null)
            if (!state) continue
            for (const model of state.approved) {
              const want = unlimitedSet.has(model.id)
              if (model.unlimited !== want) {
                await g.editModel(model.id, { unlimited: want }).catch(() => undefined)
                syncedGateway = true
              }
            }
          }
          if (syncedGateway) invalidateOrlonCatalog()
        }
        if (path === "/config" && Array.isArray(payload.removed)) {
          const removedList = payload.removed.filter(
            (x): x is string => typeof x === "string"
          )
          await Promise.all([
            setMartLLMRemovedList(removedList),
            setGpuRouterRemovedList(removedList),
            setTokenRouterRemovedList(removedList),
          ])
        }
        if (
          (path === "/code/models" || path === "/models/tier") &&
          typeof payload.id === "string"
        ) {
          if (typeof payload.unlimited === "boolean") {
            await setChatUnlimitedModel(payload.id, payload.unlimited)
          }
          if (payload.usageWeight !== undefined) {
            const w = normalizeUsageWeight(payload.usageWeight)
            if (w !== null) await setModelWeight(payload.id, w)
          }
        }
      } catch {
        /* ignore non-JSON bodies */
      }
    }
  }

  const responseBody =
    upstream.status === 204 || upstream.status === 304 ? null : text
  const response = new NextResponse(responseBody, {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  })

  if (method !== "GET") {
    if (
      upstream.ok &&
      (path === "/config" ||
        path === "/controls" ||
        path === "/caches/clear" ||
        path === "/models/approve" ||
        path === "/models/dismiss" ||
        path === "/models/tier" ||
        path === "/models/edit" ||
        path === "/models/remove" ||
        path === "/code/models")
    ) {
      invalidateOrlonCatalog()
    }
    if (
      upstream.ok &&
      (path === "/promo/models" ||
        path === "/code/models" ||
        path === "/models/tier" ||
        path === "/config")
    ) {
      invalidatePromoCache()
    }
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "api.write.finished",
      target: path,
      detail: { method, status: upstream.status, ...(auditExtra ?? {}) },
    }).catch(() => undefined)
  }

  return response
}

type Context = { params: Promise<{ path?: string[] }> }
const handle = (request: NextRequest, context: Context) =>
  forward(request, context)

export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
}
