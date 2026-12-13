import { d1, d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

export type UnlimitedState = {
  chat: string[]
  code: string[]
  codeWeights?: Record<string, number>
}

const KEY = "unlimited_models"
const EMPTY: UnlimitedState = { chat: [], code: [], codeWeights: {} }

export const MIN_USAGE_WEIGHT = 0.1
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
  if (!raw || typeof raw !== "object") return EMPTY
  const obj = raw as { chat?: unknown; code?: unknown; codeWeights?: unknown }
  return {
    chat: normalizeIds(obj.chat),
    code: normalizeIds(obj.code),
    codeWeights: normalizeWeights(obj.codeWeights),
  }
}

export async function readUnlimitedModels(): Promise<UnlimitedState> {
  try {
    if (await d1()) {
      const row = await d1Read<UnlimitedState>(KEY)
      return normalizeState(row?.value)
    }
  } catch {
    /* fall back to local file */
  }
  try {
    const raw = await readFile(/*turbopackIgnore: true*/ localPath(), "utf8")
    return normalizeState(JSON.parse(raw))
  } catch {
    return EMPTY
  }
}

async function mutateUnlimitedModels(
  updater: (current: UnlimitedState) => UnlimitedState
): Promise<UnlimitedState> {
  try {
    if (await d1Ready()) {
      return await d1Mutate<UnlimitedState, UnlimitedState>(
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
  const current = await readUnlimitedModels()
  const next = normalizeState(updater(current))
  const file = localPath()
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
  await rename(tmp, file)
  return next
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

export async function setCodeUnlimitedModel(id: string, unlimited: boolean) {
  return mutateUnlimitedModels((curr) => {
    const set = new Set(curr.code)
    if (unlimited) set.add(id)
    else set.delete(id)
    return { ...curr, code: [...set] }
  })
}

export async function setCodeModelWeight(id: string, weight: number) {
  const cleanId = id.trim().slice(0, 160)
  const w = normalizeUsageWeight(weight)
  if (!cleanId || w === null) {
    throw new Error(`usageWeight must be between ${MIN_USAGE_WEIGHT} and ${MAX_USAGE_WEIGHT}`)
  }
  return mutateUnlimitedModels((curr) => {
    const nextWeights = { ...(curr.codeWeights ?? {}) }
    if (w === 1) delete nextWeights[cleanId]
    else nextWeights[cleanId] = w
    return { ...curr, codeWeights: nextWeights }
  })
}
