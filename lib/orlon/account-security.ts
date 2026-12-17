/**
 * Optional two-factor authentication for Orlon accounts.
 *
 * The Orlon API remains the source of truth for the account itself. This
 * module only stores the extra proof this deployment asks for before it
 * accepts a freshly issued Orlon session: an encrypted TOTP secret, hashed
 * recovery codes, and short-lived cookies for the sign-in step and trusted
 * browsers. It deliberately shares the admin data directory so a deployment
 * that already configured persistent storage needs no extra setup.
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import {
  d1,
  d1GetOrCreate,
  d1Mutate,
  d1Read,
  d1WriteDoc,
} from "@/lib/server/d1"
import {
  consumeRecoveryCode,
  createRecoveryCodes,
  createTotpSecret,
  hashRecoveryCode,
  normalizeRecoveryCode,
  verifyTotp,
} from "../admin/mfa"
import type { OrlonUser } from "./session"

export const MFA_PENDING_COOKIE = "orlon_mfa_pending"
export const MFA_TRUST_COOKIE = "orlon_mfa_trust"

const PENDING_AGE = 10 * 60
const TRUST_AGE = 30 * 86400

export class AccountSecurityError extends Error {}

type AccountMfaRecord = {
  username: string
  secret: string
  recovery: string[]
  enrolledAt: number
  lastStep: number
  lastUsedAt: number
}

type Store = {
  version: 1
  accounts: Record<string, AccountMfaRecord>
}

function emptyStore(): Store {
  return { version: 1, accounts: {} }
}

/** Same persistent location as the admin console unless overridden. */
function dataDir() {
  return (
    process.env.ORLON_ACCOUNT_DATA_DIR?.trim() ||
    process.env.ORLON_ADMIN_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".orlon-admin")
  )
}

const storePath = () => path.join(dataDir(), "account-security.json")
const keyPath = () => path.join(dataDir(), "account-security.key")

function validStore(value: unknown): value is Store {
  if (!value || typeof value !== "object") return false
  const record = value as Partial<Store>
  return (
    record.version === 1 &&
    Boolean(record.accounts && typeof record.accounts === "object")
  )
}

const D1_KEY = "account-security"

async function readStore(): Promise<Store> {
  const db = await d1()
  if (db) {
    const row = await d1Read<Store>(D1_KEY)
    if (row && validStore(row.value)) return row.value
    if (row) {
      throw new AccountSecurityError(
        "The account security store is not in a format this version understands."
      )
    }
    return emptyStore()
  }
  try {
    const text = await readFile(storePath(), "utf8")
    const parsed = JSON.parse(text)
    if (!validStore(parsed)) {
      throw new AccountSecurityError(
        "The account security store is not in a format this version understands."
      )
    }
    return parsed
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyStore()
    throw error
  }
}

async function writeStore(store: Store) {
  const db = await d1()
  if (db) {
    const current = await d1Read<Store>(D1_KEY)
    if (await d1WriteDoc(D1_KEY, store, current?.version ?? null)) return
    throw new AccountSecurityError(
      "The account security store changed while it was saving."
    )
  }
  await mkdir(dataDir(), { recursive: true, mode: 0o700 })
  const temporary = `${storePath()}.${process.pid}.${randomBytes(6).toString("hex")}`
  await writeFile(temporary, JSON.stringify(store, null, 2), { mode: 0o600 })
  await rename(temporary, storePath())
}

let tail: Promise<unknown> = Promise.resolve()
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work)
  tail = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

function mutateStore<T>(work: (store: Store) => Promise<T> | T): Promise<T> {
  return d1().then((db) => {
    if (db) {
      return d1Mutate(D1_KEY, emptyStore(), async (store) => ({
        value: store,
        result: await work(store),
      }))
    }
    return exclusive(async () => {
      const store = await readStore()
      const result = await work(store)
      await writeStore(store)
      return result
    })
  })
}

let keyPromise: Promise<Buffer> | null = null

async function loadSecretKey() {
  const configured = (
    process.env.ORLON_MFA_SECRET || process.env.ORLON_ADMIN_SECRET
  )?.trim()
  if (configured) {
    if (/^[0-9a-f]{64}$/i.test(configured))
      return Buffer.from(configured, "hex")
    const decoded = Buffer.from(configured, "base64")
    if (decoded.length === 32) return decoded
    return createHash("sha256").update(configured).digest()
  }

  const fresh = randomBytes(32)
  if (await d1()) {
    const saved = await d1GetOrCreate(
      "account-security-secret",
      fresh.toString("base64")
    )
    const decoded = Buffer.from(saved, "base64")
    return decoded.length === 32 ? decoded : fresh
  }

  await mkdir(dataDir(), { recursive: true, mode: 0o700 })
  try {
    const saved = (await readFile(keyPath(), "utf8")).trim()
    const decoded = Buffer.from(saved, "base64")
    if (decoded.length === 32) return decoded
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  await writeFile(keyPath(), fresh.toString("base64"), { mode: 0o600 })
  return fresh
}

function secretKey() {
  if (!keyPromise) {
    keyPromise = loadSecretKey().catch((error) => {
      keyPromise = null
      throw error
    })
  }
  return keyPromise
}

async function encrypt(value: string) {
  const key = await secretKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".")
}

async function decrypt(value: string) {
  const [version, iv, tag, payload] = value.split(".")
  if (version !== "v1" || !iv || !tag || !payload) {
    throw new AccountSecurityError(
      "The saved two-factor key could not be read."
    )
  }
  const key = await secretKey()
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(iv, "base64url")
    )
    decipher.setAuthTag(Buffer.from(tag, "base64url"))
    return Buffer.concat([
      decipher.update(Buffer.from(payload, "base64url")),
      decipher.final(),
    ]).toString("utf8")
  } catch {
    throw new AccountSecurityError(
      "The saved two-factor key could not be decrypted. Check ORLON_MFA_SECRET or ORLON_ADMIN_SECRET."
    )
  }
}

function cookie(
  name: string,
  value: string,
  maxAge: number,
  secure = process.env.NODE_ENV === "production"
) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`
}

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie")
  if (!header) return undefined
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="))
      } catch {
        return rest.join("=")
      }
    }
  }
  return undefined
}

export type MfaStatus = {
  enrolled: boolean
  enrolledAt: number | null
  recoveryRemaining: number
  lastUsedAt: number | null
}

export async function accountMfaStatus(id: string): Promise<MfaStatus> {
  const store = await readStore()
  const record = store.accounts[id]
  return {
    enrolled: Boolean(record?.enrolledAt),
    enrolledAt: record?.enrolledAt || null,
    recoveryRemaining: record?.recovery.length ?? 0,
    lastUsedAt: record?.lastUsedAt || null,
  }
}

/** Start setup, reusing an unfinished secret so scanning twice still works. */
export async function createAccountMfaEnrollment(id: string, username: string) {
  return mutateStore(async (store) => {
    const existing = store.accounts[id]
    if (existing && !existing.enrolledAt) {
      return { secret: await decrypt(existing.secret), reused: true }
    }
    if (existing?.enrolledAt) return { secret: "", reused: false }

    const secret = createTotpSecret()
    store.accounts[id] = {
      username,
      secret: await encrypt(secret),
      recovery: [],
      enrolledAt: 0,
      lastStep: 0,
      lastUsedAt: 0,
    }
    return { secret, reused: false }
  })
}

export async function pendingAccountMfaSecret(id: string) {
  const store = await readStore()
  const record = store.accounts[id]
  if (!record || record.enrolledAt) return null
  return decrypt(record.secret)
}

/** Only marks the authenticator as enabled after a real code proves it. */
export async function finishAccountMfaEnrollment(id: string, step: number) {
  const recovery = createRecoveryCodes()
  const saved = await mutateStore((store) => {
    const record = store.accounts[id]
    if (!record || record.enrolledAt) return false
    record.enrolledAt = Date.now()
    record.lastStep = step
    record.lastUsedAt = Date.now()
    record.recovery = recovery.map((code) => hashRecoveryCode(code))
    return true
  })
  return saved ? recovery : null
}

async function verifyTotpForAccount(
  id: string,
  code: string,
  now = Date.now()
) {
  return mutateStore(async (store) => {
    const record = store.accounts[id]
    if (!record || !record.enrolledAt) {
      return { ok: false as const, reason: "not_enrolled" as const }
    }
    const secret = await decrypt(record.secret)
    const result = verifyTotp(secret, code, now)
    if (!result.valid) return { ok: false as const, reason: "invalid" as const }
    if (result.step <= record.lastStep) {
      return { ok: false as const, reason: "replayed" as const }
    }
    record.lastStep = result.step
    record.lastUsedAt = now
    return { ok: true as const, reason: "ok" as const }
  })
}

async function verifyRecoveryForAccount(
  id: string,
  code: string,
  now = Date.now()
) {
  return mutateStore(async (store) => {
    const record = store.accounts[id]
    if (!record || !record.enrolledAt) {
      return { ok: false as const, reason: "not_enrolled" as const }
    }
    const normalized = normalizeRecoveryCode(code)
    if (normalized.length < 8) {
      return { ok: false as const, reason: "invalid" as const }
    }
    const index = consumeRecoveryCode(normalized, record.recovery)
    if (index < 0) return { ok: false as const, reason: "invalid" as const }
    record.recovery.splice(index, 1)
    record.lastUsedAt = now
    return { ok: true as const, reason: "ok" as const }
  })
}

/** Accepts either a six-digit authenticator code or (when permitted) a recovery code. */
export async function verifyAccountMfaCode(
  id: string,
  code: string,
  options?: { allowRecovery?: boolean }
) {
  const allowRecovery = options?.allowRecovery ?? true
  const recovery = allowRecovery && normalizeRecoveryCode(code).length > 7
  return recovery
    ? verifyRecoveryForAccount(id, code)
    : verifyTotpForAccount(id, code)
}

export async function replaceAccountRecoveryCodes(id: string) {
  const codes = createRecoveryCodes()
  const replaced = await mutateStore((store) => {
    const record = store.accounts[id]
    if (!record?.enrolledAt) return false
    record.recovery = codes.map((code) => hashRecoveryCode(code))
    return true
  })
  return replaced ? codes : null
}

export async function disableAccountMfa(id: string) {
  const removed = await mutateStore((store) => {
    if (!store.accounts[id]) return false
    delete store.accounts[id]
    return true
  })
  return removed
}

export function accountOtpauthUrl(secret: string, username: string) {
  const label = encodeURIComponent(`Orlon:${username}`)
  const query = new URLSearchParams({
    secret,
    issuer: "Orlon",
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  })
  return `otpauth://totp/${label}?${query.toString()}`
}

export type PendingMfaChallenge = {
  id: string
  username: string
  token: string
  user: OrlonUser
  pending: boolean
  exp: number
}

/** A fresh Orlon session waiting for the authenticator step. */
export async function pendingMfaCookie(
  challenge: Omit<PendingMfaChallenge, "exp">,
  secure = process.env.NODE_ENV === "production"
) {
  const value = await encrypt(
    JSON.stringify({ ...challenge, exp: Date.now() + PENDING_AGE * 1000 })
  )
  return cookie(MFA_PENDING_COOKIE, value, PENDING_AGE, secure)
}

export async function readPendingMfa(
  request: Request
): Promise<PendingMfaChallenge | null> {
  const raw = readCookie(request, MFA_PENDING_COOKIE)
  if (!raw) return null
  try {
    const parsed = JSON.parse(await decrypt(raw)) as PendingMfaChallenge
    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.username !== "string" ||
      typeof parsed.token !== "string" ||
      !parsed.user ||
      typeof parsed.user.username !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export const clearPendingMfaCookie = (
  secure = process.env.NODE_ENV === "production"
) => cookie(MFA_PENDING_COOKIE, "", 0, secure)

/** A browser the person chose to remember for 30 days. */
export async function trustedDeviceCookie(
  id: string,
  enrolledAt: number,
  secure = process.env.NODE_ENV === "production"
) {
  const payload = {
    v: 1,
    id,
    enrolledAt,
    exp: Date.now() + TRUST_AGE * 1000,
  }
  return cookie(
    MFA_TRUST_COOKIE,
    await encrypt(JSON.stringify(payload)),
    TRUST_AGE,
    secure
  )
}

export async function isTrustedDevice(
  request: Request,
  id: string,
  enrolledAt: number
) {
  const raw = readCookie(request, MFA_TRUST_COOKIE)
  if (!raw) return false
  try {
    const parsed = JSON.parse(await decrypt(raw)) as {
      v?: number
      id?: string
      enrolledAt?: number
      exp?: number
    }
    return (
      parsed.v === 1 &&
      parsed.id === id &&
      parsed.enrolledAt === enrolledAt &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    )
  } catch {
    return false
  }
}

export const clearTrustedDeviceCookie = (
  secure = process.env.NODE_ENV === "production"
) => cookie(MFA_TRUST_COOKIE, "", 0, secure)
