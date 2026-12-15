import {
  getUserIntegrationPrefs,
  isComposioConfigured,
  isValidToolkitSlug,
  listIntegrationDirectory,
  redactIntegrationSecrets,
  setToolkitEnabled,
} from "@/lib/integrations/composio"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export async function GET(request: Request) {
  const session = await getSession(request)
  if (session.state !== "signedIn") {
    return fail(401, "Sign in to connect apps.")
  }

  if (!(await isComposioConfigured())) {
    return json({
      configured: false,
      apps: [],
      connected: [],
      disabledSlugs: [],
      nextCursor: null,
    })
  }

  const url = new URL(request.url)
  const search = url.searchParams.get("q")?.slice(0, 80) ?? ""
  const cursor = url.searchParams.get("cursor")?.slice(0, 200) ?? undefined
  const refreshConnections = !search && !cursor && url.searchParams.get("refresh") === "1"
  const rawLimit = Number(url.searchParams.get("limit") ?? "24")
  const limit = Number.isFinite(rawLimit) ? Math.min(40, Math.max(6, Math.round(rawLimit))) : 24

  try {
    const [directory, prefs] = await Promise.all([
      listIntegrationDirectory(session.user.username, { search, limit, cursor, refreshConnections }),
      getUserIntegrationPrefs(session.user.username),
    ])
    return json({
      configured: true,
      apps: directory.apps,
      connected: directory.connected,
      disabledSlugs: prefs.disabledSlugs,
      nextCursor: directory.nextCursor,
    })
  } catch (error) {
    const message = error instanceof Error ? redactIntegrationSecrets(error.message) : "Apps are unavailable right now."
    return fail(503, message || "Apps are unavailable right now.")
  }
}

export async function PATCH(request: Request) {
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
  const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : ""
  const enabled = body?.enabled
  if (!isValidToolkitSlug(slug) || typeof enabled !== "boolean") {
    return fail(422, "Choose a valid app and toggle state.")
  }

  try {
    const prefs = await setToolkitEnabled(session.user.username, slug, enabled)
    return json({ ok: true, slug, enabled, disabledSlugs: prefs.disabledSlugs })
  } catch (error) {
    const message = error instanceof Error ? redactIntegrationSecrets(error.message) : "Could not update app setting."
    return fail(500, message || "Could not update app setting.")
  }
}
