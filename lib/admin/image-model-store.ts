import { d1, d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { randomBytes } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

export type ImageModelProvider = "default" | "martllm" | "workers-ai"

export type OrlonImageModelConfig = {
  provider: ImageModelProvider
  /** MartLLM model id for text-to-image (e.g. "black-forest-labs/flux-3-1-image-fast"). */
  generateModel?: string
  generateModelName?: string
  /** Optional MartLLM model id for image-to-image / edits. */
  editModel?: string
  editModelName?: string
  /** When true, falls back to Orlon's default image service / Workers AI if MartLLM fails. */
  fallbackToDefault: boolean
  updatedAt: number
}

const KEY = "orlon_image_model"
const CACHE_MS = 15_000
const PROVIDERS = new Set<ImageModelProvider>(["default", "martllm", "workers-ai"])

let cached: { config: OrlonImageModelConfig; at: number } | null = null
let tail: Promise<unknown> = Promise.resolve()

function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work)
  tail = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function defaultImageModelConfig(): OrlonImageModelConfig {
  return {
    provider: "default",
    fallbackToDefault: true,
    updatedAt: 0,
  }
}

function localPath(): string {
  const dir =
    process.env.ORLON_ADMIN_DATA_DIR?.trim() ||
    path.join(/*turbopackIgnore: true*/ process.cwd(), ".data")
  return path.join(/*turbopackIgnore: true*/ dir, "orlon-image-model.json")
}

function cleanModelId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined
  const s = raw.trim().slice(0, 180)
  return s && /^[a-z0-9._:/-]+$/i.test(s) ? s : undefined
}

function cleanLabel(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined
  const s = raw.trim().slice(0, 120)
  return s || undefined
}

export function normalizeImageModelConfig(raw: unknown): OrlonImageModelConfig {
  if (!raw || typeof raw !== "object") return defaultImageModelConfig()
  const o = raw as Record<string, unknown>
  const provider =
    typeof o.provider === "string" && PROVIDERS.has(o.provider as ImageModelProvider)
      ? (o.provider as ImageModelProvider)
      : "default"
  const generateModel = cleanModelId(o.generateModel)
  const editModel = cleanModelId(o.editModel)
  const generateModelName = generateModel ? cleanLabel(o.generateModelName) : undefined
  const editModelName = editModel ? cleanLabel(o.editModelName) : undefined
  const updatedAt =
    typeof o.updatedAt === "number" && Number.isFinite(o.updatedAt) ? o.updatedAt : 0

  return {
    provider: provider === "martllm" && !generateModel ? "default" : provider,
    ...(generateModel ? { generateModel } : {}),
    ...(generateModelName ? { generateModelName } : {}),
    ...(editModel ? { editModel } : {}),
    ...(editModelName ? { editModelName } : {}),
    fallbackToDefault: o.fallbackToDefault !== false,
    updatedAt,
  }
}

async function readUncached(): Promise<{ config: OrlonImageModelConfig; cacheable: boolean }> {
  const db = await d1()
  if (db) {
    try {
      const row = await d1Read<OrlonImageModelConfig>(KEY)
      return { config: normalizeImageModelConfig(row?.value), cacheable: true }
    } catch {
      return { config: cached?.config ?? defaultImageModelConfig(), cacheable: false }
    }
  }
  try {
    const text = await readFile(/*turbopackIgnore: true*/ localPath(), "utf8")
    return { config: normalizeImageModelConfig(JSON.parse(text)), cacheable: true }
  } catch {
    return { config: defaultImageModelConfig(), cacheable: true }
  }
}

export async function readImageModelConfig(options?: {
  fresh?: boolean
}): Promise<OrlonImageModelConfig> {
  if (!options?.fresh && cached && Date.now() - cached.at < CACHE_MS) {
    return cached.config
  }
  const { config, cacheable } = await readUncached()
  if (cacheable) cached = { config, at: Date.now() }
  return config
}

export async function saveImageModelConfig(
  input: Partial<OrlonImageModelConfig>
): Promise<OrlonImageModelConfig> {
  const next = normalizeImageModelConfig({
    ...input,
    updatedAt: Date.now(),
  })
  const db = await d1Ready()
  if (db) {
    await d1Mutate<OrlonImageModelConfig, OrlonImageModelConfig>(
      KEY,
      defaultImageModelConfig(),
      () => ({ value: next, result: next })
    )
    cached = { config: next, at: Date.now() }
    return next
  }
  await exclusive(async () => {
    const file = localPath()
    await mkdir(path.dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
    await rename(tmp, file)
  })
  cached = { config: next, at: Date.now() }
  return next
}
