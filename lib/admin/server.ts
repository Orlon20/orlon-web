import { apiFetch } from "@/lib/orlon/api-client"
import type { NextResponse } from "next/server"

export { adminPath } from "./paths"

/**
 * The owner API key is a deployment secret used only by the Next server to
 * talk to /v1/console. It is never sent to a browser and is not an admin
 * login method.
 */
export const ADMIN_API_ORIGIN = (
  process.env.ORLON_ADMIN_API_ORIGIN || "https://api.orlon.org"
).replace(/\/$/, "")

const SECURE_ADMIN_SESSION_COOKIE = "__Host-orlon_admin_session"
const INSECURE_ADMIN_SESSION_COOKIE = "orlon_admin_session"

export function adminSessionCookieName(
  secure = process.env.NODE_ENV === "production"
) {
  return secure ? SECURE_ADMIN_SESSION_COOKIE : INSECURE_ADMIN_SESSION_COOKIE
}

/** The previous console put the key itself in this cookie. Clear it. */
export const LEGACY_ADMIN_KEY_COOKIE = "orlon_admin_key"

export function adminCookieOptions(
  secure = process.env.NODE_ENV === "production"
) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure,
    path: "/",
    maxAge: 8 * 60 * 60,
    priority: "high" as const,
  }
}

export class AdminApiError extends Error {
  status: number
  code: string

  constructor(message: string, status = 0, code = "") {
    super(message)
    this.status = status
    this.code = code
  }
}

export function ownerApiKey() {
  const key = process.env.ORLON_ADMIN_KEY?.trim()
  if (!key) {
    throw new AdminApiError(
      "The owner API key is not configured on the server.",
      503,
      "not_configured"
    )
  }
  return key
}

export async function adminApi<T>(
  key: string,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  let response: Response
  try {
    const reqInit: RequestInit = {
      method: init.method || "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${key}`,
        ...(init.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body:
        init.body === undefined
          ? undefined
          : typeof init.body === "string"
            ? init.body
            : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }
    response = process.env.ORLON_ADMIN_API_ORIGIN
      ? await fetch(`${ADMIN_API_ORIGIN}/v1/console${path}`, reqInit)
      : await apiFetch(`/v1/console${path}`, reqInit)
  } catch {
    throw new AdminApiError(
      "The admin API can’t be reached right now. Try again.",
      503,
      "unreachable"
    )
  }

  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }

  if (!response.ok) {
    const error = data as {
      error?: unknown
      message?: unknown
      code?: unknown
    } | null
    const message =
      response.status === 401
        ? "The owner API rejected the server’s key."
        : typeof error?.error === "string"
          ? error.error
          : typeof error?.message === "string"
            ? error.message
            : "The admin API couldn’t do that."
    throw new AdminApiError(
      message,
      response.status,
      typeof error?.code === "string" ? error.code : ""
    )
  }

  return data as T
}

export function clearLegacyCookies(response: NextResponse) {
  response.cookies.set(LEGACY_ADMIN_KEY_COOKIE, "", {
    ...adminCookieOptions(),
    maxAge: 0,
  })
  return response
}
