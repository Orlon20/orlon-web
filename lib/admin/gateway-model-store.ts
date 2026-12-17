import { d1, d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { randomBytes } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { normalizeUsageWeight } from "./unlimited-store.ts"

/**
 * Shared curation state for dynamic gateway providers (`martllm:`, `gpurouter:`).
 *
 * The upstream proxy console (/v1/console) does not know local gateway ids,
 * so approval, edits, removal, multipliers, and dismissals are persisted here
 * (D1 `app_state` on Cloudflare Workers, local JSON file otherwise).
 */

export type GatewayApprovedModel = {
  id: string
  catalogId: string
  name: string
  tier: string
  /** Optional independent Orlon Code tier (`free` | `go` | `plus` | `pro` | `off`). */
  codeTier?: string
  unlimited: boolean
  codeUnlimited?: boolean
  /** Multiplier on token usage metering (0.1x to 500x). Defaults to 1. */
  usageWeight?: number
  codeUsageWeight?: number
  vision: boolean
  reasoning: boolean
  tools: boolean
  context?: number
  /** USD per 1M tokens. */
  inputUsd?: number
  outputUsd?: number
  /** When true, manual Admin price edits take precedence over live catalog prices. */
  priceOverride?: boolean
  description?: string
}

export type GatewayModelState = {
  approved: GatewayApprovedModel[]
  dismissed: string[]
  /** Approved models hidden from chat via the admin Removed list. */
  removed: string[]
}

const EMPTY: GatewayModelState = { approved: [], dismissed: [], removed: [] }
const TIERS = new Set(["free", "go", "plus", "pro", "off"])

function cleanString(value: unknown, max = 160): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function cleanNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined
}

export type GatewayModelStoreConfig = {
  /** Namespace prefix including trailing colon, e.g. `"martllm:"` or `"gpurouter:"`. */
  prefix: string
  /** D1 `app_state` key name. */
  storageKey: string
  /** Local fallback filename under `.data/` (or `ORLON_ADMIN_DATA_DIR`). */
  localFilename: string
  /** Human-readable gateway label for error messages. */
  label: string
}

/** Creates an isolated D1 + file-backed curation store for one gateway prefix. */
export function createGatewayModelStore(config: GatewayModelStoreConfig) {
  const { prefix, storageKey, localFilename, label } = config

  function localPath(): string {
    const dir =
      process.env.ORLON_ADMIN_DATA_DIR ||
      path.join(/*turbopackIgnore: true*/ process.cwd(), ".data")
    return path.join(/*turbopackIgnore: true*/ dir, localFilename)
  }

  function normalizeApproved(raw: unknown): GatewayApprovedModel | null {
    if (!raw || typeof raw !== "object") return null
    const o = raw as Record<string, unknown>
    const catalogId = cleanString(o.catalogId)
    const id = cleanString(o.id) || (catalogId ? `${prefix}${catalogId}` : "")
    const name = cleanString(o.name, 120)
    if (!id.startsWith(prefix) || !catalogId || !name) return null
    const tier = cleanString(o.tier, 16)
    const codeTier = cleanString(o.codeTier, 16)
    const weight =
      o.usageWeight !== undefined ? normalizeUsageWeight(o.usageWeight) : null
    const codeWeight =
      o.codeUsageWeight !== undefined
        ? normalizeUsageWeight(o.codeUsageWeight)
        : null
    return {
      id,
      catalogId,
      name,
      tier: TIERS.has(tier) ? tier : "free",
      ...(TIERS.has(codeTier) ? { codeTier } : {}),
      unlimited: o.unlimited === true,
      ...(typeof o.codeUnlimited === "boolean"
        ? { codeUnlimited: o.codeUnlimited }
        : {}),
      ...(weight !== null && weight !== 1 ? { usageWeight: weight } : {}),
      ...(codeWeight !== null && (codeWeight !== 1 || (weight !== null && weight !== 1))
        ? { codeUsageWeight: codeWeight }
        : {}),
      vision: o.vision === true,
      reasoning: o.reasoning === true,
      tools: o.tools === true,
      context: cleanNumber(o.context),
      inputUsd: cleanNumber(o.inputUsd) ?? cleanNumber(o.in),
      outputUsd: cleanNumber(o.outputUsd) ?? cleanNumber(o.out),
      ...(o.priceOverride === true ? { priceOverride: true } : {}),
      description: cleanString(o.description, 240) || undefined,
    }
  }

  const emptyState = (): GatewayModelState => ({
    approved: [],
    dismissed: [],
    removed: [],
  })

  let tail: Promise<unknown> = Promise.resolve()
  function exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = tail.then(work, work)
    tail = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  function normalizeState(raw: unknown): GatewayModelState {
    if (!raw || typeof raw !== "object") return emptyState()
    const o = raw as Record<string, unknown>
    const approved: GatewayApprovedModel[] = []
    const seen = new Set<string>()
    if (Array.isArray(o.approved)) {
      for (const item of o.approved) {
        const model = normalizeApproved(item)
        if (model && !seen.has(model.id)) {
          seen.add(model.id)
          approved.push(model)
        }
      }
    }
    const ids = (rawList: unknown): string[] =>
      Array.isArray(rawList)
        ? [
            ...new Set(
              rawList
                .filter((x): x is string => typeof x === "string")
                .map((s) => s.trim().slice(0, 200))
                .filter((s) => s.startsWith(prefix))
            ),
          ]
        : []
    return { approved, dismissed: ids(o.dismissed), removed: ids(o.removed) }
  }

  async function readState(): Promise<GatewayModelState> {
    const db = await d1()
    if (db) {
      const row = await d1Read<GatewayModelState>(storageKey)
      return normalizeState(row?.value)
    }
    try {
      const raw = await readFile(/*turbopackIgnore: true*/ localPath(), "utf8")
      return normalizeState(JSON.parse(raw))
    } catch {
      return emptyState()
    }
  }

  async function mutateState(
    updater: (current: GatewayModelState) => GatewayModelState
  ): Promise<GatewayModelState> {
    const db = await d1Ready()
    if (db) {
      return await d1Mutate<GatewayModelState, GatewayModelState>(
        storageKey,
        emptyState(),
        (current) => {
          const next = normalizeState(updater(normalizeState(current)))
          return { value: next, result: next }
        }
      )
    }
    return exclusive(async () => {
      const current = await readState()
      const next = normalizeState(updater(current))
      const file = localPath()
      await mkdir(path.dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
      await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
      await rename(tmp, file)
      return next
    })
  }

  async function approveModel(model: GatewayApprovedModel): Promise<GatewayModelState> {
    const clean = normalizeApproved(model)
    if (!clean) throw new Error(`Invalid ${label} model.`)
    return mutateState((curr) => {
      const existing = curr.approved.find((m) => m.id === clean.id)
      const merged = existing
        ? normalizeApproved({
            ...existing,
            ...clean,
            codeTier: clean.codeTier ?? existing.codeTier,
            codeUnlimited:
              typeof clean.codeUnlimited === "boolean"
                ? clean.codeUnlimited
                : existing.codeUnlimited,
            codeUsageWeight: clean.codeUsageWeight ?? existing.codeUsageWeight,
          }) ?? clean
        : clean
      return {
        approved: [...curr.approved.filter((m) => m.id !== clean.id), merged],
        dismissed: curr.dismissed.filter((id) => id !== clean.id),
        removed: curr.removed.filter((id) => id !== clean.id),
      }
    })
  }

  async function dismissModel(id: string): Promise<GatewayModelState> {
    const cleanId = cleanString(id, 200)
    if (!cleanId.startsWith(prefix)) throw new Error(`Invalid ${label} model id.`)
    return mutateState((curr) => ({
      approved: curr.approved.filter((m) => m.id !== cleanId),
      dismissed: [...new Set([...curr.dismissed, cleanId])],
      removed: curr.removed.filter((d) => d !== cleanId),
    }))
  }

  async function editModel(
    id: string,
    patch: Partial<GatewayApprovedModel>
  ): Promise<GatewayModelState> {
    const cleanId = cleanString(id, 200)
    let found = false
    const state = await mutateState((curr) => ({
      ...curr,
      approved: curr.approved.map((m) => {
        if (m.id !== cleanId) return m
        found = true
        const next = normalizeApproved({ ...m, ...patch, id: m.id, catalogId: m.catalogId })
        return next ?? m
      }),
    }))
    if (!found) throw new Error(`${label} model not found.`)
    return state
  }

  async function removeModel(id: string): Promise<GatewayModelState> {
    const cleanId = cleanString(id, 200)
    return mutateState((curr) => ({
      approved: curr.approved,
      dismissed: curr.dismissed.filter((d) => d !== cleanId),
      removed: [...new Set([...curr.removed, cleanId])],
    }))
  }

  async function setRemovedList(ids: string[]): Promise<GatewayModelState> {
    const clean = [
      ...new Set(
        ids
          .filter((x): x is string => typeof x === "string")
          .map((s) => s.trim().slice(0, 200))
          .filter((s) => s.startsWith(prefix))
      ),
    ]
    return mutateState((curr) => ({ ...curr, removed: clean }))
  }

  return {
    readState,
    approveModel,
    dismissModel,
    editModel,
    removeModel,
    setRemovedList,
  }
}
