import { randomUUID } from "crypto"
import { errorText, fail, json, orlonFetch } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession, throttled } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

/** Forward the same operation ID when a client retries a redemption. */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request)) return fail(429, "Too many tries. Wait a moment.")
  const session = await getSession(request)
  if (session.state !== "signedIn")
    return fail(401, "Sign in to use a banked reset.")
  // The in-memory brake above is per isolate; pair it with the edge limiter
  // keyed by both account and network so retries cannot spread across isolates.
  const rl = await checkRateLimit(
    "RATE_AUTH",
    `redeem:${session.user.username}:${clientNetworkKey(request)}`
  )
  if (!rl.success) return fail(429, "Too many tries. Wait a moment.")

  const requestId = request.headers.get("Idempotency-Key") ?? randomUUID()
  if (!/^[a-zA-Z0-9_-]{16,100}$/.test(requestId))
    return fail(400, "Invalid reset request ID.")
  const { reply, data } = await orlonFetch(request, "/v1/usage/redeem", {
    method: "POST",
    token: session.token,
    body: { request_id: requestId },
  })
  if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
  if (!reply.ok) {
    return fail(
      [400, 401, 403, 409, 429].includes(reply.status) ? reply.status : 502,
      errorText(data, "Couldn't use a reset right now.")
    )
  }
  return json({ ok: true })
}
