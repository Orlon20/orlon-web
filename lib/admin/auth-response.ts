import { NextResponse } from "next/server"
import type { AdminGate } from "./identity"
import {
  adminCookieOptions,
  adminSessionCookieName,
  LEGACY_ADMIN_KEY_COOKIE,
} from "./server"

export function authJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  })
}

export function setAdminSession(
  response: NextResponse,
  token: string,
  secure = process.env.NODE_ENV === "production"
) {
  response.cookies.set(
    adminSessionCookieName(secure),
    token,
    adminCookieOptions(secure)
  )
  response.cookies.set(LEGACY_ADMIN_KEY_COOKIE, "", {
    ...adminCookieOptions(secure),
    maxAge: 0,
  })
  return response
}

export function clearAdminSession(
  response: NextResponse,
  secure = process.env.NODE_ENV === "production"
) {
  response.cookies.set(adminSessionCookieName(false), "", {
    ...adminCookieOptions(false),
    maxAge: 0,
  })
  if (secure) {
    response.cookies.set(adminSessionCookieName(true), "", {
      ...adminCookieOptions(true),
      maxAge: 0,
    })
  }
  response.cookies.set(LEGACY_ADMIN_KEY_COOKIE, "", {
    ...adminCookieOptions(secure),
    maxAge: 0,
  })
  return response
}

export function gateFailure(gate: AdminGate) {
  if (gate.state === "ok") return null
  if (gate.state === "signedOut") {
    return {
      status: 401 as const,
      body: {
        error: "Sign in with your Orlon account first.",
        code: "admin_signin_required",
      },
    }
  }
  if (gate.state === "mfa_setup" || gate.state === "mfa_required") {
    return {
      status: 401 as const,
      body: {
        error: "Finish the authenticator step first.",
        code: "admin_mfa_required",
      },
    }
  }
  if (gate.state === "unsure") {
    return {
      status: 503 as const,
      body: {
        error: "Orlon couldn’t confirm your account right now. Try again.",
        code: "admin_unavailable",
      },
    }
  }
  return {
    status: 403 as const,
    body: {
      error: "This account doesn’t have access to the admin console.",
      code: "admin_forbidden",
    },
  }
}
