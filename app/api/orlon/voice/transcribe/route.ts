import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { webFetch } from "@/lib/orlon/legacy-web"
import { fail, readBoundedBytes } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceId,
  SESSION_COOKIE,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/**
 * Speech to text through Orlon: a short WAV recording goes to Orlon's web
 * worker, which transcribes it under the account's voice allowance. Only the
 * text comes back; the audio is never stored here.
 */
const MAX = 4_000_000

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to use voice typing.")
  const audio = await readBoundedBytes(request, MAX)
  if (!audio) return fail(413, "Keep voice recordings under two minutes.")
  const tag = (a: number, b: number) =>
    String.fromCharCode(...audio.subarray(a, b))
  if (audio.length < 44 || tag(0, 4) !== "RIFF" || tag(8, 12) !== "WAVE")
    return fail(400, "A WAV recording is required.")

  const { device } = deviceId(request)
  try {
    const reply = await webFetch(`/api/voice/transcribe`, {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        Accept: "application/json",
        Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${token}`,
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      body: audio,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
    })
    const text = await reply.text()
    if (!reply.ok) {
      let rawMsg: unknown = ""
      let code: string | undefined
      try {
        const data = JSON.parse(text)
        rawMsg = data?.error ?? data?.message ?? ""
        if (typeof data?.code === "string") code = data.code
      } catch {
        // non-JSON upstream error
      }
      return fail(
        reply.status || 502,
        safeUpstreamMessage(rawMsg, { status: reply.status, code })
      )
    }
    return new Response(text, {
      status: reply.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    })
  } catch {
    return fail(503, "Voice typing isn't available right now.")
  }
}
