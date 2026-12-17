import {
  createCipheriv,
  createDecipheriv,
  createHash as nodeHash,
  randomBytes,
} from "node:crypto"
import {
  appendFile,
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import {
  d1,
  d1AuditCount,
  d1AuditLast,
  d1AuditRows,
  d1GetOrCreate,
  d1InsertAudit,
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
} from "./mfa"
import { normalizePermissions, type AdminPermission } from "./permissions"

export type AdminGrant = {
  id: string
  username: string
  name: string | null
  email: string | null
  permissions: AdminPermission[]
  grantedBy: string
  grantedAt: number
  updatedAt: number
}

type MfaRecord = {
  secret: string
  recovery: string[]
  enrolledAt: number
  lastStep: number
  lastUsedAt: number
}

type Store = {
  version: 1
  admins: Record<string, AdminGrant>
  mfa: Record<string, MfaRecord>
}

export type AdminAuditEntry = {
  seq: number
  at: number
  actorId: string
  actorUsername: string
  action: string
  target: string | null
  detail: Record<string, unknown> | null
  prevHash: string
  hash: string
}

export type AdminAudit = {
  entries: AdminAuditEntry[]
  verified: boolean
  brokenAt: number | null
  total: number
}

export class AdminStoreError extends Error {}

function emptyStore(): Store {
  return { version: 1, admins: {}, mfa: {} }
}

export function adminDataDir() {
  return (
    process.env.ORLON_ADMIN_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".orlon-admin")
  )
}

const storePath = () => path.join(adminDataDir(), "access.json")
const auditPath = () => path.join(adminDataDir(), "audit.jsonl")
const secretPath = () => path.join(adminDataDir(), "secret.key")

async function ensureDir() {
  await mkdir(adminDataDir(), { recursive: true, mode: 0o700 })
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

function validStore(value: unknown): value is Store {
  if (!value || typeof value !== "object") return false
  const record = value as Partial<Store>
  return (
    record.version === 1 &&
    Boolean(record.admins && typeof record.admins === "object") &&
    Boolean(record.mfa && typeof record.mfa === "object")
  )
}

const D1_KEY = "admin-access"

async function readStore(): Promise<Store> {
  const db = await d1()
  if (db) {
    const row = await d1Read<Store>(D1_KEY)
    return row && validStore(row.value) ? row.value : emptyStore()
  }
  try {
    const text = await readFile(storePath(), "utf8")
    const parsed = JSON.parse(text)
    return validStore(parsed) ? parsed : emptyStore()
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
    throw new AdminStoreError("The admin store changed while it was saving.")
  }
  await ensureDir()
  const temporary = `${storePath()}.${process.pid}.${randomBytes(6).toString("hex")}`
  await writeFile(temporary, JSON.stringify(store, null, 2), { mode: 0o600 })
  await rename(temporary, storePath())
}

function mutateStore<T>(work: (store: Store) => Promise<T> | T): Promise<T> {
  return d1().then((db) => {
    if (db)
      return d1Mutate(D1_KEY, emptyStore(), async (store) => {
        const before = JSON.stringify(store)
        const result = await work(store)
        const unchanged = JSON.stringify(store) === before
        return { value: store, result, unchanged }
      })
    return exclusive(async () => {
      const store = await readStore()
      const before = JSON.stringify(store)
      const result = await work(store)
      if (JSON.stringify(store) !== before) {
        await writeStore(store)
      }
      return result
    })
  })
}

let keyPromise: Promise<Buffer> | null = null

async function loadSecretKey() {
  const configured = process.env.ORLON_ADMIN_SECRET?.trim()
  if (configured) {
    if (/^[0-9a-f]{64}$/i.test(configured))
      return Buffer.from(configured, "hex")
    const decoded = Buffer.from(configured, "base64")
    if (decoded.length === 32) return decoded
    return nodeHash("sha256").update(configured).digest()
  }

  const fresh = randomBytes(32)
  if (await d1()) {
    const saved = await d1GetOrCreate("admin-secret", fresh.toString("base64"))
    const decoded = Buffer.from(saved, "base64")
    return decoded.length === 32 ? decoded : fresh
  }

  await ensureDir()
  try {
    const saved = (await readFile(secretPath(), "utf8")).trim()
    const decoded = Buffer.from(saved, "base64")
    if (decoded.length === 32) return decoded
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  await writeFile(secretPath(), fresh.toString("base64"), { mode: 0o600 })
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
    throw new AdminStoreError("The saved authenticator key could not be read.")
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
    throw new AdminStoreError(
      "The saved authenticator key could not be decrypted. Check ORLON_ADMIN_SECRET."
    )
  }
}

export async function getGrant(id: string): Promise<AdminGrant | null> {
  const store = await readStore()
  return store.admins[id] ?? null
}

export async function listGrants(): Promise<AdminGrant[]> {
  const store = await readStore()
  return Object.values(store.admins).sort((a, b) => a.grantedAt - b.grantedAt)
}

export async function setGrant(input: {
  id: string
  username: string
  name: string | null
  email: string | null
  permissions: AdminPermission[]
  grantedBy: string
}): Promise<AdminGrant> {
  return mutateStore((store) => {
    const existing = store.admins[input.id]
    const now = Date.now()
    const grant: AdminGrant = {
      id: input.id,
      username: input.username,
      name: input.name,
      email: input.email,
      permissions: normalizePermissions(input.permissions),
      grantedBy: existing?.grantedBy ?? input.grantedBy,
      grantedAt: existing?.grantedAt ?? now,
      updatedAt: now,
    }
    store.admins[input.id] = grant
    return grant
  })
}

export async function removeGrant(id: string) {
  return mutateStore((store) => {
    const existed = Boolean(store.admins[id])
    delete store.admins[id]
    delete store.mfa[id]
    return existed
  })
}

export async function touchGrantIdentity(
  id: string,
  identity: { username: string; name: string | null; email: string | null }
) {
  return mutateStore((store) => {
    const grant = store.admins[id]
    if (!grant) return null
    if (
      grant.username === identity.username &&
      grant.name === identity.name &&
      grant.email === identity.email
    ) {
      return grant
    }
    grant.username = identity.username
    grant.name = identity.name
    grant.email = identity.email
    grant.updatedAt = Date.now()
    return grant
  })
}

export async function mfaState(id: string) {
  const store = await readStore()
  const record = store.mfa[id]
  return {
    enrolled: Boolean(record?.enrolledAt),
    enrolledAt: record?.enrolledAt || null,
    recoveryRemaining: record?.recovery.length ?? 0,
    lastStep: record?.lastStep ?? 0,
  }
}

/** Start authenticator enrollment, reusing an unfinished setup. */
export async function createMfaEnrollment(id: string) {
  return mutateStore(async (store) => {
    const existing = store.mfa[id]
    if (existing && !existing.enrolledAt) {
      return { secret: await decrypt(existing.secret) }
    }
    if (existing?.enrolledAt) return { secret: "" }

    const secret = createTotpSecret()
    store.mfa[id] = {
      secret: await encrypt(secret),
      recovery: [],
      enrolledAt: 0,
      lastStep: 0,
      lastUsedAt: 0,
    }
    return { secret }
  })
}

/**
 * Enrollment is only persisted as "enrolled" after a code proves the person
 * really added the secret to their authenticator. Recovery codes are created
 * at that moment and shown once.
 */
export async function finishMfaEnrollment(id: string, step: number) {
  const recovery = createRecoveryCodes()
  const saved = await mutateStore((store) => {
    const record = store.mfa[id]
    if (!record) return false
    record.enrolledAt = Date.now()
    record.lastStep = step
    record.lastUsedAt = Date.now()
    record.recovery = recovery.map((code) => hashRecoveryCode(code))
    return true
  })
  return saved ? recovery : null
}

export async function pendingMfaSecret(id: string) {
  const store = await readStore()
  const record = store.mfa[id]
  if (!record || record.enrolledAt) return null
  return decrypt(record.secret)
}

export async function verifyTotpForAdmin(
  id: string,
  code: string,
  now = Date.now()
) {
  return mutateStore(async (store) => {
    const record = store.mfa[id]
    if (!record || !record.enrolledAt) {
      return { ok: false as const, reason: "not_enrolled" as const }
    }
    const encryptedSecret = record.secret.startsWith("v1.")
      ? record.secret
      : null
    if (!encryptedSecret) {
      return { ok: false as const, reason: "not_enrolled" as const }
    }
    const secret = await decrypt(encryptedSecret)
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

export async function verifyRecoveryForAdmin(
  id: string,
  code: string,
  now = Date.now()
) {
  return mutateStore(async (store) => {
    const record = store.mfa[id]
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

export async function replaceRecoveryCodes(id: string) {
  const codes = createRecoveryCodes()
  const replaced = await mutateStore((store) => {
    const record = store.mfa[id]
    if (!record?.enrolledAt) return false
    record.recovery = codes.map((code) => hashRecoveryCode(code))
    return true
  })
  return replaced ? codes : null
}

/** The pending secret is already encrypted at rest; this confirms it exists. */
export async function confirmEnrollmentSecret(id: string) {
  return pendingMfaSecret(id)
}

const AUDIT_QUIET_LIMIT = 20_000

function canonical(entry: Omit<AdminAuditEntry, "hash">) {
  return JSON.stringify({
    seq: entry.seq,
    at: entry.at,
    actorId: entry.actorId,
    actorUsername: entry.actorUsername,
    action: entry.action,
    target: entry.target,
    detail: entry.detail,
    prevHash: entry.prevHash,
  })
}

function auditHash(entry: Omit<AdminAuditEntry, "hash">) {
  return nodeHash("sha256").update(canonical(entry)).digest("hex")
}

type D1AuditRow = {
  seq: number
  at: number
  actor_id: string
  actor_username: string
  action: string
  target: string | null
  detail: string | null
  prev_hash: string
  hash: string
}

function auditFromRow(row: D1AuditRow): AdminAuditEntry {
  let detail: Record<string, unknown> | null = null
  if (row.detail) {
    try {
      const parsed = JSON.parse(row.detail)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        detail = parsed as Record<string, unknown>
      }
    } catch {
      detail = null
    }
  }
  return {
    seq: Number(row.seq),
    at: Number(row.at),
    actorId: String(row.actor_id),
    actorUsername: String(row.actor_username),
    action: String(row.action),
    target: row.target ?? null,
    detail,
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  }
}

async function readAuditD1() {
  const rows = await d1AuditRows<D1AuditRow>()
  return rows.map(auditFromRow)
}

async function appendAuditD1(input: {
  actorId: string
  actorUsername: string
  action: string
  target?: string | null
  detail?: Record<string, unknown> | null
}) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const lastRow = await d1AuditLast<D1AuditRow>()
    const last = lastRow ? auditFromRow(lastRow) : null
    if (last) {
      const { hash, ...body } = last
      if (auditHash(body) !== hash) {
        throw new AdminStoreError(
          `The admin audit chain is broken at entry ${last.seq}. Refusing to extend it.`
        )
      }
    }
    const previous = last?.hash ?? ""
    const entry: Omit<AdminAuditEntry, "hash"> = {
      seq: last ? last.seq + 1 : 1,
      at: Date.now(),
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      action: input.action,
      target: input.target ?? null,
      detail: input.detail ?? null,
      prevHash: previous,
    }
    const complete: AdminAuditEntry = { ...entry, hash: auditHash(entry) }
    if (
      await d1InsertAudit({
        seq: entry.seq,
        at: entry.at,
        actorId: entry.actorId,
        actorUsername: entry.actorUsername,
        action: entry.action,
        target: entry.target,
        detail: entry.detail ? JSON.stringify(entry.detail) : null,
        prevHash: entry.prevHash,
        hash: complete.hash,
      })
    ) {
      return complete
    }
  }
  throw new AdminStoreError("The audit log was busy. Try again.")
}

async function readAuditFile(): Promise<AdminAuditEntry[]> {
  try {
    const text = await readFile(auditPath(), "utf8")
    return text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as AdminAuditEntry)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
}

function verifyEntries(entries: AdminAuditEntry[]) {
  let previous = ""
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    if (
      entry.seq !== index + 1 ||
      entry.prevHash !== previous ||
      auditHash({
        seq: entry.seq,
        at: entry.at,
        actorId: entry.actorId,
        actorUsername: entry.actorUsername,
        action: entry.action,
        target: entry.target,
        detail: entry.detail,
        prevHash: entry.prevHash,
      }) !== entry.hash
    ) {
      return index + 1
    }
    previous = entry.hash
  }
  return null
}

export async function appendAudit(input: {
  actorId: string
  actorUsername: string
  action: string
  target?: string | null
  detail?: Record<string, unknown> | null
}) {
  if (await d1()) return appendAuditD1(input)
  return exclusive(async () => {
    await ensureDir()
    const entries = await readAuditFile()
    const broken = verifyEntries(entries)
    if (broken) {
      throw new AdminStoreError(
        `The admin audit chain is broken at entry ${broken}. Refusing to extend it.`
      )
    }
    const previous = entries.at(-1)?.hash ?? ""
    const entry: Omit<AdminAuditEntry, "hash"> = {
      seq: entries.length + 1,
      at: Date.now(),
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      action: input.action,
      target: input.target ?? null,
      detail: input.detail ?? null,
      prevHash: previous,
    }
    const complete: AdminAuditEntry = { ...entry, hash: auditHash(entry) }
    await appendFile(auditPath(), `${JSON.stringify(complete)}\n`, {
      mode: 0o600,
    })
    return complete
  })
}

export async function readAudit(limit = 200): Promise<AdminAudit> {
  if (await d1()) {
    const entries = await readAuditD1()
    const brokenAt = verifyEntries(entries)
    return {
      entries: entries.slice(-Math.max(1, limit)).reverse(),
      verified: brokenAt === null,
      brokenAt,
      total: entries.length,
    }
  }
  return exclusive(async () => {
    const entries = await readAuditFile()
    const brokenAt = verifyEntries(entries)
    return {
      entries: entries.slice(-Math.max(1, limit)).reverse(),
      verified: brokenAt === null,
      brokenAt,
      total: entries.length,
    }
  })
}

export async function auditSize() {
  if (await d1()) return d1AuditCount()
  return (await readAuditFile()).length
}

export { AUDIT_QUIET_LIMIT }
