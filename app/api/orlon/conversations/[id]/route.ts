import { webFetch } from "@/lib/orlon/legacy-web"
import { fail, json } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceId,
  SESSION_COOKIE,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Deleting a chat here deletes Orlon's copy of it too (chats go through
 * Orlon's pipeline, which keeps the conversation). Same-origin and CSRF
 * checked; Orlon itself checks the conversation belongs to this person.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const { id } = await params
  if (!UUID.test(id)) return fail(422, "That conversation id isn't valid.")
  const token = sessionToken(request)
  const { device } = deviceId(request)
  try {
    const reply = await webFetch(`/api/conversations/${id.toLowerCase()}`, {
      method: "DELETE",
      headers: {
        Accept: "application/json",
        Cookie: [
          `orlon_device=${device}`,
          token ? `${SESSION_COOKIE}=${token}` : "",
        ]
          .filter(Boolean)
          .join("; "),
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    })
    // Already gone counts as deleted.
    if (reply.ok || reply.status === 404) return json({ deleted: true })
    return fail(reply.status, "Orlon couldn't delete its copy of this chat.")
  } catch {
    return fail(503, "Orlon could not be reached.")
  }
}
