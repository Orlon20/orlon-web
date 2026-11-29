import { d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

export type UnlimitedState = {
  chat: string[]
  code: string[]
}

const KEY = "unlimited_models"
const EMPTY: UnlimitedState = { chat: [], code: [] }

function localPath(): string {
  const dir = process.env.ORLON_ADMIN_DATA_DIR || path.join(process.cwd(), ".data")
  return path.join(dir, "unlimited-models.json")
}

function normalizeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((s) => s.trim().slice(0, 160)))]
}

function normalizeState(raw: unknown): UnlimitedState {
  if (!raw || typeof raw !== "object") return EMPTY
  const obj = raw as { chat?: unknown; code?: unknown }
  return {
    chat: normalizeIds(obj.chat),
    code: normalizeIds(obj.code),
  }
}

export async function readUnlimitedModels(): Promise<UnlimitedState> {
  try {
    if (await d1Ready()) {
      const row = await d1Read<UnlimitedState>(KEY)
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
