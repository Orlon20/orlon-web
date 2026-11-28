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

/** Read a small JSON body, rejecting oversized or malformed input. */
export async function readBody(
  request: Request,
  limit = 20_000
): Promise<Record<string, unknown> | null> {
  const text = await request.text()
  if (text.length > limit) return null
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
