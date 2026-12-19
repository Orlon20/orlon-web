import { d1, d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { randomBytes } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * Shared model curation overrides for Chat and Orlon Code: unlimited models
 * and usage multipliers. One entry applies everywhere.
 */
export type UnlimitedState = {
  chat: string[]
  weights: Record<string, number>
}

const KEY = "unlimited_models"
function emptyState(): UnlimitedState {
  return { chat: [], weights: {} }
}

let tail: Promise<unknown> = Promise.resolve()
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work)
  tail = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export const MIN_USAGE_WEIGHT = 0.01
export const MAX_USAGE_WEIGHT = 500

export function normalizeUsageWeight(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN
  if (!Number.isFinite(n) || n < MIN_USAGE_WEIGHT || n > MAX_USAGE_WEIGHT) return null
  return Math.round(n * 100) / 100
}

function normalizeWeights(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = k.trim().slice(0, 160)
    if (!id) continue
    const w = normalizeUsageWeight(v)
    if (w !== null && w !== 1) out[id] = w
  }
  return out
}

function localPath(): string {
  const dir =
    process.env.ORLON_ADMIN_DATA_DIR ||
    path.join(/*turbopackIgnore: true*/ process.cwd(), ".data")
  return path.join(/*turbopackIgnore: true*/ dir, "unlimited-models.json")
}

function normalizeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((s) => s.trim().slice(0, 160)))]
}

function normalizeState(raw: unknown): UnlimitedState {
  if (!raw || typeof raw !== "object") return emptyState()
  const obj = raw as {
    chat?: unknown
    code?: unknown
    weights?: unknown
    codeWeights?: unknown
  }
  // Fold legacy Code-only lists into the shared list so Chat and Code stay mirrored.
  return {
    chat: normalizeIds([...normalizeIds(obj.chat), ...normalizeIds(obj.code)]),
    weights: {
      ...normalizeWeights(obj.codeWeights),
      ...normalizeWeights(obj.weights),
    },
  }
}

export async function readUnlimitedModels(): Promise<UnlimitedState> {
  const db = await d1()
  if (db) {
    const row = await d1Read<UnlimitedState>(KEY)
    return normalizeState(row?.value)
  }
  try {
    const raw = await readFile(/*turbopackIgnore: true*/ localPath(), "utf8")
    return normalizeState(JSON.parse(raw))
  } catch {
    return emptyState()
  }
}

async function mutateUnlimitedModels(
  updater: (current: UnlimitedState) => UnlimitedState
): Promise<UnlimitedState> {
  const db = await d1Ready()
  if (db) {
    return await d1Mutate<UnlimitedState, UnlimitedState>(
      KEY,
      emptyState(),
      (current) => {
        const next = normalizeState(updater(normalizeState(current)))
        return { value: next, result: next }
      }
    )
  }
  return exclusive(async () => {
    const current = await readUnlimitedModels()
    const next = normalizeState(updater(current))
    const file = localPath()
    await mkdir(path.dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
    await rename(tmp, file)
    return next
  })
}

export async function setChatUnlimitedList(ids: string[]) {
  return mutateUnlimitedModels((curr) => ({ ...curr, chat: normalizeIds(ids) }))
}

export async function setChatUnlimitedModel(id: string, unlimited: boolean) {
  return mutateUnlimitedModels((curr) => {
    const set = new Set(curr.chat)
    if (unlimited) set.add(id)
    else set.delete(id)
    return { ...curr, chat: [...set] }
  })
}

export async function setModelWeight(id: string, weight: number) {
  const cleanId = id.trim().slice(0, 160)
  const w = normalizeUsageWeight(weight)
  if (!cleanId || w === null) {
    throw new Error(`usageWeight must be between ${MIN_USAGE_WEIGHT} and ${MAX_USAGE_WEIGHT}`)
  }
  return mutateUnlimitedModels((curr) => {
    const nextWeights = { ...curr.weights }
    if (w === 1) delete nextWeights[cleanId]
    else nextWeights[cleanId] = w
    return { ...curr, weights: nextWeights }
  })
}
