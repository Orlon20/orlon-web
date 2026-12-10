import { createHmac, timingSafeEqual } from "node:crypto"
import {
  ComposioError,
  composioFetch,
  composioUserIdFor,
  isValidConnectedAccountId,
  isValidToolkitSlug,
  listDashboardToolkitSlugs,
  resolveComposioApiKey,
} from "./composio"

/**
 * Connected apps for Orlon Code.
 *
 * The Composio key opens every Orlon account's connected apps, so it never leaves this server: a key inside a desktop
 * app can be read by anyone who downloads it. Orlon Code sends the person's own Orlon sign-in instead, and this
 * module answers the few Composio calls the app makes, always as that person. Anything the caller says about whose
 * apps to use is ignored.
 */
export type CodeAppsRequest = {
  method: string
  path: string[]
  query: URLSearchParams
  body: Record<string, unknown> | null
}

type Account = { user_id?: unknown; entity_id?: unknown }

const CALLBACK_URL = "https://orlon.org/integrations/callback"
// The only actions Orlon Code uses. Composio's other meta tools run paid sandboxes.
const META_TOOLS = new Set([
  "COMPOSIO_SEARCH_TOOLS",
  "COMPOSIO_GET_TOOL_SCHEMAS",
  "COMPOSIO_MULTI_EXECUTE_TOOL",
])

const notFound = () => new ComposioError("Not found.", 404)
const invalid = (message: string) => new ComposioError(message, 400)

export async function handleCodeApps(
  username: string,
  request: CodeAppsRequest
): Promise<unknown> {
  const userId = composioUserIdFor(username)
  const [area, ...rest] = request.path
  const { method, body } = request

  if (area === "auth_configs" && rest.length === 0 && method === "GET") {
    // Only which apps exist; the real records describe Orlon's own OAuth setup.
    const slugs = await listDashboardToolkitSlugs()
    return {
      items: slugs.map((slug) => ({ status: "ENABLED", toolkit: { slug } })),
      next_cursor: null,
    }
  }

  if (area === "connected_accounts") {
    if (rest.length === 0 && method === "GET")
      return composioFetch(
        `/connected_accounts?user_ids=${encodeURIComponent(userId)}&limit=50`
      )
    if (rest.length === 1 && (method === "GET" || method === "DELETE"))
      return connectedAccount(userId, rest[0], method)
    throw notFound()
  }

  if (area !== "tool_router" || rest[0] !== "session") throw notFound()

  if (rest.length === 1 && method === "POST") {
    const enable = toolkits(body)
    const created = await composioFetch<{ session_id?: string }>(
      "/tool_router/session",
      {
        method: "POST",
        body: {
          user_id: userId,
          ...(enable.length ? { toolkits: { enable } } : {}),
        },
      }
    )
    if (!created.session_id)
      throw new ComposioError("Composio did not return a session ID.", 502)
    return { session_id: await signSession(userId, created.session_id) }
  }

  if (rest.length !== 3) throw notFound()
  const base = `/tool_router/session/${encodeURIComponent(await openSession(userId, rest[1]))}`

  if (rest[2] === "toolkits" && method === "GET") {
    const query = new URLSearchParams()
    const limit = Number(request.query.get("limit") ?? "24")
    query.set(
      "limit",
      String(Number.isFinite(limit) ? Math.min(100, Math.max(1, limit)) : 24)
    )
    const search = request.query.get("search")?.slice(0, 80)
    if (search) query.set("search", search)
    const cursor = request.query.get("cursor")?.slice(0, 200)
    if (cursor) query.set("cursor", cursor)
    return composioFetch(`${base}/toolkits?${query}`)
  }

  if (rest[2] === "link" && method === "POST") {
    const toolkit = body?.toolkit
    if (!isValidToolkitSlug(toolkit))
      throw invalid("Choose a valid app to connect.")
    return composioFetch(`${base}/link`, {
      method: "POST",
      body: {
        toolkit,
        callback_url: `${CALLBACK_URL}?toolkit=${encodeURIComponent(toolkit)}`,
      },
    })
  }

  if (rest[2] === "execute" && method === "POST") {
    const tool = body?.tool_slug
    const args = body?.arguments
    if (typeof tool !== "string" || !META_TOOLS.has(tool))
      throw invalid("That app action is not available.")
    if (!args || typeof args !== "object" || Array.isArray(args))
      throw invalid("Send the action's arguments.")
    return composioFetch(`${base}/execute`, {
      method: "POST",
      body: { tool_slug: tool, arguments: args },
      timeoutMs: 25_000,
    })
  }

  throw notFound()
}

async function connectedAccount(
  userId: string,
  id: string,
  method: "GET" | "DELETE"
) {
  if (!isValidConnectedAccountId(id)) throw invalid("Invalid connection ID.")
  const path = `/connected_accounts/${encodeURIComponent(id)}`
  const account = await composioFetch<Account>(path)
  // Someone else's connection answers like one that does not exist.
  if ((account.user_id || account.entity_id) !== userId) throw notFound()
  if (method === "DELETE") return composioFetch(path, { method })
  return { id, user_id: userId }
}

function toolkits(body: Record<string, unknown> | null) {
  const value = body?.toolkits
  const enable =
    value && typeof value === "object" && "enable" in value
      ? value.enable
      : undefined
  return Array.isArray(enable)
    ? enable.filter(isValidToolkitSlug).slice(0, 100)
    : []
}

/**
 * A session acts for the person it was made for, whoever presents its ID. The ID Orlon Code holds is therefore signed
 * for that person, so one that leaks or is guessed does nothing under another sign-in.
 */
async function signSession(userId: string, session: string) {
  return `${session}.${await signature(userId, session)}`
}

async function openSession(userId: string, signed: string) {
  const at = signed.lastIndexOf(".")
  const session = signed.slice(0, at)
  const given = Buffer.from(signed.slice(at + 1))
  const expected = Buffer.from(await signature(userId, session))
  if (
    at < 1 ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  )
    throw notFound()
  return session
}

async function signature(userId: string, session: string) {
  return createHmac("sha256", await resolveComposioApiKey())
    .update(`orlon-code-apps:${JSON.stringify([userId, session])}`)
    .digest("hex")
}
