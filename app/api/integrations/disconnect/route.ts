import {
  disconnectAccount,
  isComposioConfigured,
  isValidConnectedAccountId,
  redactIntegrationSecrets,
} from "@/lib/integrations/composio"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export async function POST(request: Request) {
  const session = await getSession(request)
  if (session.state !== "signedIn") {
    return fail(401, "Sign in to manage app integrations.")
  }

  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)

  if (!(await isComposioConfigured())) {
    return fail(503, "App integrations are not configured.")
  }

  const body = await readBody(request, 1024)
  const connectedAccountId =
    typeof body?.connectedAccountId === "string" ? body.connectedAccountId.trim() : ""
  if (!isValidConnectedAccountId(connectedAccountId)) {
    return fail(422, "Choose a connected app to disconnect.")
  }

  try {
    await disconnectAccount(session.user.username, connectedAccountId)
    return json({ ok: true, connectedAccountId })
  } catch (error) {
    const message = error instanceof Error ? redactIntegrationSecrets(error.message) : "Could not disconnect app."
    return fail(502, message || "Could not disconnect app.")
  }
}
