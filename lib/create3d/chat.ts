import { sanitizeInlinePart } from "./inspect"
import type { Part } from "./types"

export const CHAT_MODEL3D = "orlon-generated-model3d"

const SAFE_MODEL_ID = /^[a-z0-9_-]{4,64}$/i

export type ChatModel3d = {
  id: string | null
  name: string
  partCount: number | null
  parts?: Part[]
}

export function normalizeModel3dId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return SAFE_MODEL_ID.test(trimmed) ? trimmed : null
}

export function extractChatModel3d(raw: unknown): ChatModel3d | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const id = normalizeModel3dId(r.id)
  const name =
    typeof r.name === "string" && r.name.trim()
      ? r.name.trim().slice(0, 80)
      : "3D Model"

  let parts: Part[] | undefined
  let partCount: number | null = null
  if (Array.isArray(r.parts)) {
    const clean = r.parts
      .slice(0, 64)
      .map((p, idx) => sanitizeInlinePart(p, idx))
      .filter((p): p is Part => p !== null)
    if (clean.length) {
      parts = clean
      partCount = clean.length
    }
  } else if (typeof r.parts === "number" && Number.isFinite(r.parts) && r.parts > 0) {
    partCount = Math.round(r.parts)
  } else if (typeof r.partCount === "number" && Number.isFinite(r.partCount) && r.partCount > 0) {
    partCount = Math.round(r.partCount)
  }

  if (!id && !parts?.length) return null
  return {
    id,
    name,
    partCount,
    ...(parts ? { parts } : {}),
  }
}

export function chatModel3dOf(annotations: unknown): ChatModel3d | null {
  if (!Array.isArray(annotations)) return null
  for (let i = annotations.length - 1; i >= 0; i--) {
    const annotation = annotations[i]
    if (!annotation || typeof annotation !== "object") continue
    const record = annotation as Record<string, unknown>
    if (record.type !== CHAT_MODEL3D) continue
    const extracted = extractChatModel3d(record)
    if (extracted) return extracted
  }
  return null
}
