import { consumeCodeAuthCode } from "@/lib/orlon/code-auth"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

export async function POST(request: Request) {
  const rl = await checkRateLimit(
    "RATE_AUTH",
    `code-auth:exchange:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return fail(429, "Too many tries. Wait a moment and try again.")
  }

  const body = await readBody(request)
  if (!body) return fail(422, "Invalid request body.")

  const result = await consumeCodeAuthCode({
    code: body.code,
    verifier: body.verifier,
  })

  if (!result.ok) {
    return fail(result.status, result.error)
  }

  return json({
    token: result.token,
    user: result.user,
  })
}
