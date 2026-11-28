import { createHash, randomBytes, timingSafeEqual } from "crypto"
import { cookies } from "next/headers"

const CSRF_SECRET = process.env.CSRF_SECRET!

/** Compare two strings without leaking where they differ. */
function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8")
  const right = Buffer.from(b, "utf8")
  return left.length === right.length && timingSafeEqual(left, right)
}

export function generateCsrfToken(): string {
  const raw = randomBytes(32).toString("hex")
  const token = createHash("sha256")
    .update(`${raw}${CSRF_SECRET}`)
    .digest("hex")
  return `${raw}:${token}`
}

export function validateCsrfToken(fullToken: string): boolean {
  const [raw, token] = fullToken.split(":")
  if (!raw || !token) return false
  const expected = createHash("sha256")
    .update(`${raw}${CSRF_SECRET}`)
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
