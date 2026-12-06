"use client"

import { csrfToken, fetchClient } from "@/lib/fetch"
import type { Library, Part } from "./types"

const BASE = "/api/orlon/create3d"

export class Create3DError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status = 0, code = "") {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * A write needs the CSRF cookie before it leaves. The app layout asks for one
 * on mount, but a page opened directly (or a first request that wins the race)
 * would otherwise fail with "Your session expired" before the cookie lands.
 */
async function ensureCsrf() {
  if (!csrfToken()) await fetch("/api/csrf", { cache: "no-store" })
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const mutating = Boolean(init?.method && init.method !== "GET")
  if (mutating) await ensureCsrf()
  const response = mutating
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
          "3D Creator couldn't do that. Try again.",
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
  /** The person confirmed they are 18 or older (needed for uncensored models). */
  adult?: boolean
}

/**
 * Starts a build and reports each event as it arrives. Resolves when the
 * stream ends; aborting the signal stops the build on Orlon's side too.
 */
export async function streamBuild(
  body: BuildRequest,
  onEvent: (event: BuildEvent) => void,
  signal: AbortSignal,
  requestId?: string
) {
  await ensureCsrf()
  const response = await fetchClient(`${BASE}/stream`, {
    method: "POST",
    body: JSON.stringify(body),
    ...(requestId ? { headers: { "x-orlon-request-id": requestId } } : {}),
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
  if (!response.headers.get("content-type")?.includes("text/event-stream")) {
    throw new Create3DError("The build stream did not start.", 502)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n|\r\r/.exec(buffer))) {
        const block = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        const lines = block.split(/\r\n|\r|\n/)
        const kind = lines.find((line) => line.startsWith("event:"))?.slice(6).trim()
        const data = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n")
        if (!kind || !data) continue
        let payload: unknown
        try {
          payload = JSON.parse(data)
        } catch {
          continue
        }
        if (payload && typeof payload === "object" && !Array.isArray(payload)) {
          onEvent({ ...payload, kind } as BuildEvent)
        }
      }
    }
  } finally {
    reader.releaseLock()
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
