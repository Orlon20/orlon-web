import { apiFetch } from "./api-client"
import { deviceCookie, deviceId, orlonHeaders } from "./session"

export function json(
  body: unknown,
  status = 200,
  setCookies: string[] = []
): Response {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  for (const cookie of setCookies) headers.append("Set-Cookie", cookie)
  return new Response(JSON.stringify(body), { status, headers })
}

export const fail = (status: number, error: string, cookies: string[] = []) =>
  json({ error }, status, cookies)

/** Stop an oversized body while reading it, before any JSON parsing. */
export async function readBoundedText(request: Request, limit: number): Promise<string | null> {
  const maxBytes = limit * 4
  if (Number(request.headers.get("content-length")) > maxBytes) return null
  if (!request.body) return ""

  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        text += decoder.decode()
        return text.length <= limit ? text : null
      }
      bytes += value.byteLength
      if (bytes <= maxBytes) {
        text += decoder.decode(value, { stream: true })
        if (text.length <= limit) continue
      }
      void reader.cancel().catch(() => {})
      return null
    }
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

/**
 * Read a request body up to `limit` bytes; null when it is larger. The length
 * header is only a fast path: the stream itself is counted, so a chunked body
 * cannot bypass the limit.
 */
export async function readBoundedBytes(
  request: Request,
  limit: number
): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length")) > limit) return null
  if (!request.body) return new Uint8Array(0)

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > limit) {
        void reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }

  const out = new Uint8Array(bytes)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/** Read a response body up to `limit` bytes; null when it is larger. */
export async function readBoundedResponse(
  response: Response,
  limit: number
): Promise<Uint8Array | null> {
  const length = Number(response.headers.get("content-length"))
  if (Number.isFinite(length) && length > limit) {
    await response.body?.cancel().catch(() => {})
    return null
  }
  if (!response.body) return new Uint8Array(0)

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > limit) {
        void reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }

  const out = new Uint8Array(bytes)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/**
 * Pass a body through while counting bytes, aborting the stream once it grows
 * past `limit`. The response has already started by then, so aborting is the
 * only way to keep the cap; the client sees an incomplete body, never more.
 */
export function cappedBody(
  body: ReadableStream<Uint8Array>,
  limit: number
): ReadableStream<Uint8Array> {
  let bytes = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength
        if (bytes > limit) {
          controller.error(new Error("Body exceeded the size limit"))
          return
        }
        controller.enqueue(chunk)
      },
    })
  )
}

/** Read a small JSON body, rejecting oversized or malformed input. */
export async function readBody(
  request: Request,
  limit = 20_000
): Promise<Record<string, unknown> | null> {
  const text = await readBoundedText(request, limit)
  if (text === null) return null
  try {
    const value = JSON.parse(text)
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null
  } catch {
    return null
  }
}

/** Call Orlon's API as this browser (and person, when a token is given). */
export async function orlonFetch(
  request: Request,
  path: string,
  init: { method?: string; token?: string | null; body?: unknown } = {}
): Promise<{
  reply: Response | null
  data: Record<string, unknown>
  cookies: string[]
}> {
  const { device, fresh } = deviceId(request)
  const headers = orlonHeaders(device, init.token)
  if (init.body !== undefined) headers["Content-Type"] = "application/json"
  let reply: Response | null = null
  let data: Record<string, unknown> = {}
  try {
    reply = await apiFetch(path, {
      method: init.method || "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    try {
      const parsed = await reply.json()
      if (parsed && typeof parsed === "object") data = parsed
    } catch {
      data = {}
    }
  } catch {
    reply = null
  }
  return { reply, data, cookies: fresh ? [deviceCookie(device)] : [] }
}

export const errorText = (data: Record<string, unknown>, fallback: string) =>
  typeof data.error === "string" && data.error ? data.error : fallback
