import { createCipheriv, createDecipheriv, randomBytes } from "crypto"

const ALGORITHM = "aes-256-gcm"

/**
 * The key is resolved lazily. A deployment that does not use stored provider
 * keys should still be able to chat, so a missing key must not break every
 * route at module load; only the key-storage path reports the configuration
 * error.
 */
let cached: Buffer | null = null

function encryptionKey(): Buffer {
  if (cached) return cached
  const configured = process.env.ENCRYPTION_KEY
  if (!configured) {
    throw new Error(
      "API key storage is not configured on this deployment (ENCRYPTION_KEY is missing)."
    )
  }
  const key = Buffer.from(configured, "base64")
  if (key.length !== 32) {
    throw new Error(
      "API key storage is misconfigured (ENCRYPTION_KEY must be 32 bytes)."
    )
  }
  cached = key
  return key
}

const key = () => encryptionKey()

export function encryptKey(plaintext: string): {
  encrypted: string
  iv: string
} {
  const iv = randomBytes(16)
  const cipher = createCipheriv(ALGORITHM, key(), iv)

  let encrypted = cipher.update(plaintext, "utf8", "hex")
  encrypted += cipher.final("hex")
  const authTag = cipher.getAuthTag()
  const encryptedWithTag = encrypted + ":" + authTag.toString("hex")

  return {
    encrypted: encryptedWithTag,
    iv: iv.toString("hex"),
  }
}

export function decryptKey(encryptedData: string, ivHex: string): string {
  const [encrypted, authTagHex] = encryptedData.split(":")
  const iv = Buffer.from(ivHex, "hex")
  const authTag = Buffer.from(authTagHex, "hex")
  const decipher = createDecipheriv(ALGORITHM, key(), iv)
  decipher.setAuthTag(authTag)

  let decrypted = decipher.update(encrypted, "hex", "utf8")
  decrypted += decipher.final("utf8")

  return decrypted
}

export function maskKey(key: string): string {
  if (key.length <= 8) {
    return "*".repeat(key.length)
  }
  return key.slice(0, 4) + "*".repeat(key.length - 8) + key.slice(-4)
}
