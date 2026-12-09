import {
  createConnectLink,
  isComposioConfigured,
  isValidToolkitSlug,
  redactIntegrationSecrets,
} from "@/lib/integrations/composio"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession, isSecureRequest } from "@/lib/orlon/session"

function callbackOriginFor(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (configured && /^https?:\/\//i.test(configured)) {
    try {
      return new URL(configured).origin
    } catch {
      // Fall back to request URL below.
    }
  }
  const url = new URL(request.url)
  const host = request.headers.get("host") || url.host
  const protocol = isSecureRequest(request) ? "https:" : url.protocol
  return `${protocol}//${host}`
}

export async function POST(request: Request) {
  const session = await getSession(request)
  if (session.state !== "signedIn") {
    return fail(401, "Sign in to connect apps.")
  }

  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)

  if (!(await isComposioConfigured())) {
    return fail(503, "App integrations are not configured.")
  }

  const body = await readBody(request, 1024)
  const toolkit = typeof body?.toolkit === "string" ? body.toolkit.trim().toLowerCase() : ""
  if (!isValidToolkitSlug(toolkit)) {
    return fail(422, "Choose a valid app to connect.")
  }

  const callbackUrl = `${callbackOriginFor(request)}/integrations/callback?toolkit=${encodeURIComponent(toolkit)}`

  try {
    const result = await createConnectLink(session.user.username, toolkit, callbackUrl)
    return json(result, 201)
  } catch (error) {
    const message = error instanceof Error ? redactIntegrationSecrets(error.message) : "Could not start app connection."
    return fail(502, message || "Could not start app connection.")
  }
}
