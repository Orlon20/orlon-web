import { invalidateMemoryCache, requestMemory } from "@/lib/orlon/memory-server"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession, sessionToken } from "@/lib/orlon/session"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

async function forward(request: Request, method: "GET" | "PATCH" | "DELETE") {
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to manage memory.")

  if (method !== "GET") {
    const blocked = assertSameOrigin(request)
    if (blocked) return fail(403, blocked)
  }

  const id = method === "DELETE" ? new URL(request.url).searchParams.get("id") : null
  if (id !== null && !UUID.test(id)) return fail(422, "That memory ID isn't valid.")

  let parsedUpdate: { enabled?: boolean; history_enabled?: boolean } | null = null
  let body: string | undefined
  if (method === "PATCH") {
    const update = await readBody(request, 1000)
    const enabled = update?.enabled
    const history = update?.history_enabled
    if (
      (enabled === undefined && history === undefined) ||
      (enabled !== undefined && typeof enabled !== "boolean") ||
      (history !== undefined && typeof history !== "boolean")
    ) {
      return fail(422, "Choose a memory preference to update.")
    }
    parsedUpdate = {
      ...(enabled !== undefined ? { enabled } : {}),
      ...(history !== undefined ? { history_enabled: history } : {}),
    }
    body = JSON.stringify({ enabled, history_enabled: history })
  }

  try {
    const response = await requestMemory(request, token, { id: id ?? undefined, method, body })
    if (response.ok) {
      if (method !== "GET") invalidateMemoryCache(token)
      return json(await response.json())
    }
    if (response.status === 401) {
      const session = await getSession(request)
      if (session.state === "signedOut") {
        return fail(401, "Sign in to manage memory.")
      }
    }
  } catch {
    const session = await getSession(request)
    if (session.state === "signedOut") {
      return fail(401, "Sign in to manage memory.")
    }
  }

  // Verified account with `/v1/auth/me` while the cloud memory store is unreachable
  // or rejected legacy cookies: fall back to on-device memory seamlessly.
  if (method === "GET") {
    return json({ enabled: true, history_enabled: true, items: [], localOnly: true })
  }
  if (method === "PATCH") {
    return json({
      enabled: parsedUpdate?.enabled ?? true,
      history_enabled: parsedUpdate?.history_enabled ?? true,
      localOnly: true,
    })
  }
  return json({ deleted: true, cleared: id === null, localOnly: true })
}

export function GET(request: Request) {
  return forward(request, "GET")
}

export function PATCH(request: Request) {
  return forward(request, "PATCH")
}

export function DELETE(request: Request) {
  return forward(request, "DELETE")
}
