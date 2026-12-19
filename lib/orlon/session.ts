import { createHash, randomBytes } from "crypto"
import { sameSecret, validateCsrfToken } from "@/lib/csrf"
import { parseKoFiBilling, type KoFiBilling } from "./billing"
import { apiFetch } from "./api-client"

/**
 * Orlon account sessions, mirroring the production web worker's contract:
 * the session token lives only in an HttpOnly cookie; `/v1/auth/me` is the
 * single source of truth for who is signed in and on which plan; a backend
 * hiccup never signs anyone out ("unsure"), only a definite 401 does.
 */

export const SESSION_COOKIE = "orlon_session"
export const DEVICE_COOKIE = "orlon_device"

const TOKEN = /^[A-Za-z0-9._~+/=-]{20,4096}$/
const DEVICE = /^[a-f0-9]{32}$/
const MONTH = 30 * 86400
const PENDING_AGE = 30 * 60
const VERIFY_MS = 60_000
const PLANS = ["free", "plus", "pro"] as const

export type OrlonPlan = (typeof PLANS)[number]

export type OrlonUser = {
  username: string
  /** The account's immutable creation timestamp, used for owner bootstrap. */
  created: number | null
  name: string | null
  email: string | null
  /** Google profile photo, when the account has one. */
  image: string | null
  /** null when the server could not confirm the plan; never a guessed "free". */
  plan: OrlonPlan | null
  planStatus: "active" | "expired" | "free" | null
  planUntil: number | null
  billing?: KoFiBilling | null
  /** "kofi" for a paid membership, "owner" for an Orlon grant. */
  planSource: "kofi" | "owner" | null
  /** The paid plan that recently ended, if any. */
  planLapsed: Exclude<OrlonPlan, "free"> | null
  verified: boolean
  /** Whether a separate Ko-fi payment email can be linked to this account. */
  membershipEmailVerificationAvailable: boolean
  membershipEmailVerified: boolean
}

export type OrlonSession =
  | { state: "signedIn"; token: string; user: OrlonUser }
  | { state: "pending"; token: string; user: OrlonUser }
  | { state: "signedOut" }
  | { state: "unsure" }

type RawUser = Record<string, unknown>

export function publicUser(user: RawUser): OrlonUser {
  const rawPlan = user.plan === "go" ? "plus" : user.plan
  const plan = PLANS.includes(rawPlan as OrlonPlan)
    ? (rawPlan as OrlonPlan)
    : null
  const known = user.planKnown !== false && plan !== null
  const status = user.planStatus
  return {
    username: String(user.username),
    created:
      typeof user.created === "number" && Number.isFinite(user.created)
        ? user.created
        : null,
    name: typeof user.name === "string" && user.name.trim() ? user.name : null,
    email: typeof user.email === "string" ? user.email : null,
    image:
      typeof user.googleImage === "string" && user.googleImage
        ? user.googleImage
        : typeof user.image === "string" && user.image
          ? user.image
          : null,
    // Never guess "free": a legacy payload with no plan fields at all is
    // unconfirmed (null), not Free — the type contract says so and guessing
    // is exactly the "still says I'm free" bug for paid members.
    plan: known ? plan : null,
    planStatus: known
      ? status === "active" || status === "expired" || status === "free"
        ? status
        : plan === "free"
          ? "free"
          : "active"
      : null,
    planUntil:
      known && typeof user.planUntil === "number" ? user.planUntil : null,
    ...(known && Object.hasOwn(user, "billing") ? { billing: parseKoFiBilling(user.billing) } : {}),
    planSource:
      known && (user.planSource === "kofi" || user.planSource === "owner")
        ? user.planSource
        : null,
    planLapsed:
      known && (user.planLapsed === "go" || user.planLapsed === "plus" || user.planLapsed === "pro")
        ? user.planLapsed === "go"
          ? "plus"
          : user.planLapsed
        : null,
    verified: user.verified === true,
    membershipEmailVerificationAvailable:
      user.membershipEmailVerificationAvailable === true,
    membershipEmailVerified: user.membershipEmailVerified === true,
  }
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie")
  if (!header) return undefined
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key !== name) continue
    try {
      return decodeURIComponent(rest.join("="))
    } catch {
      // A malformed percent escape must not turn every request into a 500.
      return rest.join("=")
    }
  }
  return undefined
}

export function sessionToken(request: Request): string | null {
  const token = readCookie(request, SESSION_COOKIE) || ""
  return TOKEN.test(token) ? token : null
}

export function deviceId(request: Request): { device: string; fresh: boolean } {
  const existing = readCookie(request, DEVICE_COOKIE) || ""
  return DEVICE.test(existing)
    ? { device: existing, fresh: false }
    : { device: randomBytes(16).toString("hex"), fresh: true }
}

const secure = () => process.env.NODE_ENV === "production"

/** Whether this request arrived over HTTPS, including behind a proxy. */
export function isSecureRequest(request: Request): boolean {
  // The request URL is set by the runtime, so trust it before a header a
  // client can try to influence.
  try {
    if (new URL(request.url).protocol === "https:") return true
  } catch {
    // fall through to proxy headers
  }
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim()
    .toLowerCase()
  return forwarded === "https"
}
const cookieDomain = () => {
  const value = process.env.ORLON_COOKIE_DOMAIN?.trim()
  return value ? `; Domain=${value}` : ""
}

export function sessionCookie(
  token: string,
  pending = false,
  secureCookie = secure()
) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/${cookieDomain()}; Max-Age=${pending ? PENDING_AGE : MONTH}; HttpOnly; SameSite=Lax${secureCookie ? "; Secure" : ""}`
}

export function clearSessionCookie(secureCookie = secure()) {
  return `${SESSION_COOKIE}=; Path=/${cookieDomain()}; Max-Age=0; HttpOnly; SameSite=Lax${secureCookie ? "; Secure" : ""}`
}

export function deviceCookie(device: string) {
  return `${DEVICE_COOKIE}=${device}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure() ? "; Secure" : ""}`
}

export function orlonHeaders(device: string, token?: string | null) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Quark-Device": device,
    "X-Orlon-Client": "web",
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

// Per server instance: sha256(token) -> verified session, so a burst of
// requests from one page asks Orlon once.
const verified = new Map<
  string,
  { until: number; session: Extract<OrlonSession, { user: OrlonUser }> }
>()
const inflight = new Map<string, Promise<OrlonSession>>()

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex")

export function forgetSession(token: string | null) {
  if (token) verified.delete(digest(token))
}

async function askMe(token: string, device: string): Promise<OrlonSession> {
  const key = digest(token)
  const hit = verified.get(key)
  const fallback = (): OrlonSession =>
    hit && Date.now() < hit.until ? hit.session : { state: "unsure" }
  let reply: Response | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      reply = await apiFetch("/v1/auth/me", {
        headers: orlonHeaders(device, token),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      })
    } catch {
      reply = null
    }
    if (reply && (reply.status === 200 || reply.status === 401)) break
  }

  if (reply?.status === 401) {
    verified.delete(key)
    return { state: "signedOut" }
  }
  if (!reply || reply.status !== 200) {
    return fallback()
  }

  let data: {
    user?: RawUser
    verificationPending?: boolean
    verificationRequired?: boolean
  } = {}
  try {
    data = await reply.json()
  } catch {
    return fallback()
  }
  const raw = data.user
  if (!raw || typeof raw.username !== "string") {
    return fallback()
  }

  const user = publicUser(raw)
  // A pending mailbox only holds a session when the deployment asks for confirmation.
  const required =
    data.verificationRequired === true || raw.verificationRequired === true
  const pending =
    required &&
    (data.verificationPending === true || raw.verificationPending === true)
  const session = pending
    ? ({ state: "pending", token, user } as const)
    : ({ state: "signedIn", token, user } as const)
  if (verified.size >= 500) {
    const oldest = verified.keys().next().value
    if (oldest) verified.delete(oldest)
  }
  // An answer without a confirmed plan is only trusted for a moment.
  const planConfirmed =
    raw.planKnown !== false &&
    (raw.plan === "free" || raw.plan === "go" || raw.plan === "plus" || raw.plan === "pro")
  verified.set(key, {
    until: Date.now() + (planConfirmed ? VERIFY_MS : 3000),
    session,
  })
  return session
}

export async function getSession(
  request: Request,
  { fresh = false } = {}
): Promise<OrlonSession> {
  const token = sessionToken(request)
  if (!token) return { state: "signedOut" }
  const key = digest(token)
  const hit = verified.get(key)
  if (!fresh && hit && Date.now() < hit.until) return hit.session
  const running = inflight.get(key)
  if (running) return running
  const { device } = deviceId(request)
  const promise = askMe(token, device).finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}

/**
 * State-changing account routes accept only same-origin requests carrying a
 * CSRF token that matches the cookie. (The global proxy skips /api routes.)
 */
export function assertSameOrigin(request: Request): string | null {
  const url = new URL(request.url)
  const origin = request.headers.get("origin")
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return "Open Orlon to continue."
  if (origin) {
    // Compare against the host the browser actually used. On a LAN or behind
    // a proxy, Next can still report the internal localhost URL here.
    const host =
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      url.host
    try {
      if (new URL(origin).host !== host) return "Open Orlon to continue."
    } catch {
      return "Open Orlon to continue."
    }
  }
  const header = request.headers.get("x-csrf-token") || ""
  const cookie = readCookie(request, "csrf_token") || ""
  if (!header || !sameSecret(header, cookie) || !validateCsrfToken(header)) {
    return "Your session expired. Refresh the page and try again."
  }
  return null
}

// A soft per-instance brake on password attempts; Orlon's server has its own.
const attempts = new Map<string, number[]>()
export function throttled(request: Request, scope = "account"): boolean {
  // Prefer Cloudflare's edge-set client IP. Falling back to the *last*
  // X-Forwarded-For hop avoids trusting a value the client can prepend.
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean)
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    forwarded?.[forwarded.length - 1] ||
    "-"
  const now = Date.now()
  const key = `${scope}:${ip}`
  const list = (attempts.get(key) || []).filter((t) => now - t < 300_000)
  if (list.length >= 10) return true
  list.push(now)
  attempts.set(key, list)
  if (attempts.size > 2000) attempts.clear()
  return false
}

export function isValidToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value)
}
