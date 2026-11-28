import {
  legacyFromOldSite,
  normalizeLegacyChanges,
  type LegacyChat,
} from "@/lib/orlon/legacy-chats"
import { webFetch } from "@/lib/orlon/legacy-web"
import { fail, json, orlonFetch } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceId,
  getSession,
  SESSION_COOKIE,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

const MAX_PAGES = 20
const MAX_CHATS = 300

type Cached = { at: number; body: { chats: LegacyChat[] } }
const cache = new Map<string, Cached>()
const CACHE_MS = 60_000

const one = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

/**
 * The old website keeps its own copy until it syncs with the account. Push
 * that copy once, best effort, so the import can see chats that were never
 * opened on a phone.
 */
async function syncOldWebsite(token: string, device: string) {
  try {
    const reply = await webFetch(`/api/sync/run`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Cookie: [
          `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
          `orlon_device=${device}`,
        ]
          .filter(Boolean)
          .join("; "),
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    })
    return reply.ok
  } catch {
    // The account API is still the primary source; a missing old site is fine.
    return false
  }
}

async function pullAccountChats(request: Request, token: string) {
  const changes: unknown[] = []
  let since = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    const { reply, data } = await orlonFetch(request, "/v1/sync", {
      method: "POST",
      token,
      body: { since, chats: [] },
    })
    if (!reply) return { chats: [] as LegacyChat[], unavailable: true }
    if (reply.status === 401)
      return { chats: [] as LegacyChat[], signedOut: true }
    if (!reply.ok) return { chats: [] as LegacyChat[], unavailable: true }

    if (Array.isArray(data.changes))
      changes.push(...data.changes.slice(0, MAX_CHATS))
    const next = Number(data.seq)
    if (!Number.isFinite(next) || next <= since) break
    since = next
    if (data.more !== true) break
  }
  return { chats: normalizeLegacyChanges(changes).slice(0, MAX_CHATS) }
}

async function mapLimit<T, R>(
  values: T[],
  limit: number,
  work: (value: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(values.length)
  let index = 0
  const runners = Array.from(
    { length: Math.min(limit, values.length) },
    async () => {
      for (;;) {
        const at = index++
        if (at >= values.length) return
        out[at] = await work(values[at])
      }
    }
  )
  await Promise.all(runners)
  return out
}

/** Last resort: read the old site's conversation list directly. */
async function pullOldWebsite(token: string, device: string) {
  try {
    const response = await webFetch(`/api/conversations?workspace=chat`, {
      headers: {
        Accept: "application/json",
        Cookie: [
          `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
          `orlon_device=${device}`,
        ]
          .filter(Boolean)
          .join("; "),
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return []
    const list = await response.json().catch(() => null)
    if (!Array.isArray(list)) return []
    const conversations = list
      .map(one)
      .filter((item): item is Record<string, unknown> => !!item)
      .slice(0, 50)

    return (
      await mapLimit(conversations, 5, async (conversation) => {
        const id = String(conversation.id || "")
        if (!id) return null
        try {
          const reply = await webFetch(
            `/api/conversations/${encodeURIComponent(id)}/messages`,
            {
              headers: {
                Accept: "application/json",
                Cookie: [
                  `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
                  `orlon_device=${device}`,
                ]
                  .filter(Boolean)
                  .join("; "),
                "X-Orlon-Client": "web",
                "User-Agent": "Orlon-Web",
              },
              cache: "no-store",
              signal: AbortSignal.timeout(10_000),
            }
          )
          if (!reply.ok) return null
          const messages = await reply.json().catch(() => null)
          return legacyFromOldSite(conversation, messages)
        } catch {
          return null
        }
      })
    ).filter((chat): chat is LegacyChat => !!chat)
  } catch {
    return []
  }
}

function mergeChats(chats: LegacyChat[]) {
  const byId = new Map<string, LegacyChat>()
  for (const chat of chats) {
    const previous = byId.get(chat.id)
    if (
      !previous ||
      Date.parse(chat.updatedAt) >= Date.parse(previous.updatedAt)
    ) {
      byId.set(chat.id, chat)
    }
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, MAX_CHATS)
}

/**
 * Bring the person's saved conversations from the account API into the new
 * app. The endpoint is deliberately idempotent: the client skips chats and
 * messages it already has.
 */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)

  const session = await getSession(request)
  if (session.state === "signedOut")
    return fail(401, "Sign in to bring over your chats.")
  if (session.state !== "signedIn")
    return fail(503, "Orlon can't confirm your account right now. Try again.")

  const cached = cache.get(session.token)
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return json(cached.body)
  }

  const { device } = deviceId(request)
  // A read-only staging deployment never pushes the old website's copy into
  // the live account. It still lets testers see what the account already has.
  const readOnly = process.env.ORLON_READ_ONLY === "1"
  const oldSiteSynced = readOnly
    ? true
    : await syncOldWebsite(session.token, device)

  const account = await pullAccountChats(request, session.token)
  if (account.signedOut)
    return fail(401, "Sign in again to bring over your chats.")

  let chats = mergeChats(account.chats)
  if (chats.length === 0 || !oldSiteSynced) {
    chats = mergeChats([
      ...chats,
      ...(await pullOldWebsite(session.token, device)),
    ])
  }

  if (chats.length === 0 && account.unavailable) {
    return fail(
      503,
      "Your old chats couldn't be reached. Try again in a moment."
    )
  }

  const body = { chats }
  // Never cache a temporary empty answer: the next load should be allowed to
  // retry an interrupted sync.
  if (chats.length > 0) {
    if (cache.size > 500) cache.clear()
    cache.set(session.token, { at: Date.now(), body })
  }
  return json(body)
}
