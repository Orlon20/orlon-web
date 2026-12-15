/**
 * Small, server-memory brakes for sign-in and second-factor routes. The owner API
 * already rate-limits by IP; this keeps a broken deployment from becoming a
 * fast local retry loop. Each instance keeps its own counters. Callers pass a
 * scoped key (route + IP + account) so failures and the wait after them stay
 * on the same counter.
 */

type Attempt = {
  times: number[]
  failures: number
  blockedUntil: number
}

const attempts = new Map<string, Attempt>()
const WINDOW = 5 * 60_000
const MAX_ATTEMPTS = 8
const MAX_ENTRIES = 2000

export function clientIp(headers: Headers) {
  const forwarded = headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean)
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    forwarded?.[forwarded.length - 1] ||
    "unknown"
  )
}

export function checkAttempt(key: string) {
  const now = Date.now()
  let entry = attempts.get(key)
  if (!entry) {
    entry = { times: [], failures: 0, blockedUntil: 0 }
    attempts.set(key, entry)
  }
  entry.times = entry.times.filter((time) => now - time < WINDOW)
  if (attempts.size > MAX_ENTRIES) {
    for (const [name, value] of attempts) {
      if (name === key) continue
      const latest = value.times[value.times.length - 1] ?? 0
      if (value.blockedUntil <= now && now - latest >= WINDOW) {
        attempts.delete(name)
      }
    }
    // Hard cap in case an active spray fills the map within one window.
    if (attempts.size > MAX_ENTRIES) {
      for (const name of attempts.keys()) {
        if (name === key) continue
        attempts.delete(name)
        if (attempts.size <= MAX_ENTRIES) break
      }
    }
  }
  if (entry.blockedUntil > now) {
    return {
      blocked: true as const,
      retryAfter: Math.ceil((entry.blockedUntil - now) / 1000),
    }
  }
  if (entry.times.length >= MAX_ATTEMPTS) {
    entry.blockedUntil = now + WINDOW
    return { blocked: true as const, retryAfter: WINDOW / 1000 }
  }
  entry.times.push(now)
  return { blocked: false as const, retryAfter: 0 }
}

/**
 * Slow repeated guesses down. The first few mistakes cost almost nothing;
 * later ones wait progressively longer, up to two seconds per try.
 */
export function noteFailure(key: string) {
  const entry = attempts.get(key)
  if (!entry) return 0
  entry.failures += 1
  return Math.min(2000, 200 * 2 ** Math.min(4, entry.failures - 1))
}

export function clearFailures(key: string) {
  attempts.delete(key)
}

export function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
