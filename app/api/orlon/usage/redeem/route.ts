import { randomUUID } from "crypto"
import { errorText, fail, json, orlonFetch } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession, throttled } from "@/lib/orlon/session"

/**
 * Spend one banked reset (a reward the server grants). The server decides
 * whether one is available and enforces it; a fresh request id makes the
 * call idempotent on Orlon's side, so a double click cannot spend two.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request)) return fail(429, "Too many tries. Wait a moment.")
  const session = await getSession(request)
  if (session.state !== "signedIn")
    return fail(401, "Sign in to use a banked reset.")

  const { reply, data } = await orlonFetch(request, "/v1/usage/redeem", {
    method: "POST",
    token: session.token,
    body: { request_id: randomUUID() },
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
