import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export function base32Encode(bytes: Uint8Array) {
  let bits = 0
  let value = 0
  let output = ""
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31]
  return output
}

export function base32Decode(input: string) {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "")
  let bits = 0
  let value = 0
  const output: number[] = []
  for (const character of clean) {
    const index = ALPHABET.indexOf(character)
    if (index < 0) continue
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(output)
}

export function createTotpSecret() {
  return base32Encode(randomBytes(20))
}

export function totpStep(now = Date.now()) {
  return Math.floor(now / 30_000)
}

export function totpCode(secret: string, step: number, digits = 6) {
  const key = base32Decode(secret)
  if (!key.length) return ""
  const buffer = Buffer.alloc(8)
  buffer.writeBigUInt64BE(BigInt(step))
  const digest = createHmac("sha1", key).update(buffer).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)
  return String(binary % 10 ** digits).padStart(digits, "0")
}

function same(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Accept the current 30-second window and one on either side for clock drift.
 * The matched step is returned so the caller can reject a replay.
 */
export function verifyTotp(
  secret: string,
  code: string,
  now = Date.now(),
  window = 1
) {
  const entered = code.replace(/\D/g, "")
  if (entered.length !== 6) return { valid: false as const, step: 0 }
  const current = totpStep(now)
  for (let offset = -window; offset <= window; offset++) {
    const step = current + offset
    if (same(totpCode(secret, step), entered)) {
      return { valid: true as const, step }
    }
  }
  return { valid: false as const, step: 0 }
}

export function otpauthUrl(secret: string, account: string) {
  const label = encodeURIComponent(`Orlon Admin:${account}`)
  const query = new URLSearchParams({
    secret,
    issuer: "Orlon Admin",
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  })
  return `otpauth://totp/${label}?${query.toString()}`
}

export function createRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(10)
    let value = ""
    for (const byte of bytes)
      value += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]
    return `${value.slice(0, 5)}-${value.slice(5, 10)}`
  })
}

export function normalizeRecoveryCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

export function hashRecoveryCode(value: string) {
  return createHash("sha256").update(normalizeRecoveryCode(value)).digest("hex")
}

export function recoveryCodeMatches(value: string, hashes: string[]) {
  const hash = hashRecoveryCode(value)
  return hashes.some((candidate) => same(candidate, hash))
}

/** Returns the index of the used code, or -1. */
export function consumeRecoveryCode(value: string, hashes: string[]) {
  const hash = hashRecoveryCode(value)
  return hashes.findIndex((candidate) => same(candidate, hash))
}
