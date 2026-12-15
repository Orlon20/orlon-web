import { apiFetch } from "@/lib/orlon/api-client"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { fail, readBody } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceId,
  orlonHeaders,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"
// Aura answers in about a second; leave room for a slow first sentence.
export const maxDuration = 120

const MAX = 1500

/**
 * Read a reply aloud through Orlon's own voice allowance. The browser's
 * speech engine is used as a fallback on the client; this route is what makes
 * the speaker reliable in the mobile webview, where that engine often has no
 * voices installed.
 */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to read replies aloud.")

  const body = await readBody(request, 20_000)
  const text = typeof body?.text === "string" ? body.text.trim() : ""
  if (!text) return fail(400, "Nothing to read.")
  if (text.length > MAX)
    return fail(413, "That is too long to read out loud in one go.")

  const { device } = deviceId(request)
  let reply: Response
  try {
    reply = await apiFetch("/v1/speak", {
      method: "POST",
      headers: {
        ...orlonHeaders(device, token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
    })
  } catch {
    return fail(503, "Voice isn't available right now.")
  }

  if (!reply.ok || !reply.body) {
    const raw = await reply.text().catch(() => "")
    let rawMsg: unknown = ""
    let code: string | undefined
    try {
      const data = JSON.parse(raw)
      rawMsg =
        typeof data?.error === "string"
          ? data.error
          : typeof data?.error?.message === "string"
            ? data.error.message
            : ""
      if (typeof data?.code === "string") code = data.code
    } catch {
      // keep empty
    }
    const status = reply.status || 502
    const message = rawMsg
      ? safeUpstreamMessage(rawMsg, { status, code })
      : "Voice isn't available right now."
    return fail(status, message)
  }

  return new Response(reply.body, {
    headers: {
      "Content-Type": reply.headers.get("content-type") || "audio/wav",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
