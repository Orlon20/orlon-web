import { d1Read, d1WriteDoc } from "@/lib/server/d1"

const COMPOSIO_BASE_URL = "https://backend.composio.dev/api/v3"
const REQUEST_TIMEOUT_MS = 12_000
const SESSION_CACHE_MS = 15 * 60_000
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/
const ID_RE = /^[A-Za-z0-9._:-]{1,128}$/

export const CURATED_TOOLKITS = [
  "gmail",
  "googlecalendar",
  "googledrive",
  "github",
  "slack",
  "notion",
  "linear",
  "googlesheets",
  "discord",
  "jira",
  "figma",
  "hubspot",
  "asana",
  "airtable",
] as const

export type IntegrationApp = {
  slug: string
  name: string
  description: string
  logo: string | null
  isNoAuth: boolean
  connected: boolean
  enabled: boolean
  connectedAccountId: string | null
  status: string | null
}

export type ConnectedAppSummary = {
  id: string
  toolkitSlug: string
  name: string
  logo: string | null
  status: string
  enabled: boolean
}

type UserIntegrationPrefs = {
  disabledSlugs: string[]
}

const CONNECTED_CACHE_MS = 30_000
const DASHBOARD_CACHE_MS = 30_000
const memoryPrefs = new Map<string, UserIntegrationPrefs>()
const sessionCache = new Map<string, { sessionId: string; until: number }>()
const connectedCache = new Map<string, { items: ConnectedAppSummary[]; until: number }>()
const inFlightConnected = new Map<string, Promise<ConnectedAppSummary[]>>()
let dashboardSlugsCache: { slugs: string[]; until: number } | null = null
let inFlightDashboardSlugs: Promise<string[]> | null = null

export async function resolveComposioApiKey(): Promise<string> {
  const fromProcess = process.env.COMPOSIO_API_KEY?.trim()
  if (fromProcess) return fromProcess

  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as Record<string, unknown> | undefined
    const value = typeof env?.COMPOSIO_API_KEY === "string" ? env.COMPOSIO_API_KEY.trim() : ""
    if (value) return value
  } catch {
    // Running outside OpenNext Cloudflare runtime.
  }

  return ""
}

export async function isComposioConfigured(): Promise<boolean> {
  return Boolean(await resolveComposioApiKey())
}

export function composioUserIdFor(username: string): string {
  const normalized = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "_")
    .slice(0, 80)
  return `orlon_${normalized || "user"}`
}

export function isValidToolkitSlug(slug: unknown): slug is string {
  return typeof slug === "string" && SLUG_RE.test(slug)
}

export function isValidConnectedAccountId(id: unknown): id is string {
  return typeof id === "string" && ID_RE.test(id)
}

export function redactIntegrationSecrets(text: string): string {
  return text
    .replace(/\bak_[A-Za-z0-9_-]{8,}\b/g, "[redacted]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}\b/gi, "Bearer [redacted]")
    .replace(/(["']?(?:x-api-key|apiKey|access_token|refresh_token)["']?\s*[:=]\s*["']?)[^"',\s}]+/gi, "$1[redacted]")
}

export class ComposioError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function composioFetch<T>(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const apiKey = await resolveComposioApiKey()
  if (!apiKey) {
    throw new Error("Composio integrations are not configured.")
  }

  const response = await fetch(`${COMPOSIO_BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "x-api-key": apiKey,
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(init.timeoutMs ?? REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    let detail = `Composio request failed (${response.status})`
    try {
      const errJson = (await response.json()) as { error?: { message?: unknown }; message?: unknown }
      if (typeof errJson?.error?.message === "string" && errJson.error.message) {
        detail = errJson.error.message
      } else if (typeof errJson?.message === "string" && errJson.message) {
        detail = errJson.message
      }
    } catch {
      // Ignore unparseable error payloads.
    }
    throw new ComposioError(
      redactIntegrationSecrets(detail).slice(0, 240),
      response.status
    )
  }

  if (response.status === 204) return {} as T
  return (await response.json()) as T
}

export async function getUserIntegrationPrefs(username: string): Promise<UserIntegrationPrefs> {
  const key = `composio_prefs:${username.toLowerCase()}`
  try {
    const doc = await d1Read<UserIntegrationPrefs>(key)
    if (doc?.value && Array.isArray(doc.value.disabledSlugs)) {
      return {
        disabledSlugs: doc.value.disabledSlugs.filter((s) => isValidToolkitSlug(s)).slice(0, 100),
      }
    }
  } catch {
    // Fall back cleanly to memory cache if D1 isn't bound locally.
  }
  return memoryPrefs.get(key) ?? { disabledSlugs: [] }
}

function invalidateUserSessionCache(userId: string) {
  for (const key of sessionCache.keys()) {
    if (key === userId || key.startsWith(`${userId}:`)) {
      sessionCache.delete(key)
    }
  }
}

export async function setToolkitEnabled(
  username: string,
  slug: string,
  enabled: boolean
): Promise<UserIntegrationPrefs> {
  if (!isValidToolkitSlug(slug)) {
    throw new Error("Invalid app identifier.")
  }

  const key = `composio_prefs:${username.toLowerCase()}`
  let version: number | null = null
  let current: UserIntegrationPrefs = memoryPrefs.get(key) ?? { disabledSlugs: [] }

  try {
    const doc = await d1Read<UserIntegrationPrefs>(key)
    if (doc) {
      version = doc.version
      current = {
        disabledSlugs: Array.isArray(doc.value?.disabledSlugs)
          ? doc.value.disabledSlugs.filter((s) => isValidToolkitSlug(s))
          : [],
      }
    }
  } catch {
    // Local dev without D1.
  }

  const set = new Set(current.disabledSlugs)
  if (enabled) set.delete(slug)
  else set.add(slug)

  const next: UserIntegrationPrefs = { disabledSlugs: [...set].slice(0, 100) }
  memoryPrefs.set(key, next)
  invalidateUserSessionCache(composioUserIdFor(username))
  connectedCache.delete(username.toLowerCase())

  try {
    await d1WriteDoc(key, next, version)
  } catch {
    // Ignore when running outside Cloudflare Workers with D1.
  }

  return next
}

export async function ensureToolRouterSession(
  userId: string,
  options?: { enableToolkits?: string[]; bypassCache?: boolean }
): Promise<string> {
  const enabled = options?.enableToolkits?.filter(isValidToolkitSlug)
  const cacheKey = enabled?.length ? `${userId}:${enabled.slice().sort().join(",")}` : userId

  if (!options?.bypassCache) {
    const hit = sessionCache.get(cacheKey)
    if (hit && hit.until > Date.now()) return hit.sessionId
  }

  const created = await composioFetch<{ session_id?: string }>("/tool_router/session", {
    method: "POST",
    body: {
      user_id: userId,
      ...(enabled?.length ? { toolkits: { enable: enabled } } : {}),
    },
  })

  if (!created.session_id) {
    throw new Error("Composio did not return a session ID.")
  }

  if (sessionCache.size >= 400) {
    const oldest = sessionCache.keys().next().value
    if (oldest) sessionCache.delete(oldest)
  }
  sessionCache.set(cacheKey, {
    sessionId: created.session_id,
    until: Date.now() + SESSION_CACHE_MS,
  })
  return created.session_id
}

type RawSessionToolkit = {
  slug?: unknown
  name?: unknown
  is_no_auth?: unknown
  meta?: {
    logo?: unknown
    description?: unknown
    isNoAuth?: unknown
  } | null
  connected_account?: {
    id?: unknown
    status?: unknown
  } | null
}

function mapToolkit(raw: RawSessionToolkit, disabled: Set<string>): IntegrationApp | null {
  const slug = typeof raw.slug === "string" ? raw.slug.toLowerCase() : ""
  if (!slug || slug === "composio") return null

  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : slug
  const description =
    typeof raw.meta?.description === "string" ? raw.meta.description.trim().slice(0, 220) : ""
  const logo =
    typeof raw.meta?.logo === "string" && /^https?:\/\//i.test(raw.meta.logo)
      ? raw.meta.logo
      : `https://logos.composio.dev/api/${encodeURIComponent(slug)}`
  const isNoAuth = raw.is_no_auth === true || raw.meta?.isNoAuth === true
  const status =
    typeof raw.connected_account?.status === "string" ? raw.connected_account.status.toUpperCase() : null
  const connectedAccountId =
    typeof raw.connected_account?.id === "string" ? raw.connected_account.id : null
  const connected = status === "ACTIVE"

  return {
    slug,
    name,
    description,
    logo,
    isNoAuth,
    connected,
    enabled: connected && !disabled.has(slug),
    connectedAccountId,
    status,
  }
}

type RawAuthConfig = {
  status?: unknown
  is_enabled_for_tool_router?: unknown
  toolkit?: { slug?: unknown } | null
}

/**
 * Only return toolkit slugs that were explicitly added and enabled in the Composio dashboard
 * (`/api/v3/auth_configs`), so the app directory matches configured plugins rather than the full public catalog.
 */
export async function listDashboardToolkitSlugs(options?: {
  bypassCache?: boolean
  timeoutMs?: number
}): Promise<string[]> {
  if (!options?.bypassCache && dashboardSlugsCache && dashboardSlugsCache.until > Date.now()) {
    return dashboardSlugsCache.slugs
  }
  if (!options?.bypassCache && inFlightDashboardSlugs) {
    return inFlightDashboardSlugs
  }

  const run = (async () => {
    const slugs = new Set<string>()
    let cursor: string | undefined
    for (let page = 0; page < 5; page += 1) {
      const params = new URLSearchParams({ limit: "100" })
      if (cursor) params.set("cursor", cursor)
      const res = await composioFetch<{ items?: RawAuthConfig[]; next_cursor?: string | null }>(
        `/auth_configs?${params.toString()}`,
        { timeoutMs: options?.timeoutMs }
      )
      for (const item of res.items ?? []) {
        const status = typeof item.status === "string" ? item.status.toUpperCase() : "ENABLED"
        const slug = typeof item.toolkit?.slug === "string" ? item.toolkit.slug.toLowerCase().trim() : ""
        if (!slug || slug === "composio") continue
        if (status !== "ENABLED") continue
        if (item.is_enabled_for_tool_router === false) continue
        slugs.add(slug)
      }
      if (typeof res.next_cursor === "string" && res.next_cursor) {
        cursor = res.next_cursor
      } else {
        break
      }
    }

    const out = [...slugs]
    dashboardSlugsCache = { slugs: out, until: Date.now() + DASHBOARD_CACHE_MS }
    return out
  })()

  if (!options?.bypassCache) {
    inFlightDashboardSlugs = run
  }
  try {
    return await run
  } finally {
    if (inFlightDashboardSlugs === run) {
      inFlightDashboardSlugs = null
    }
  }
}

export async function listIntegrationDirectory(
  username: string,
  options?: { search?: string; limit?: number; cursor?: string; refreshConnections?: boolean }
): Promise<{
  apps: IntegrationApp[]
  connected: ConnectedAppSummary[]
  nextCursor: string | null
}> {
  const dashboardSlugs = await listDashboardToolkitSlugs()
  const allowedSet = new Set(dashboardSlugs)
  if (dashboardSlugs.length === 0) {
    return { apps: [], connected: [], nextCursor: null }
  }

  const userId = composioUserIdFor(username)
  const prefs = await getUserIntegrationPrefs(username)
  const disabled = new Set(prefs.disabledSlugs)
  const sessionId = await ensureToolRouterSession(userId, { enableToolkits: dashboardSlugs })

  const search = options?.search?.trim() || ""
  const limit = Math.min(40, Math.max(dashboardSlugs.length, options?.limit ?? 24))
  const params = new URLSearchParams({ limit: String(limit) })
  if (search) params.set("search", search.slice(0, 80))
  if (options?.cursor) params.set("cursor", options.cursor)

  const [sessionToolkits, connectedAccounts] = await Promise.all([
    composioFetch<{ items?: RawSessionToolkit[]; next_cursor?: string | null }>(
      `/tool_router/session/${encodeURIComponent(sessionId)}/toolkits?${params.toString()}`
    ),
    !search
      ? listConnectedApps(username, { bypassCache: options?.refreshConnections })
      : Promise.resolve([] as ConnectedAppSummary[]),
  ])

  const mapped = (sessionToolkits.items ?? [])
    .map((item) => mapToolkit(item, disabled))
    .filter((item): item is IntegrationApp => Boolean(item && allowedSet.has(item.slug)))

  // When browsing without a search query, sort connected apps + popular apps first cleanly.
  if (!search) {
    const rank = new Map<string, number>(CURATED_TOOLKITS.map((slug, idx) => [slug, idx]))
    mapped.sort((a, b) => {
      if (a.connected !== b.connected) return a.connected ? -1 : 1
      const ra = rank.get(a.slug) ?? 999
      const rb = rank.get(b.slug) ?? 999
      if (ra !== rb) return ra - rb
      return a.name.localeCompare(b.name)
    })
  }

  // Ensure every connected app appears in `connected` even if paginated outside page 1.
  const connectedList: ConnectedAppSummary[] = search
    ? mapped
        .filter((item) => item.connected && item.connectedAccountId)
        .map((item) => ({
          id: item.connectedAccountId!,
          toolkitSlug: item.slug,
          name: item.name,
          logo: item.logo,
          status: item.status || "ACTIVE",
          enabled: item.enabled,
        }))
    : connectedAccounts

  return {
    apps: mapped,
    connected: connectedList,
    nextCursor: typeof sessionToolkits.next_cursor === "string" ? sessionToolkits.next_cursor : null,
  }
}

type RawConnectedAccount = {
  id?: unknown
  status?: unknown
  user_id?: unknown
  entity_id?: unknown
  toolkit?: { slug?: unknown } | null
}

function prettyToolkitName(slug: string): string {
  const known: Record<string, string> = {
    gmail: "Gmail",
    googlecalendar: "Google Calendar",
    googledrive: "Google Drive",
    googlesheets: "Google Sheets",
    googledocs: "Google Docs",
    github: "GitHub",
    slack: "Slack",
    notion: "Notion",
    linear: "Linear",
    discord: "Discord",
    jira: "Jira",
    figma: "Figma",
    hubspot: "HubSpot",
    asana: "Asana",
    airtable: "Airtable",
  }
  return known[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1)
}

export async function listConnectedApps(
  username: string,
  options?: { bypassCache?: boolean; timeoutMs?: number }
): Promise<ConnectedAppSummary[]> {
  const userId = composioUserIdFor(username)
  const prefs = await getUserIntegrationPrefs(username)
  const disabled = new Set(prefs.disabledSlugs)
  const cacheKey = username.toLowerCase()

  if (!options?.bypassCache) {
    const hit = connectedCache.get(cacheKey)
    if (hit && hit.until > Date.now()) {
      return hit.items.map((item) => ({ ...item, enabled: !disabled.has(item.toolkitSlug) }))
    }
    const existing = inFlightConnected.get(cacheKey)
    if (existing) {
      const items = await existing
      return items.map((item) => ({ ...item, enabled: !disabled.has(item.toolkitSlug) }))
    }
  }

  const run = (async () => {
    const [response, dashboardSlugs] = await Promise.all([
      composioFetch<{ items?: RawConnectedAccount[] }>(
        `/connected_accounts?user_ids=${encodeURIComponent(userId)}&limit=50`,
        { timeoutMs: options?.timeoutMs }
      ),
      listDashboardToolkitSlugs({
        bypassCache: options?.bypassCache,
        timeoutMs: options?.timeoutMs,
      }),
    ])
    const allowedSet = new Set(dashboardSlugs)

    const seen = new Set<string>()
    const out: ConnectedAppSummary[] = []
    for (const item of response.items ?? []) {
      const id = typeof item.id === "string" ? item.id : ""
      const status = typeof item.status === "string" ? item.status.toUpperCase() : ""
      const slug = typeof item.toolkit?.slug === "string" ? item.toolkit.slug.toLowerCase() : ""
      if (!id || !slug || status !== "ACTIVE" || seen.has(slug) || !allowedSet.has(slug)) continue
      seen.add(slug)
      out.push({
        id,
        toolkitSlug: slug,
        name: prettyToolkitName(slug),
        logo: `https://logos.composio.dev/api/${encodeURIComponent(slug)}`,
        status,
        enabled: !disabled.has(slug),
      })
    }
    if (connectedCache.size >= 400) {
      const oldest = connectedCache.keys().next().value
      if (oldest) connectedCache.delete(oldest)
    }
    connectedCache.set(cacheKey, { items: out, until: Date.now() + CONNECTED_CACHE_MS })
    return out
  })()

  if (!options?.bypassCache) {
    inFlightConnected.set(cacheKey, run)
  }
  try {
    const items = await run
    return items.map((item) => ({ ...item, enabled: !disabled.has(item.toolkitSlug) }))
  } finally {
    if (inFlightConnected.get(cacheKey) === run) {
      inFlightConnected.delete(cacheKey)
    }
  }
}

export async function createConnectLink(
  username: string,
  toolkit: string,
  callbackUrl: string
): Promise<{ redirectUrl: string; connectedAccountId: string | null }> {
  if (!isValidToolkitSlug(toolkit)) {
    throw new Error("Choose a valid app to connect.")
  }

  const userId = composioUserIdFor(username)
  const sessionId = await ensureToolRouterSession(userId, { bypassCache: true })
  const created = await composioFetch<{
    redirect_url?: string
    connected_account_id?: string
  }>(`/tool_router/session/${encodeURIComponent(sessionId)}/link`, {
    method: "POST",
    body: {
      toolkit,
      callback_url: callbackUrl,
    },
  })

  if (!created.redirect_url) {
    throw new Error("Composio did not return a connection link.")
  }

  // Re-enable automatically when re-connecting an app.
  await setToolkitEnabled(username, toolkit, true)
  invalidateUserSessionCache(userId)
  connectedCache.delete(username.toLowerCase())

  return {
    redirectUrl: created.redirect_url,
    connectedAccountId: created.connected_account_id ?? null,
  }
}

export async function disconnectAccount(username: string, connectedAccountId: string): Promise<void> {
  if (!isValidConnectedAccountId(connectedAccountId)) {
    throw new Error("Invalid connection ID.")
  }

  const userId = composioUserIdFor(username)
  const account = await composioFetch<{
    id?: string
    user_id?: string
    entity_id?: string
    toolkit?: { slug?: string }
  }>(`/connected_accounts/${encodeURIComponent(connectedAccountId)}`)

  const owner = account.user_id || account.entity_id
  if (owner !== userId) {
    const owned = await listConnectedApps(username)
    if (!owned.some((item) => item.id === connectedAccountId)) {
      throw new Error("You cannot disconnect another account's integration.")
    }
  }

  await composioFetch(`/connected_accounts/${encodeURIComponent(connectedAccountId)}`, {
    method: "DELETE",
  })

  invalidateUserSessionCache(userId)
  connectedCache.delete(username.toLowerCase())
}

export async function executeSessionMetaTool(
  sessionId: string,
  toolSlug: string,
  argumentsObj: Record<string, unknown>
): Promise<unknown> {
  const result = await composioFetch<{ result_type?: string; data?: unknown; error?: unknown }>(
    `/tool_router/session/${encodeURIComponent(sessionId)}/execute`,
    {
      method: "POST",
      body: {
        tool_slug: toolSlug,
        arguments: argumentsObj,
      },
      timeoutMs: 25_000,
    }
  )
  return result
}
