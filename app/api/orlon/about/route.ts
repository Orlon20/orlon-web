import { requestProfile } from "@/lib/orlon/memory-server"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, sessionToken, throttled } from "@/lib/orlon/session"

const LINE_ID =
  /^(?:yours|who|work|projects|life|interests|answers):[a-z0-9]{4,16}$/

async function forward(request: Request, method: "GET" | "POST" | "DELETE") {
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to manage your profile.")
  if (method !== "GET") {
    const blocked = assertSameOrigin(request)
    if (blocked) return fail(403, blocked)
    if (throttled(request)) return fail(429, "Too many updates. Wait a moment.")
  }

  let path: "" | "/lines" | `/lines/${string}` = ""
  let body: string | undefined
  if (method === "POST") {
    const input = await readBody(request, 2000)
    const text = typeof input?.text === "string" ? input.text.trim() : ""
    if (text.length < 3 || text.length > 140)
      return fail(422, "Write a detail between 3 and 140 characters.")
    path = "/lines"
    body = JSON.stringify({ text })
  }
  if (method === "DELETE") {
    const id = new URL(request.url).searchParams.get("id")
    if (id !== null) {
      if (!LINE_ID.test(id)) return fail(422, "That detail isn't valid.")
      path = `/lines/${encodeURIComponent(id)}`
    }
  }

  try {
    const response = await requestProfile(request, token, {
      resource: "about",
      method,
      path,
      body,
    })
    if (response.status === 401)
      return fail(401, "Sign in to manage your profile.")
    // Older workers keep saved memories but have no About you profile.
    if (response.status === 404)
      return fail(501, "About you isn’t available here yet.")
    if (response.status === 422) {
      const reason = await response.json()
      const message = reason?.detail ?? reason?.error
      return fail(
        422,
        typeof message === "string"
          ? message
          : "Orlon couldn't save that change."
      )
    }
    if (response.ok) return json(await response.json())
  } catch {
    // A timeout or unreadable worker response can be retried.
  }
  return fail(503, "Your profile is unavailable right now.")
}

export function GET(request: Request) {
  return forward(request, "GET")
}
export function POST(request: Request) {
  return forward(request, "POST")
}
export function DELETE(request: Request) {
  return forward(request, "DELETE")
}
