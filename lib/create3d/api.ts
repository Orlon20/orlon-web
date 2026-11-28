"use client"

import { fetchClient } from "@/lib/fetch"
import type { Library, Part } from "./types"

const BASE = "/api/orlon/create3d"

export class Create3DError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = ""
  ) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response =
    init?.method && init.method !== "GET"
      ? await fetchClient(`${BASE}${path}`, init)
      : await fetch(`${BASE}${path}`, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error
    throw new Create3DError(
      typeof error === "string"
        ? error
        : error?.message ||
          data?.detail ||
          "Create 3D couldn't do that. Try again.",
      response.status,
      typeof data?.code === "string" ? data.code : ""
    )
  }
  return data as T
}

export const create3dApi = {
  library: () => call<Library>(""),
  open: (id: string) =>
    call<{
      id: string
      name: string
      prompt: string
      quality?: "draft" | "high"
      reference?: string
      parts: Part[]
      hasThumbnail: boolean
    }>(`/${id}`),
  save: (id: string, body: Record<string, unknown>) =>
    call<{ saved: boolean }>(`/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  remove: (id: string) =>
    call<{ deleted: boolean }>(`/${id}`, { method: "DELETE" }),
}

/** What the worker streams while it builds or edits a model. */
export type BuildEvent =
  | { kind: "status"; text: string }
  | { kind: "name"; name: string }
  | { kind: "part"; part: Part }
  | { kind: "set"; index: number; part: Part }
  | { kind: "remove"; index: number }
  | {
      kind: "done"
      id: string | null
      name: string
      quality?: "draft" | "high"
      parts?: Part[]
      note?: string
      left?: number | null
      unchanged?: boolean
    }
  | { kind: "error"; message: string; code?: string; status?: number }

export type BuildRequest = {
  prompt: string
  quality?: "draft" | "high"
  model?: string
  thinking?: string
  /** "review": the AI checks renders of its own build and corrects it. */
  mode?: "edit" | "review"
  id?: string
  base?: { name: string; parts: Part[] }
  sceneQuality?: "draft" | "high"
  selected?: number[]
  image?: string
  reference?: string
}

/**
 * Starts a build and reports each event as it arrives. Resolves when the
 * stream ends; aborting the signal stops the build on Orlon's side too.
 */
export async function streamBuild(
  body: BuildRequest,
  onEvent: (event: BuildEvent) => void,
  signal: AbortSignal
) {
  const response = await fetchClient(`${BASE}/stream`, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null)
    const error = data?.error
    throw new Create3DError(
      typeof error === "string"
        ? error
        : error?.message || "That couldn't be built right now. Try again.",
      response.status,
      typeof data?.code === "string" ? data.code : ""
    )
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let cut: number
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      const kind = block.match(/^event: (.+)$/m)?.[1]
      const data = block.match(/^data: (.+)$/m)?.[1]
      if (!kind) continue
      let payload: Record<string, unknown> = {}
      try {
        payload = data ? JSON.parse(data) : {}
      } catch {
        continue
      }
      onEvent({ kind, ...payload } as BuildEvent)
    }
  }
}

/** Saves a Blob as a file named after the model. */
export function saveFile(blob: Blob, ext: string, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download =
    (name
      .replace(/[^\w -]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "orlon-model") +
    "." +
    ext
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
