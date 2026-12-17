import { createHash, randomBytes } from "node:crypto"
import { d1, d1Mutate, d1Read } from "@/lib/server/d1"

/**
 * Short-lived administrative sessions. The Orlon account cookie proves who
 * someone is; this token proves they finished the authenticator step for this
 * console. Both are required on every request, and permissions are read from
 * the live store, never from this record.
 *
 * The record lives in D1 in a Worker deployment. An in-memory map cannot be
 * trusted there: requests for one page can land on different isolates, which
 * made a valid sign-in look signed out on the next request. Node development
 * keeps the map for speed.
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

type SessionMap = Map<string, StoredAdminSession>
type SessionDoc = { version: 1; sessions: Record<string, StoredAdminSession> }

const EMPTY: SessionDoc = { version: 1, sessions: {} }
const D1_KEY = "admin-sessions"
const MAX_SESSIONS = 500
const TOUCH_AFTER_MS = 60_000

const globalStore = globalThis as typeof globalThis & {
  __orlonAdminSessions?: SessionMap
}
const memory = (globalStore.__orlonAdminSessions ??= new Map())

const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64url")

const agentHash = (userAgent: string) => digest(userAgent || "unknown")

function sweep(sessions: SessionMap, now = Date.now()) {
  for (const [key, session] of sessions) {
    if (
      session.expiresAt <= now ||
      now - session.lastSeenAt > ADMIN_SESSION_IDLE_MS
    ) {
      sessions.delete(key)
    }
  }
  if (sessions.size > MAX_SESSIONS) {
    const keep = [...sessions.entries()]
      .sort((a, b) => b[1].lastSeenAt - a[1].lastSeenAt)
      .slice(0, MAX_SESSIONS)
    sessions.clear()
    keep.forEach(([key, session]) => sessions.set(key, session))
  }
}

const fromDoc = (doc: SessionDoc | null) =>
  new Map(Object.entries(doc?.sessions || {}))

const toDoc = (sessions: SessionMap): SessionDoc => ({
  version: 1,
  sessions: Object.fromEntries(sessions),
})

async function mutate<T>(
  work: (sessions: SessionMap, now: number) => T | Promise<T>
): Promise<T> {
  const now = Date.now()
  const db = await d1()
  if (!db) {
    const result = await work(memory, now)
    sweep(memory, now)
    return result
  }
  return d1Mutate<SessionDoc, T>(D1_KEY, EMPTY, async (doc) => {
    const sessions = fromDoc(doc)
    sweep(sessions, now)
    const result = await work(sessions, now)
    return { value: toDoc(sessions), result }
  })
}

function freshSession(
  adminId: string,
  username: string,
  userAgent: string,
  now: number
): { token: string; session: StoredAdminSession } {
  const token = randomBytes(32).toString("base64url")
  return {
    token,
    session: {
      adminId,
      username,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + ADMIN_SESSION_TTL_MS,
      mfaAt: now,
      uaHash: agentHash(userAgent),
    },
  }
}

export async function createAdminSession(
  adminId: string,
  username: string,
  userAgent: string
) {
  return mutate((sessions, now) => {
    const created = freshSession(adminId, username, userAgent, now)
    sessions.set(digest(created.token), created.session)
    return created
  })
}

export async function readAdminSession(
  token: string | null | undefined,
  userAgent: string,
  now = Date.now()
) {
  if (!token) return null
  const tokenHash = digest(token)
  const uaHash = agentHash(userAgent)

  const validate = (sessions: SessionMap): StoredAdminSession | null => {
    const session = sessions.get(tokenHash)
    if (!session) return null
    if (
      session.expiresAt <= now ||
      now - session.lastSeenAt > ADMIN_SESSION_IDLE_MS
    ) {
      sessions.delete(tokenHash)
      return null
    }
    // A different browser must not read the session, but it also must not
    // be able to delete the legitimate session by presenting its token.
    if (session.uaHash !== uaHash) return null
    return session
  }

  const db = await d1()
  if (!db) {
    const session = validate(memory)
    if (!session) return null
    if (now - session.lastSeenAt >= TOUCH_AFTER_MS) session.lastSeenAt = now
    return { session, tokenHash }
  }

  const doc = await d1Read<SessionDoc>(D1_KEY)
  const sessions = fromDoc(doc?.value ?? null)
  const session = validate(sessions)
  if (!session) {
    // validate() removes expired records from this copy; persist that only.
    if (doc?.value.sessions?.[tokenHash] && !sessions.has(tokenHash)) {
      await mutate((current) => {
        current.delete(tokenHash)
      })
    }
    return null
  }

  // Keep the idle touch durable, but do not turn every request in the same
  // minute into a write.
  if (now - session.lastSeenAt >= TOUCH_AFTER_MS) {
    const touched = await mutate((current) => {
      const saved = current.get(tokenHash)
      if (!saved) return null
      saved.lastSeenAt = now
      return saved
    })
    return touched ? { session: touched, tokenHash } : null
  }
  return { session, tokenHash }
}

/** Reauthenticating rotates the token, so a captured old token is useless. */
export async function rotateAdminSession(
  oldToken: string,
  adminId: string,
  username: string,
  userAgent: string
) {
  return mutate((sessions, now) => {
    sessions.delete(digest(oldToken))
    const created = freshSession(adminId, username, userAgent, now)
    sessions.set(digest(created.token), created.session)
    return created
  })
}

/** Refresh mfaAt without changing the identity. */
export async function markAdminReauthenticated(
  token: string,
  now = Date.now()
) {
  const tokenHash = digest(token)
  return mutate((sessions) => {
    const session = sessions.get(tokenHash)
    if (!session) return false
    session.mfaAt = now
    session.lastSeenAt = now
    return true
  })
}

export async function deleteAdminSession(token: string | null | undefined) {
  if (!token) return
  const tokenHash = digest(token)
  await mutate((sessions) => {
    sessions.delete(tokenHash)
  })
}

export async function deleteSessionsForAdmin(adminId: string) {
  await mutate((sessions) => {
    for (const [key, session] of sessions) {
      if (session.adminId === adminId) sessions.delete(key)
    }
  })
}

export async function deleteAllAdminSessions() {
  await mutate((sessions) => {
    sessions.clear()
  })
}

export function isRecentAdminAuth(session: StoredAdminSession) {
  return Date.now() - session.mfaAt <= ADMIN_REAUTH_MS
}

export async function adminSessionCount() {
  const now = Date.now()
  const db = await d1()
  if (!db) {
    sweep(memory, now)
    return memory.size
  }
  const doc = await d1Read<SessionDoc>(D1_KEY)
  const sessions = fromDoc(doc?.value ?? null)
  sweep(sessions, now)
  return sessions.size
}
