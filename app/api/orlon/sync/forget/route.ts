import { fail, json, orlonFetch, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

// The account sync store's own id rule and per-request limit.
const ID = /^[A-Za-z0-9._-]{3,64}$/
const PER_PUSH = 60
const MAX_IDS = 600

/**
 * Mark chats deleted in the account's sync store. The store keeps a
 * tombstone, so the deletion reaches the person's other devices and the
 * chat is not brought back by the next sync. Signed-in only; a guest has no
 * synced copy to remove.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  const session = await getSession(request)
  if (session.state !== "signedIn") return json({ forgotten: 0 })

  const body = await readBody(request, 60_000)
  const ids = [
    ...new Set(
      (Array.isArray(body?.ids) ? body.ids : []).filter(
        (id: unknown): id is string => typeof id === "string" && ID.test(id)
      )
    ),
  ].slice(0, MAX_IDS)
  if (ids.length === 0) return json({ forgotten: 0 })

  const updated = Date.now()
  let forgotten = 0
  for (let at = 0; at < ids.length; at += PER_PUSH) {
    const chats = ids
      .slice(at, at + PER_PUSH)
      .map((id) => ({ id, updated, deleted: true }))
    const { reply } = await orlonFetch(request, "/v1/sync", {
      method: "POST",
      token: session.token,
      // Nothing newer than "now" exists, so no changes come back.
      body: { since: Number.MAX_SAFE_INTEGER, chats },
    })
    if (!reply?.ok)
      return fail(503, "Orlon couldn't remove every synced copy. Try again.")
    forgotten += chats.length
  }
  return json({ forgotten })
}
