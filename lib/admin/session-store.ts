import { createHash, randomBytes } from "node:crypto"

/**
 * Short-lived administrative sessions. The Orlon account cookie proves who
 * someone is; this token proves they finished the authenticator step for this
 * console. Both are required on every request, and permissions are read from
 * the live store, never from this record.
 *
 * The map lives on globalThis so the root layout and API routes share it in a
 * single Node server. Restarting the server signs every admin out.
 */
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60_000
export const ADMIN_SESSION_IDLE_MS = 30 * 60_000
export const ADMIN_REAUTH_MS = 10 * 60_000

export type StoredAdminSession = {
  adminId: string
  username: string
  createdAt: number
  lastSeenAt: number
  expiresAt: number
  mfaAt: number
  uaHash: string
}

type SessionStore = Map<string, StoredAdminSession>

const globalStore = globalThis as typeof globalThis & {
  __orlonAdminSessions?: SessionStore
}
const sessions = (globalStore.__orlonAdminSessions ??= new Map())

const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64url")

const agentHash = (userAgent: string) => digest(userAgent || "unknown")

function sweep(now = Date.now()) {
  for (const [key, session] of sessions) {
    if (
      session.expiresAt <= now ||
      now - session.lastSeenAt > ADMIN_SESSION_IDLE_MS
    ) {
      sessions.delete(key)
    }
  }
  if (sessions.size > 2000) {
    const keep = [...sessions.entries()]
      .sort((a, b) => b[1].lastSeenAt - a[1].lastSeenAt)
      .slice(0, 500)
    sessions.clear()
    keep.forEach(([key, session]) => sessions.set(key, session))
  }
}

export function createAdminSession(
  adminId: string,
  username: string,
  userAgent: string
) {
  const now = Date.now()
  sweep(now)
  const token = randomBytes(32).toString("base64url")
  const session: StoredAdminSession = {
    adminId,
    username,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ADMIN_SESSION_TTL_MS,
    mfaAt: now,
    uaHash: agentHash(userAgent),
  }
  sessions.set(digest(token), session)
  return { token, session }
}

export function readAdminSession(
  token: string | null | undefined,
  userAgent: string,
  now = Date.now()
) {
  if (!token) return null
  const tokenHash = digest(token)
  const session = sessions.get(tokenHash)
  if (!session) return null
  if (
    session.expiresAt <= now ||
    now - session.lastSeenAt > ADMIN_SESSION_IDLE_MS ||
    session.uaHash !== agentHash(userAgent)
  ) {
    sessions.delete(tokenHash)
    return null
  }
  session.lastSeenAt = now
  return { session, tokenHash }
}

/** Reauthenticating rotates the token, so a captured old token is useless. */
export function rotateAdminSession(
  oldToken: string,
  adminId: string,
  username: string,
  userAgent: string
) {
  deleteAdminSession(oldToken)
  return createAdminSession(adminId, username, userAgent)
}

/** Refresh mfaAt without changing the identity. */
export function markAdminReauthenticated(token: string, now = Date.now()) {
  const session = sessions.get(digest(token))
  if (!session) return false
  session.mfaAt = now
  session.lastSeenAt = now
  return true
}

export function deleteAdminSession(token: string | null | undefined) {
  if (!token) return
  sessions.delete(digest(token))
}

export function deleteSessionsForAdmin(adminId: string) {
  for (const [key, session] of sessions) {
    if (session.adminId === adminId) sessions.delete(key)
  }
}

export function deleteAllAdminSessions() {
  sessions.clear()
}

export function isRecentAdminAuth(session: StoredAdminSession) {
  return Date.now() - session.mfaAt <= ADMIN_REAUTH_MS
}

export function adminSessionCount() {
  return sessions.size
}
