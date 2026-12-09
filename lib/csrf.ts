import { createHash, randomBytes, timingSafeEqual } from "crypto"
import { cookies } from "next/headers"

/**
 * The secret is read lazily so a missing value can never silently fall back
 * to hashing the literal string "undefined" — that would make every token
 * forgeable by anyone who knows the algorithm. Tokens simply fail to
 * validate (and generation throws) until a real secret is configured.
 */
function csrfSecret(): string | null {
  const secret = process.env.CSRF_SECRET
  if (!secret || secret.length < 16) return null
  return secret
}

/** Compare two strings without leaking where they differ. */
export function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8")
  const right = Buffer.from(b, "utf8")
  return left.length === right.length && timingSafeEqual(left, right)
}

export function generateCsrfToken(): string {
  const secret = csrfSecret()
  if (!secret) throw new Error("CSRF_SECRET is not configured")
  const raw = randomBytes(32).toString("hex")
  const token = createHash("sha256")
    .update(`${raw}${secret}`)
    .digest("hex")
  return `${raw}:${token}`
}

export function validateCsrfToken(fullToken: string): boolean {
  const secret = csrfSecret()
  if (!secret) return false
  const [raw, token] = fullToken.split(":")
  if (!raw || !token) return false
  const expected = createHash("sha256")
    .update(`${raw}${secret}`)
    .digest("hex")
  return sameSecret(expected, token)
}

export async function setCsrfCookie() {
  const cookieStore = await cookies()
  const token = generateCsrfToken()
  cookieStore.set("csrf_token", token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  })
}
