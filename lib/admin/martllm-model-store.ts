import { d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * Manual curation state for MartLLM models discovered from the live catalog.
 *
 * The upstream console (/v1/console) does not know `martllm:` ids, so
 * approval, edits and dismissal are stored locally: approved models are
 * served in the chat catalog + chat gate, dismissed models are hidden from
 * the pending list, and edits override the catalog values. Mirrors
 * lib/admin/unlimited-store.ts (D1 `app_state` on Workers, local file else).
 */

export type MartLLMApprovedModel = {
  id: string
  catalogId: string
  name: string
  tier: string
  unlimited: boolean
  vision: boolean
  reasoning: boolean
  tools: boolean
  context?: number
  /** USD per 1M tokens. */
  inputUsd?: number
  outputUsd?: number
  description?: string
}

export type MartLLMModelState = {
  approved: MartLLMApprovedModel[]
  dismissed: string[]
  /** Approved models hidden from chat via the admin Removed list. */
  removed: string[]
}

const KEY = "martllm_models"
const EMPTY: MartLLMModelState = { approved: [], dismissed: [], removed: [] }
const TIERS = new Set(["free", "go", "plus", "pro"])

function localPath(): string {
  const dir = process.env.ORLON_ADMIN_DATA_DIR || path.join(process.cwd(), ".data")
  return path.join(dir, "martllm-models.json")
}

function cleanString(value: unknown, max = 160): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function cleanNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined
}

function normalizeApproved(raw: unknown): MartLLMApprovedModel | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  const catalogId = cleanString(o.catalogId)
  const id = cleanString(o.id) || (catalogId ? `martllm:${catalogId}` : "")
  const name = cleanString(o.name, 120)
  if (!id.startsWith("martllm:") || !catalogId || !name) return null
  const tier = cleanString(o.tier, 16)
  return {
    id,
    catalogId,
    name,
    tier: TIERS.has(tier) ? tier : "free",
    unlimited: o.unlimited === true,
    vision: o.vision === true,
    reasoning: o.reasoning === true,
    tools: o.tools === true,
    context: cleanNumber(o.context),
    inputUsd: cleanNumber(o.inputUsd) ?? cleanNumber(o.in),
    outputUsd: cleanNumber(o.outputUsd) ?? cleanNumber(o.out),
    description: cleanString(o.description, 240) || undefined,
  }
}

function normalizeState(raw: unknown): MartLLMModelState {
  if (!raw || typeof raw !== "object") return EMPTY
  const o = raw as Record<string, unknown>
  const approved: MartLLMApprovedModel[] = []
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
  const ids = (raw: unknown): string[] =>
    Array.isArray(raw)
      ? [
          ...new Set(
            raw
              .filter((x): x is string => typeof x === "string")
              .map((s) => s.trim().slice(0, 200))
              .filter((s) => s.startsWith("martllm:"))
          ),
        ]
      : []
  return { approved, dismissed: ids(o.dismissed), removed: ids(o.removed) }
}

export async function readMartLLMModelState(): Promise<MartLLMModelState> {
  try {
    if (await d1Ready()) {
      const row = await d1Read<MartLLMModelState>(KEY)
      return normalizeState(row?.value)
    }
  } catch {
    /* fall back to local file */
  }
  try {
    const raw = await readFile(localPath(), "utf8")
    return normalizeState(JSON.parse(raw))
  } catch {
    return EMPTY
  }
}

async function mutateMartLLMModels(
  updater: (current: MartLLMModelState) => MartLLMModelState
): Promise<MartLLMModelState> {
  try {
    if (await d1Ready()) {
      return await d1Mutate<MartLLMModelState, MartLLMModelState>(
        KEY,
        EMPTY,
        (current) => {
          const next = normalizeState(updater(normalizeState(current)))
          return { value: next, result: next }
        }
      )
    }
  } catch {
    /* fall back to local file */
  }
  const current = await readMartLLMModelState()
  const next = normalizeState(updater(current))
  const file = localPath()
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
  await rename(tmp, file)
  return next
}

export async function approveMartLLMModel(
  model: MartLLMApprovedModel
): Promise<MartLLMModelState> {
  const clean = normalizeApproved(model)
  if (!clean) throw new Error("Invalid MartLLM model.")
  return mutateMartLLMModels((curr) => ({
    approved: [
      ...curr.approved.filter((m) => m.id !== clean.id),
      clean,
    ],
    dismissed: curr.dismissed.filter((id) => id !== clean.id),
    removed: curr.removed.filter((id) => id !== clean.id),
  }))
}

export async function dismissMartLLMModel(id: string): Promise<MartLLMModelState> {
  const cleanId = cleanString(id, 200)
  if (!cleanId.startsWith("martllm:")) throw new Error("Invalid MartLLM model id.")
  return mutateMartLLMModels((curr) => ({
    approved: curr.approved.filter((m) => m.id !== cleanId),
    dismissed: [...new Set([...curr.dismissed, cleanId])],
    removed: curr.removed.filter((id) => id !== cleanId),
  }))
}

export async function editMartLLMModel(
  id: string,
  patch: Partial<MartLLMApprovedModel>
): Promise<MartLLMModelState> {
  const cleanId = cleanString(id, 200)
  let found = false
  const state = await mutateMartLLMModels((curr) => ({
    ...curr,
    approved: curr.approved.map((m) => {
      if (m.id !== cleanId) return m
      found = true
      const next = normalizeApproved({ ...m, ...patch, id: m.id, catalogId: m.catalogId })
      return next ?? m
    }),
  }))
  if (!found) throw new Error("MartLLM model not found.")
  return state
}

export async function removeMartLLMModel(id: string): Promise<MartLLMModelState> {
  const cleanId = cleanString(id, 200)
  return mutateMartLLMModels((curr) => ({
    approved: curr.approved,
    dismissed: curr.dismissed.filter((d) => d !== cleanId),
    removed: [...new Set([...curr.removed, cleanId])],
  }))
}

export async function setMartLLMRemovedList(
  ids: string[]
): Promise<MartLLMModelState> {
  const clean = [
    ...new Set(
      ids
        .filter((x): x is string => typeof x === "string")
        .map((s) => s.trim().slice(0, 200))
        .filter((s) => s.startsWith("martllm:"))
    ),
  ]
  return mutateMartLLMModels((curr) => ({ ...curr, removed: clean }))
}
