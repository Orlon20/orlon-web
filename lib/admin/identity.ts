import { accountMfaStatus } from "@/lib/orlon/account-security"
import {
  getSession,
  isSecureRequest,
  type OrlonUser,
} from "@/lib/orlon/session"
import { cookies, headers } from "next/headers"
import { ownerAccountIds } from "./owners"
import {
  ALL_PERMISSIONS,
  expandPermissions,
  normalizePermissions,
  type AdminPermission,
} from "./permissions"
import { readCookie } from "./request"
import { adminSessionCookieName } from "./server"
import { readAdminSession, type StoredAdminSession } from "./session-store"
import {
  getGrant,
  mfaState,
  touchGrantIdentity,
  type AdminGrant,
} from "./store"

export type AdminAccount = {
  username: string
  name: string | null
  email: string | null
  image: string | null
  /** Immutable Orlon account creation timestamp, used in the owner list. */
  created: number
}

export type AdminDeniedReason =
  | "not_admin"
  | "unverified"
  | "no_permissions"
  | "owner_not_configured"
  | "identity_unavailable"

type GateBase = {
  user: AdminAccount | null
  isOwner: boolean
  permissions: AdminPermission[]
  mfaEnabled: boolean
  /** Which record supplies the authenticator: an admin-only one, or the
   * person's existing Orlon account authenticator. */
  mfaSource: "admin" | "account" | null
  mfaEnrolledAt: number | null
  recoveryRemaining: number
  grant: AdminGrant | null
  home: string
}

export type AdminGate =
  | ({ state: "signedOut" } & GateBase)
  | ({ state: "pending" } & GateBase)
  | ({ state: "unsure" } & GateBase)
  | ({ state: "denied"; reason: AdminDeniedReason } & GateBase)
  | ({ state: "mfa_setup" } & GateBase)
  | ({ state: "mfa_required" } & GateBase)
  | ({
      state: "ok"
      session: StoredAdminSession
      sessionExpiresAt: number
      mfaAt: number
    } & GateBase)

const EMPTY_BASE: GateBase = {
  user: null,
  isOwner: false,
  permissions: [],
  mfaEnabled: false,
  mfaSource: null,
  mfaEnrolledAt: null,
  recoveryRemaining: 0,
  grant: null,
  home: "/admin",
}

export { ownerAccountIds } from "./owners"

function accountOf(user: OrlonUser): AdminAccount | null {
  if (typeof user.created !== "number" || !Number.isFinite(user.created)) {
    return null
  }
  return {
    username: user.username,
    name: user.name && user.name.trim() ? user.name.trim() : null,
    email: user.email,
    image: user.image ?? null,
    created: user.created,
  }
}

export function homeFor(
  permissions: Iterable<AdminPermission>,
  isOwner: boolean
) {
  const granted = expandPermissions(permissions)
  if (isOwner || granted.has("overview.view")) return "/admin"
  if (granted.has("analytics.view")) return "/admin/analytics"
  if (granted.has("accounts.view")) return "/admin/users"
  if (granted.has("models.view")) return "/admin/models"
  if (granted.has("controls.view")) return "/admin/settings"
  if (granted.has("audit.view")) return "/admin/audit"
  return "/admin"
}

async function requestFromHeaders() {
  const store = await headers()
  return new Request("http://orlon.local/admin", {
    headers: new Headers(store),
  })
}

async function cookieFrom(request?: Request) {
  const req = request ?? (await requestFromHeaders())
  const secure = isSecureRequest(req)
  for (const name of [
    adminSessionCookieName(secure),
    adminSessionCookieName(!secure),
  ]) {
    const value = readCookie(req, name)
    if (value) return value
  }
  return undefined
}

function userAgentFrom(request: Request) {
  return request.headers.get("user-agent") || ""
}

/**
 * The single server-side answer to "who is this, is this console allowed to
 * exist for them, and have they passed MFA?". Every admin API route calls it
 * again; nothing is trusted from the browser.
 */
export async function getAdminGate(request?: Request): Promise<AdminGate> {
  const req = request ?? (await requestFromHeaders())
  const orlon = await getSession(req)

  if (orlon.state === "signedOut") {
    return { ...EMPTY_BASE, state: "signedOut" }
  }
  if (orlon.state === "unsure") {
    return { ...EMPTY_BASE, state: "unsure" }
  }
  if (orlon.state === "pending") {
    return { ...EMPTY_BASE, state: "pending" }
  }

  const account = accountOf(orlon.user)
  if (!account) {
    return {
      ...EMPTY_BASE,
      user: {
        username: orlon.user.username,
        name: orlon.user.name,
        email: orlon.user.email,
        image: orlon.user.image ?? null,
        created: 0,
      },
      state: "denied",
      reason: "identity_unavailable",
    }
  }

  const owners = ownerAccountIds()
  if (owners.size === 0) {
    return {
      ...EMPTY_BASE,
      user: account,
      state: "denied",
      reason: "owner_not_configured",
    }
  }

  // Email verification is optional: deployments without a verification
  // system can still use the owner allowlist as the admin gate. Opt in when
  // the account system actually sends and confirms verification mail.
  if (
    process.env.ORLON_ADMIN_REQUIRE_VERIFIED === "1" &&
    !orlon.user.verified
  ) {
    return {
      ...EMPTY_BASE,
      user: account,
      state: "denied",
      reason: "unverified",
    }
  }

  const id = String(account.created)
  const isOwner = owners.has(id)
  let grant = isOwner ? null : await getGrant(id)
  if (!isOwner && grant) {
    grant = await touchGrantIdentity(id, {
      username: account.username,
      name: account.name,
      email: account.email,
    })
  }

  const rawPermissions = isOwner
    ? ALL_PERMISSIONS
    : normalizePermissions(grant?.permissions ?? [])
  const permissions = [...expandPermissions(rawPermissions)]
  const home = homeFor(permissions, isOwner)

  if (!isOwner && !grant) {
    return {
      ...EMPTY_BASE,
      user: account,
      isOwner,
      permissions,
      home,
      state: "denied",
      reason: "not_admin",
    }
  }
  if (!isOwner && permissions.length === 0) {
    return {
      ...EMPTY_BASE,
      user: account,
      isOwner,
      permissions,
      grant,
      home,
      state: "denied",
      reason: "no_permissions",
    }
  }

  const adminMfa = await mfaState(id)
  // An administrator who already enabled two-factor authentication in their
  // Orlon account should not be asked to scan a second authenticator. The
  // admin-only record still wins when it exists, so older consoles keep
  // their separate factor.
  const accountMfa = adminMfa.enrolled ? null : await accountMfaStatus(id)
  const mfaEnabled = adminMfa.enrolled || Boolean(accountMfa?.enrolled)
  const base: GateBase = {
    user: account,
    isOwner,
    permissions,
    mfaEnabled,
    mfaSource: adminMfa.enrolled
      ? "admin"
      : accountMfa?.enrolled
        ? "account"
        : null,
    mfaEnrolledAt: adminMfa.enrolledAt || accountMfa?.enrolledAt || null,
    recoveryRemaining: adminMfa.enrolled
      ? adminMfa.recoveryRemaining
      : (accountMfa?.recoveryRemaining ?? 0),
    grant,
    home,
  }

  const token = await cookieFrom(request)
  const found = await readAdminSession(token, userAgentFrom(req))
  if (found && found.session.adminId === id) {
    return {
      ...base,
      state: "ok",
      session: found.session,
      sessionExpiresAt: found.session.expiresAt,
      mfaAt: found.session.mfaAt,
    }
  }

  return {
    ...base,
    state: mfaEnabled ? "mfa_required" : "mfa_setup",
  }
}

export function gateUserAgent(request: Request) {
  return userAgentFrom(request)
}

export function isAdminGateOk(
  gate: AdminGate
): gate is Extract<AdminGate, { state: "ok" }> {
  return gate.state === "ok"
}

export function canAdmin(
  gate: Extract<AdminGate, { state: "ok" }>,
  permission: AdminPermission
) {
  if (gate.isOwner) return true
  return expandPermissions(gate.permissions).has(permission)
}

export function adminSessionToken(request: Request) {
  const secure = isSecureRequest(request)
  for (const name of [
    adminSessionCookieName(secure),
    adminSessionCookieName(!secure),
  ]) {
    const value = readCookie(request, name)
    if (value) return value
  }
  return null
}
