import { fail, json, orlonFetch, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"
import { MAX_FORGET_IDS } from "@/lib/orlon/sync-limits"

export const dynamic = "force-dynamic"

// The account sync store's own id rule and per-request limit.
const ID = /^[A-Za-z0-9._-]{3,64}$/
const PER_PUSH = 60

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
  const body = await readBody(request, 60_000)
  if (
    !Array.isArray(body?.ids) ||
    !body.ids.every((id) => typeof id === "string" && ID.test(id))
  ) {
    return fail(422, "Invalid chat identifiers.")
  }
  const ids = [...new Set<string>(body.ids)]
  if (ids.length > MAX_FORGET_IDS)
    return fail(422, "Too many chats in one request.")
  if (session.state === "unsure")
    return fail(503, "Couldn't check the account. Try again.")
  if (session.state === "signedOut" && !body.username)
    return json({ forgotten: 0, guest: true })
  if (body.username === null && session.state === "signedIn")
    return fail(409, "The active account changed.")
  if (
    session.state !== "signedIn" ||
    (body.username && body.username !== session.user.username)
  ) {
    return fail(401, "Sign in to the same account to delete these chats.")
  }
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
