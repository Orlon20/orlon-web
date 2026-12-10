import { handleCodeApps } from "@/lib/integrations/code-apps"
import {
  ComposioError,
  isComposioConfigured,
  redactIntegrationSecrets,
} from "@/lib/integrations/composio"
import { json, readBody } from "@/lib/orlon/route-utils"
import { getSession, isValidToken, SESSION_COOKIE } from "@/lib/orlon/session"
import { checkRateLimit } from "@/lib/server/rate-limit"

export const dynamic = "force-dynamic"

const refuse = (status: number, message: string) =>
  json({ error: { message } }, status)

/** Connected apps for Orlon Code, as the signed-in person. See lib/integrations/code-apps.ts. */
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  // Only an explicit token counts. A browser cookie would let another site act through a signed-in visitor.
  const token = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization")?.trim() ?? ""
  )?.[1]
  if (!isValidToken(token)) return refuse(401, "Sign in to Orlon to use apps.")
  const session = await getSession(
    new Request(request.url, {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
  )
  if (session.state === "unsure")
    return refuse(503, "Orlon could not confirm your sign-in. Try again.")
  if (session.state !== "signedIn")
    return refuse(401, "Sign in to Orlon to use apps.")

  const rate = await checkRateLimit(
    "RATE_API",
    `code-apps:${session.user.username.toLowerCase()}`
  )
  if (!rate.success)
    return refuse(429, "Too many app requests. Try again in a minute.")
  if (!(await isComposioConfigured()))
    return refuse(503, "Connected apps are not available right now.")

  const body =
    request.method === "POST" ? await readBody(request, 200_000) : null
  if (request.method === "POST" && !body)
    return refuse(400, "Send a smaller, valid JSON request.")

  try {
    const { path } = await context.params
    return json(
      await handleCodeApps(session.user.username, {
        method: request.method,
        path,
        query: new URL(request.url).searchParams,
        body,
      })
    )
  } catch (error) {
    if (error instanceof ComposioError) {
      // Composio refusing Orlon's own key is an outage here, not a problem with the person's sign-in.
      const status =
        error.status === 401 || error.status === 403 ? 502 : error.status
      return refuse(status, error.message)
    }
    return refuse(
      502,
      redactIntegrationSecrets(
        error instanceof Error
          ? error.message
          : "Apps are unavailable right now."
      ).slice(0, 240)
    )
  }
}

export const GET = handle
export const POST = handle
export const DELETE = handle
