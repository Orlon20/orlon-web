import { handleCodeMonid } from "@/lib/integrations/code-monid"
import { MonidError, isMonidConfigured, redactMonidSecrets } from "@/lib/integrations/monid"
import { json, readBody } from "@/lib/orlon/route-utils"
import { getSession, isValidToken, SESSION_COOKIE } from "@/lib/orlon/session"
import { checkRateLimit } from "@/lib/server/rate-limit"

export const dynamic = "force-dynamic"

const refuse = (status: number, message: string) =>
  json({ error: { message } }, status)

const TOOLS = new Set([
  "MONID_WEB_SEARCH",
  "MONID_WEB_FETCH",
  "MONID_PRICES",
  "MONID_SOCIAL_SEARCH",
  "MONID_SOCIAL_COMMENTS",
  "MONID_SOCIAL_TRANSCRIPT",
  "MONID_SOCIAL_PROFILE",
])

/** Free Monid tools for Orlon Code, as the signed-in person. See lib/integrations/code-monid.ts. */
async function handle(request: Request) {
  // Only an explicit token counts. A browser cookie would let another site act through a signed-in visitor.
  const token = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization")?.trim() ?? ""
  )?.[1]
  if (!isValidToken(token)) return refuse(401, "Sign in to Orlon to use live tools.")
  const session = await getSession(
    new Request(request.url, {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
  )
  if (session.state === "unsure")
    return refuse(503, "Orlon could not confirm your sign-in. Try again.")
  if (session.state !== "signedIn")
    return refuse(401, "Sign in to Orlon to use live tools.")

  const rate = await checkRateLimit(
    "RATE_API",
    `code-monid:${session.user.username.toLowerCase()}`
  )
  if (!rate.success)
    return refuse(429, "Too many live-tool requests. Try again in a minute.")
  if (!(await isMonidConfigured()))
    return refuse(503, "Live tools are not available right now.")

  const body = await readBody(request, 20_000)
  if (!body) return refuse(400, "Send a smaller, valid JSON request.")
  const tool = typeof body.tool === "string" ? body.tool.trim() : ""
  if (!TOOLS.has(tool)) return refuse(404, "Not found.")
  const args = body.arguments
  if (!args || typeof args !== "object" || Array.isArray(args))
    return refuse(400, "Send the tool's arguments.")

  try {
    return json(
      await handleCodeMonid({
        tool,
        arguments: args as Record<string, unknown>,
      })
    )
  } catch (error) {
    if (error instanceof MonidError) {
      const status =
        error.status === 401 || error.status === 403 ? 502 : error.status
      return refuse(status, error.message)
    }
    return refuse(
      502,
      redactMonidSecrets(
        error instanceof Error
          ? error.message
          : "Live tools are unavailable right now."
      ).slice(0, 240)
    )
  }
}

export const POST = handle
