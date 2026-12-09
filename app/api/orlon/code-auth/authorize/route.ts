import {
  issueCodeAuthCode,
  validateBrowserAuthParams,
} from "@/lib/orlon/code-auth"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)

  const rl = await checkRateLimit(
    "RATE_AUTH",
    `code-auth:authorize:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return fail(429, "Too many requests. Try again in a moment.")
  }

  const session = await getSession(request, { fresh: true })
  if (session.state !== "signedIn") {
    return fail(401, "Sign in to your Orlon account first.")
  }

  const body = await readBody(request)
  if (!body) return fail(422, "Invalid request body.")

  const validated = validateBrowserAuthParams({
    challenge: body.challenge,
    state: body.state,
    port: body.port,
  })
  if (!validated.ok) return fail(400, validated.error)

  const code = await issueCodeAuthCode({
    token: session.token,
    user: session.user,
    challenge: validated.challenge,
  })

  const callback = new URL(`http://127.0.0.1:${validated.port}/callback`)
  callback.searchParams.set("code", code)
  callback.searchParams.set("state", validated.state)

  return json({
    ok: true,
    redirectUrl: callback.toString(),
  })
}
