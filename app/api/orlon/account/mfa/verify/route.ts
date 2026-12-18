import { ownerAccountIds } from "@/lib/admin/owners"
import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import { adminSessionCookie } from "@/lib/admin/session-cookie"
import { createAdminSession } from "@/lib/admin/session-store"
import { getGrant, mfaState } from "@/lib/admin/store"
import {
  accountMfaStatus,
  clearPendingMfaCookie,
  readPendingMfa,
  trustedDeviceCookie,
  verifyAccountMfaCode,
} from "@/lib/orlon/account-security"
import { errorText, json, orlonFetch, readBody } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  isSecureRequest,
  isValidToken,
  publicUser,
  sessionCookie,
} from "@/lib/orlon/session"
import { termsCookie } from "@/lib/orlon/terms"

export const dynamic = "force-dynamic"

/**
 * Finish a sign-in that paused for two-factor authentication. The Orlon
 * token never reaches the browser until a valid authenticator or recovery
 * code has been checked here.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)

  const pending = await readPendingMfa(request)
  if (!pending) {
    return json(
      {
        error: "That sign-in expired. Sign in again.",
        code: "mfa_expired",
      },
      401,
      [clearPendingMfaCookie(isSecureRequest(request))]
    )
  }

  const ip = clientIp(request.headers)
  const key = `account-mfa-verify:${ip}:${pending.id}`
  const limit = checkAttempt(key)
  if (limit.blocked) {
    return json(
      { error: "Too many attempts. Wait a few minutes and try again." },
      429
    )
  }

  const body = await readBody(request, 2000)
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  const remember = body?.remember === true
  if (!code) return json({ error: "Enter a code to continue." }, 422)

  try {
    const verified = await verifyAccountMfaCode(pending.id, code)
    if (!verified.ok) {
      const wait = noteFailure(key)
      if (wait) await delay(wait)
      return json(
        {
          error:
            verified.reason === "replayed"
              ? "That code was already used. Wait for the next one."
              : "That code didn’t match. Try the current one or a recovery code.",
        },
        401
      )
    }

    // Check the waiting token with Orlon before handing it to the browser.
    const { reply, data } = await orlonFetch(request, "/v1/auth/me", {
      token: pending.token,
    })
    if (!reply) {
      return json({ error: "Orlon can’t connect right now. Try again." }, 503)
    }
    if (reply.status === 401) {
      return json(
        {
          error: "That sign-in expired. Sign in again.",
          code: "mfa_expired",
        },
        401,
        [clearPendingMfaCookie(isSecureRequest(request))]
      )
    }
    if (!reply.ok) {
      return json(
        { error: errorText(data, "Orlon couldn’t finish signing in.") },
        502
      )
    }
    const raw = data.user as Record<string, unknown> | undefined
    if (
      !raw ||
      typeof raw.username !== "string" ||
      !isValidToken(pending.token) ||
      String(publicUser(raw).created) !== pending.id
    ) {
      return json(
        { error: "Orlon couldn’t finish signing in. Try again." },
        502
      )
    }

    const user = publicUser(raw)
    const pendingVerification =
      raw.verificationRequired === true && raw.verificationPending === true
    clearFailures(key)
    const status = await accountMfaStatus(pending.id)
    const cookies = [
      sessionCookie(
        pending.token,
        pendingVerification,
        isSecureRequest(request)
      ),
      termsCookie(),
      clearPendingMfaCookie(isSecureRequest(request)),
    ]
    if (remember && status.enrolledAt) {
      cookies.push(
        await trustedDeviceCookie(
          pending.id,
          status.enrolledAt,
          isSecureRequest(request)
        )
      )
    }
    // The account authenticator has just been proved. If this is an
    // administrator whose console has no separate authenticator, finish the
    // admin sign-in too. Otherwise the console asks for the same code again,
    // which is already spent by the account record and looks like a failure.
    if (!pendingVerification) {
      try {
        const admins = ownerAccountIds()
        const isAdmin =
          admins.has(pending.id) || Boolean(await getGrant(pending.id))
        const separateAdminMfa = (await mfaState(pending.id)).enrolled
        if (isAdmin && !separateAdminMfa) {
          const { token } = await createAdminSession(
            pending.id,
            user.username,
            request.headers.get("user-agent") || ""
          )
          cookies.push(adminSessionCookie(token, isSecureRequest(request)))
        }
      } catch {
        // Admin access is an enhancement here. A failed admin store must
        // never prevent the Orlon account from finishing its own sign-in.
      }
    }
    return json(
      {
        state: pendingVerification ? "pending" : "signedIn",
        user,
      },
      200,
      cookies
    )
  } catch {
    return json({ error: "That sign-in couldn’t finish. Try again." }, 503)
  }
}
