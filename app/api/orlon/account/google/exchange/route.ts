import { apiFetch } from "@/lib/orlon/api-client"
import { accountMfaChallenge } from "@/lib/orlon/mfa-login"
import { fail, readBody } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  clearSessionCookie,
  isSecureRequest,
  publicUser,
  sessionCookie,
  throttled,
} from "@/lib/orlon/session"
import { termsCookie } from "@/lib/orlon/terms"

export const dynamic = "force-dynamic"

const TOKEN = /^[A-Za-z0-9._~+/=-]{20,4096}$/

/** Exchanges a one-time Google OAuth code from the Android app for a WebView session cookie. */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  if (throttled(request)) return fail(429, "Too many tries. Wait a minute.")

  const body = await readBody(request, 1000)
  const code = typeof body?.code === "string" ? body.code : ""
  const verifier = typeof body?.verifier === "string" ? body.verifier : ""
  if (!/^[a-f0-9]{32}$/.test(code) || !/^[a-f0-9]{64}$/.test(verifier)) {
    return fail(400, "That sign-in expired. Try again.")
  }

  let data: Record<string, unknown> | null = null
  try {
    const reply = await apiFetch("/v1/auth/exchange", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ code, verifier }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    if (!reply.ok) {
      return fail(400, "That sign-in expired. Try again.")
    }
    data = (await reply.json().catch(() => null)) as Record<string, unknown> | null
  } catch {
    return fail(502, "Could not finish Google sign-in. Try again.")
  }

  if (typeof data?.token !== "string" || !TOKEN.test(data.token)) {
    return fail(400, "Could not finish Google sign-in. Try again.")
  }

  const raw = data.user as Record<string, unknown> | undefined
  if (!raw || typeof raw.username !== "string") {
    return fail(400, "Could not finish Google sign-in. Try again.")
  }

  const user = publicUser(raw)
  const pending =
    raw.verificationRequired === true && raw.verificationPending === true
  let challenge: string | null = null
  let mfaChecked = true
  if (!pending) {
    try {
      challenge = await accountMfaChallenge(request, data.token, user, false)
    } catch {
      challenge = null
      mfaChecked = false
    }
  }

  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })

  if (challenge) {
    headers.append("Set-Cookie", clearSessionCookie(isSecureRequest(request)))
    headers.append("Set-Cookie", challenge)
    return new Response(JSON.stringify({ ok: true, result: "mfa" }), { headers })
  }

  if (!mfaChecked) {
    return fail(502, "Could not finish Google sign-in. Try again.")
  }

  headers.append(
    "Set-Cookie",
    sessionCookie(data.token, pending, isSecureRequest(request))
  )
  headers.append("Set-Cookie", termsCookie())
  return new Response(JSON.stringify({ ok: true, result: "ok" }), { headers })
}
