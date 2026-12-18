import { apiFetch } from "@/lib/orlon/api-client"
import {
  clearCookie,
  RETURN_COOKIE,
  safeReturn,
  VERIFIER_COOKIE,
  withResult,
} from "@/lib/orlon/google"
import { accountMfaChallenge } from "@/lib/orlon/mfa-login"
import {
  clearSessionCookie,
  isSecureRequest,
  publicUser,
  sessionCookie,
} from "@/lib/orlon/session"
import { termsCookie } from "@/lib/orlon/terms"

export const dynamic = "force-dynamic"

const TOKEN = /^[A-Za-z0-9._~+/=-]{20,4096}$/

function cookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="))
      } catch {
        return ""
      }
    }
  }
  return ""
}

/**
 * Google returns here (via Orlon's API) with a one-time code. It is swapped,
 * with the verifier only this browser holds, for an Orlon session.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const back = safeReturn(cookie(request, RETURN_COOKIE))
  const verifier = cookie(request, VERIFIER_COOKIE)
  const code = url.searchParams.get("code") || ""
  const reason = url.searchParams.get("reason") || ""
  let result =
    reason === "verify-existing" ||
    reason === "denied" ||
    reason === "token" ||
    reason === "account" ||
    reason === "link"
      ? reason
      : "error"
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  })
  headers.append("Set-Cookie", clearCookie(VERIFIER_COOKIE))
  headers.append("Set-Cookie", clearCookie(RETURN_COOKIE))

  if (/^[a-f0-9]{64}$/.test(verifier) && /^[a-f0-9]{32}$/.test(code)) {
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
      const data = await reply.json().catch(() => null)
      if (
        reply.ok &&
        typeof data?.token === "string" &&
        TOKEN.test(data.token)
      ) {
        const raw = data?.user as Record<string, unknown> | undefined
        if (raw && typeof raw.username === "string") {
          const user = publicUser(raw)
          const pending =
            raw.verificationRequired === true &&
            raw.verificationPending === true
          let challenge: string | null = null
          // `result` already means "error" before a code is exchanged, so the
          // second-factor check needs its own flag: on a normal success the
          // session must be issued, and only a failed check may block it.
          let mfaChecked = true
          if (!pending) {
            try {
              challenge = await accountMfaChallenge(
                request,
                data.token,
                user,
                false
              )
            } catch {
              // Do not sign anyone in if the second factor can't be checked.
              challenge = null
              mfaChecked = false
            }
          }
          if (challenge) {
            headers.append(
              "Set-Cookie",
              clearSessionCookie(isSecureRequest(request))
            )
            headers.append("Set-Cookie", challenge)
            result = "mfa"
          } else if (mfaChecked) {
            headers.append(
              "Set-Cookie",
              sessionCookie(data.token, pending, isSecureRequest(request))
            )
            headers.append("Set-Cookie", termsCookie())
            result = "ok"
          } else {
            result = "error"
          }
        }
      }
    } catch {
      /* the page explains the failure */
    }
  }
  headers.set("Location", withResult(back, result))
  return new Response(null, { status: 303, headers })
}
