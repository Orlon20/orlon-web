import { ORLON_API_BASE_URL } from "./catalog"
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
    reply = await fetch(`${ORLON_API_BASE_URL}${path}`, {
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
