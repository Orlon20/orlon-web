import { requestProfile } from "@/lib/orlon/memory-server"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, sessionToken, throttled } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

// A learned line ("length:short", "topic:home-espresso") or one the person wrote (a UUID).
const LINE_ID = /^(?:(?:length|tone|emoji|format|detail|units|language|code|topic|goal|note):[\p{L}\p{N}-]{1,48}|[0-9a-f-]{36})$/u

/**
 * The adaptive profile: GET it; PATCH {enabled} to switch it on or off; DELETE to reset it, or DELETE ?id= to remove a
 * line; POST {text} to add a line of your own; PUT {id, text} to rewrite a line.
 */
async function forward(request: Request, method: "GET" | "PATCH" | "POST" | "PUT" | "DELETE") {
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to manage personalization.")
  if (method !== "GET") {
    const blocked = assertSameOrigin(request)
    if (blocked) return fail(403, blocked)
    if (throttled(request)) return fail(429, "Too many updates. Wait a moment.")
  }

  let path: "" | "/lines" | `/lines/${string}` = ""
  let body: string | undefined
  if (method === "PATCH") {
    const update = await readBody(request, 1000)
    if (typeof update?.enabled !== "boolean") return fail(422, "Choose on or off.")
    body = JSON.stringify({ enabled: update.enabled })
  } else if (method === "POST" || method === "PUT") {
    const update = await readBody(request, 2000)
    const text = typeof update?.text === "string" ? update.text.trim() : ""
    if (text.length < 3 || text.length > 160) {
      return fail(422, "Write a line between 3 and 160 characters.")
    }
    if (method === "PUT") {
      if (typeof update?.id !== "string" || !LINE_ID.test(update.id)) return fail(422, "That line isn't valid.")
      path = `/lines/${encodeURIComponent(update.id)}`
    } else {
      path = "/lines"
    }
    body = JSON.stringify({ text })
  } else if (method === "DELETE") {
    const id = new URL(request.url).searchParams.get("id")
    if (id !== null) {
      if (!LINE_ID.test(id)) return fail(422, "That line isn't valid.")
      path = `/lines/${encodeURIComponent(id)}`
    }
  }

  try {
    const response = await requestProfile(request, token, { path, method, body })
    if (response.status === 401) return fail(401, "Sign in to manage personalization.")
    // Older workers serve saved memories but do not have the adaptive profile.
    if (method === "GET" && response.status === 404) {
      return fail(501, "Adaptive replies aren’t available here yet.")
    }
    if (response.status === 422) {
      const reason = await response.json().catch(() => null)
      const detail = reason?.detail ?? reason?.error
      return fail(422, typeof detail === "string" ? detail : "That change isn't valid.")
    }
    if (!response.ok) return fail(503, "Personalization is unavailable right now.")
    return json(await response.json())
  } catch {
    return fail(503, "Personalization is unavailable right now.")
  }
}

export function GET(request: Request) {
  return forward(request, "GET")
}

export function PATCH(request: Request) {
  return forward(request, "PATCH")
}

export function POST(request: Request) {
  return forward(request, "POST")
}

export function PUT(request: Request) {
  return forward(request, "PUT")
}

export function DELETE(request: Request) {
  return forward(request, "DELETE")
}
