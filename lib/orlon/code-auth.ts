import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { d1GetOrCreate, d1Ready } from "../server/d1"
import type { OrlonUser } from "./session"

const CODE_TTL_MS = 90_000
const CLEANUP_MAX_AGE_MS = 10 * 60_000
const CODE_PATTERN = /^[a-f0-9]{32}$/
const VERIFIER_PATTERN = /^[a-f0-9]{64}$/
const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/
const STATE_PATTERN = /^[a-f0-9]{16,64}$/

type StoredAuthCode = {
  encryptedToken: string
  user: OrlonUser
  challenge: string
  expiresAt: number
}

// Local fallback store when D1 is absent (local dev and unit tests).
const memoryCodes = new Map<string, StoredAuthCode>()

function dataDir() {
  return (
    process.env.ORLON_ACCOUNT_DATA_DIR?.trim() ||
    process.env.ORLON_ADMIN_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".orlon-admin")
  )
}

const keyPath = () => path.join(dataDir(), "account-security.key")

let keyPromise: Promise<Buffer> | null = null

async function loadSecretKey(): Promise<Buffer> {
  const configured = (
    process.env.ORLON_MFA_SECRET || process.env.ORLON_ADMIN_SECRET
  )?.trim()
  if (configured) {
    if (/^[0-9a-f]{64}$/i.test(configured)) {
      return Buffer.from(configured, "hex")
    }
    const decoded = Buffer.from(configured, "base64")
    if (decoded.length === 32) return decoded
    return createHash("sha256").update(configured).digest()
  }

  const fresh = randomBytes(32)
  if (await d1Ready()) {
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

async function sealToken(token: string): Promise<string> {
  const key = await secretKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".")
}

async function openToken(sealed: string): Promise<string | null> {
  const [version, iv, tag, payload] = sealed.split(".")
  if (version !== "v1" || !iv || !tag || !payload) return null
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
    return null
  }
}

export function validateBrowserAuthParams(input: {
  challenge?: unknown
  state?: unknown
  port?: unknown
}):
  | { ok: true; challenge: string; state: string; port: number }
  | { ok: false; error: string } {
  const challenge = typeof input.challenge === "string" ? input.challenge.trim() : ""
  const state = typeof input.state === "string" ? input.state.trim() : ""
  const rawPort =
    typeof input.port === "number"
      ? input.port
      : typeof input.port === "string" && /^\d{4,5}$/.test(input.port.trim())
        ? Number(input.port.trim())
        : NaN

  if (!CHALLENGE_PATTERN.test(challenge)) {
    return { ok: false, error: "Invalid PKCE challenge." }
  }
  if (!STATE_PATTERN.test(state)) {
    return { ok: false, error: "Invalid authorization state." }
  }
  if (!Number.isInteger(rawPort) || rawPort < 1024 || rawPort > 65535) {
    return { ok: false, error: "Invalid local callback port." }
  }
  return { ok: true, challenge, state, port: rawPort }
}

export function pkceChallengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url")
}

export async function issueCodeAuthCode(input: {
  token: string
  user: OrlonUser
  challenge: string
  now?: number
}): Promise<string> {
  const now = input.now ?? Date.now()
  const code = randomBytes(16).toString("hex")
  const encryptedToken = await sealToken(input.token)
  const record: StoredAuthCode = {
    encryptedToken,
    user: input.user,
    challenge: input.challenge,
    expiresAt: now + CODE_TTL_MS,
  }

  const db = await d1Ready()
  if (db) {
    await db
      .prepare(
        "DELETE FROM app_state WHERE key LIKE 'code-auth:%' AND updated_at < ?"
      )
      .bind(now - CLEANUP_MAX_AGE_MS)
      .run()
      .catch(() => undefined)
    await db
      .prepare(
        `INSERT INTO app_state (key, value, version, updated_at)
         VALUES (?, ?, 1, ?)`
      )
      .bind(`code-auth:${code}`, JSON.stringify(record), now)
      .run()
    return code
  }

  for (const [k, v] of memoryCodes) {
    if (v.expiresAt <= now) memoryCodes.delete(k)
  }
  memoryCodes.set(code, record)
  return code
}

export async function consumeCodeAuthCode(input: {
  code?: unknown
  verifier?: unknown
  now?: number
}): Promise<
  | { ok: true; token: string; user: OrlonUser }
  | { ok: false; status: number; error: string }
> {
  const code = typeof input.code === "string" ? input.code.trim() : ""
  const verifier = typeof input.verifier === "string" ? input.verifier.trim() : ""
  const now = input.now ?? Date.now()

  if (!CODE_PATTERN.test(code) || !VERIFIER_PATTERN.test(verifier)) {
    return { ok: false, status: 400, error: "Invalid authorization code or verifier." }
  }

  let record: StoredAuthCode | null = null
  const db = await d1Ready()
  if (db) {
    const key = `code-auth:${code}`
    const row = await db
      .prepare("SELECT value FROM app_state WHERE key = ?")
      .bind(key)
      .first<{ value: string }>()
    if (row) {
      const del = await db
        .prepare("DELETE FROM app_state WHERE key = ?")
        .bind(key)
        .run()
      if (Number(del.meta?.changes) === 1) {
        try {
          record = JSON.parse(row.value) as StoredAuthCode
        } catch {
          record = null
        }
      }
    }
  } else {
    record = memoryCodes.get(code) ?? null
    memoryCodes.delete(code)
  }

  if (!record || record.expiresAt <= now) {
    return {
      ok: false,
      status: 401,
      error: "Browser sign-in expired. Start again from Orlon Code.",
    }
  }

  const expected = Buffer.from(record.challenge, "utf8")
  const actual = Buffer.from(pkceChallengeFor(verifier), "utf8")
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return {
      ok: false,
      status: 401,
      error: "Browser sign-in verification failed.",
    }
  }

  const token = await openToken(record.encryptedToken)
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Browser sign-in session could not be verified.",
    }
  }

  return { ok: true, token, user: record.user }
}
