import {
  createCipheriv,
  createDecipheriv,
  createHash as nodeHash,
  randomBytes,
} from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import {
  d1,
  d1GetOrCreate,
  d1Mutate,
  d1Read,
} from "../server/d1.ts"

/**
 * The TokenRouter platform key as saved in the admin console (/admin/keys).
 *
 * The platform-keys list itself is served by the upstream console API, which
 * does not know this provider, so the dashboard-saved key lives here instead:
 * encrypted at rest in D1 `app_state` (key `platform_tokenrouter_key`) on
 * Workers, or in a 0600 file under ORLON_ADMIN_DATA_DIR locally. Encryption
 * matches lib/admin/store.ts: AES-256-GCM under ORLON_ADMIN_SECRET (with a
 * generated secret persisted alongside, as there).
 *
 * Precedence at runtime: an explicit per-user BYOK key, then this
 * dashboard-saved key, then the TOKENROUTER_API_KEY environment variable.
 * Reverting (DELETE) falls back to the environment key; nothing is ever
 * written back into the environment.
 *
 * Server-only. Never import from client code.
 */

export const TOKENROUTER_PLATFORM_KEY_NAME = "TOKENROUTER_KEY"
export const TOKENROUTER_PLATFORM_KEY_LABEL = "TokenRouter"
export const TOKENROUTER_PLATFORM_KEY_USE =
  "One key for the TokenRouter models: Claude, GPT, Gemini, Grok, DeepSeek and more routed through api.tokenrouter.com."

const D1_KEY = "platform_tokenrouter_key"
const SECRET_D1_KEY = "platform-tokenrouter-key-secret"
const CACHE_MS = 30_000

export type TokenRouterKeyRecord = {
  /** "v1.<iv>.<tag>.<ciphertext>" — base64url parts, AES-256-GCM. */
  encrypted: string
  lastFour: string
  changedAt: number
}

export async function tokenrouterKeyView(
  record: TokenRouterKeyRecord | null
) {
  let readable = false
  if (record !== null) {
    try {
      cachedKey = await secretKey()
      readable = decryptSync(record.encrypted) !== null
    } catch {
      readable = false
    }
  }
  const envKey = envTokenRouterKey()
  return {
    name: TOKENROUTER_PLATFORM_KEY_NAME,
    label: TOKENROUTER_PLATFORM_KEY_LABEL,
    use: TOKENROUTER_PLATFORM_KEY_USE,
    source:
      record !== null
        ? ("dashboard" as const)
        : envKey
          ? ("cloudflare" as const)
          : ("missing" as const),
    lastFour: record !== null ? record.lastFour || null : lastFourOf(envKey),
    changedAt: record?.changedAt ?? null,
    unreadable: record !== null && !readable,
  }
}

function envTokenRouterKey(): string | null {
  const key =
    process.env.TOKENROUTER_API_KEY?.trim() ||
    process.env.TOKEN_ROUTER_API_KEY?.trim()
  return key ? key : null
}

function lastFourOf(key: string | null): string | null {
  if (!key) return null
  return key.length >= 4 ? key.slice(-4) : null
}

async function tryDecrypt(encrypted: string): Promise<string | null> {
  try {
    cachedKey = await secretKey()
    return decryptSync(encrypted)
  } catch {
    return null
  }
}

function dataDir(): string {
  return (
    process.env.ORLON_ADMIN_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".orlon-admin")
  )
}

function recordPath(): string {
  return path.join(dataDir(), "tokenrouter-key.json")
}

function secretPath(): string {
  return path.join(dataDir(), "tokenrouter-key.secret")
}

async function ensureDir() {
  await mkdir(dataDir(), { recursive: true, mode: 0o700 })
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

/** Short-lived cache so chat requests do not hit storage on every turn. */
let cached: { record: TokenRouterKeyRecord | null; at: number } | null = null

function validRecord(value: unknown): value is TokenRouterKeyRecord {
  if (!value || typeof value !== "object") return false
  const r = value as Partial<TokenRouterKeyRecord>
  return (
    typeof r.encrypted === "string" &&
    r.encrypted.startsWith("v1.") &&
    typeof r.lastFour === "string" &&
    typeof r.changedAt === "number" &&
    Number.isFinite(r.changedAt)
  )
}

async function readRecordUncached(): Promise<{
  record: TokenRouterKeyRecord | null
  cacheable: boolean
}> {
  const db = await d1()
  if (db) {
    try {
      const row = await d1Read<TokenRouterKeyRecord>(D1_KEY)
      return {
        record: row && validRecord(row.value) ? row.value : null,
        cacheable: true,
      }
    } catch {
      // Do not poison the cache with null on transient D1 read errors.
      return { record: cached?.record ?? null, cacheable: false }
    }
  }
  try {
    const parsed = JSON.parse(await readFile(recordPath(), "utf8"))
    return { record: validRecord(parsed) ? parsed : null, cacheable: true }
  } catch {
    return { record: null, cacheable: true }
  }
}

export async function readTokenRouterKeyRecord(options?: {
  fresh?: boolean
}): Promise<TokenRouterKeyRecord | null> {
  if (!options?.fresh && cached && Date.now() - cached.at < CACHE_MS) {
    return cached.record
  }
  const { record, cacheable } = await readRecordUncached()
  if (cacheable) cached = { record, at: Date.now() }
  return record
}

export async function saveTokenRouterKey(
  value: string
): Promise<TokenRouterKeyRecord> {
  const trimmed = value.trim()
  if (!trimmed) throw new Error("The TokenRouter key is empty.")
  if (trimmed.length > 2048) throw new Error("That key looks too long to save.")
  const record: TokenRouterKeyRecord = {
    encrypted: await encrypt(trimmed),
    lastFour: lastFourOf(trimmed) ?? "",
    changedAt: Date.now(),
  }
  await writeRecord(record)
  cached = { record, at: Date.now() }
  return record
}

export async function deleteTokenRouterKey(): Promise<boolean> {
  const existed = (await readTokenRouterKeyRecord({ fresh: true })) !== null
  await writeRecord(null)
  cached = { record: null, at: Date.now() }
  return existed
}

/**
 * The dashboard-saved key, decrypted, or null when none is saved (or the
 * saved value can no longer be read — the environment key then stays as the
 * fallback, matching the panel's "unreadable" warning).
 */
export async function dashboardTokenRouterKey(): Promise<string | null> {
  const record = await readTokenRouterKeyRecord()
  if (!record) return null
  return await tryDecrypt(record.encrypted)
}

async function writeRecord(record: TokenRouterKeyRecord | null) {
  const db = await d1()
  if (db) {
    await d1Mutate<TokenRouterKeyRecord | null, void>(D1_KEY, null, () => ({
      value: record,
      result: undefined,
    }))
    return
  }
  await exclusive(async () => {
    await ensureDir()
    const temporary = `${recordPath()}.${process.pid}.${randomBytes(6).toString("hex")}`
    if (record === null) {
      await writeFile(temporary, "null", { mode: 0o600 })
    } else {
      await writeFile(temporary, JSON.stringify(record), { mode: 0o600 })
    }
    await rename(temporary, recordPath())
  })
}

// --- Encryption (mirrors lib/admin/store.ts) -------------------------------

let keyPromise: Promise<Buffer> | null = null

async function loadSecretKey(): Promise<Buffer> {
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
    const saved = await d1GetOrCreate(SECRET_D1_KEY, fresh.toString("base64"))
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

function secretKey(): Promise<Buffer> {
  if (!keyPromise) {
    keyPromise = loadSecretKey().catch((error) => {
      keyPromise = null
      throw error
    })
  }
  return keyPromise
}

async function encrypt(value: string): Promise<string> {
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

/** Key material, cached after the first async load. */
let cachedKey: Buffer | null = null

function decryptSync(value: string): string {
  const [version, iv, tag, payload] = value.split(".")
  if (version !== "v1" || !iv || !tag || !payload) {
    throw new Error("The saved TokenRouter key is not in the expected format.")
  }
  if (!cachedKey) {
    throw new Error("The TokenRouter key material is not loaded yet.")
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    cachedKey,
    Buffer.from(iv, "base64url")
  )
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([
    decipher.update(Buffer.from(payload, "base64url")),
    decipher.final(),
  ]).toString("utf8")
}
