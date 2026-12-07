/**
 * Cloudflare Workers Rate Limiting helper (free on Workers Paid, no DO calls).
 * Falls back to `{ success: true }` in local Node or when the binding is absent.
 */

type RateLimitBinding = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
}

export type RateLimitBucket = "RATE_AUTH" | "RATE_CHAT" | "RATE_API"

export function clientNetworkKey(request: Request): string {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean)
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    forwarded?.[forwarded.length - 1] ||
    "unknown"
  if (ip.includes(":")) {
    // Expand a compressed IPv6 address so the first four groups are real,
    // then bucket the /64 rather than an accidental supernet.
    const [head, tail] = ip.split("::")
    const left = head ? head.split(":") : []
    const right = tail ? tail.split(":") : []
    const fill = Math.max(0, 8 - left.length - right.length)
    const groups = [...left, ...Array(fill).fill("0"), ...right]
    return groups.slice(0, 4).join(":") + "::/64"
  }
  return ip
}

export async function checkRateLimit(
  bucket: RateLimitBucket,
  key: string
): Promise<{ success: boolean }> {
  let env: Record<string, unknown> | undefined
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    env = getCloudflareContext()?.env as Record<string, unknown> | undefined
  } catch {
    // No Workers runtime at all (local Node, tests). Nothing to bind to.
    return { success: true }
  }
  const limiter = env?.[bucket] as RateLimitBinding | undefined
  if (!limiter || typeof limiter.limit !== "function") {
    // Inside Workers a missing binding is a deployment bug. Security-sensitive
    // buckets fail closed so a misconfigured deploy cannot silently remove
    // login and sign-up throttling. Local runs never reach this branch.
    if (process.env.NODE_ENV === "production") {
      console.error(`[rate-limit] ${bucket} binding is missing`)
      return { success: false }
    }
    return { success: true }
  }
  try {
    return await limiter.limit({ key: key.slice(0, 128) })
  } catch {
    // A broken limiter must not silently remove throttling: fail closed in
    // production, stay permissive in local runs and tests.
    if (process.env.NODE_ENV === "production") {
      console.error(`[rate-limit] ${bucket} failed`)
      return { success: false }
    }
    return { success: true }
  }
}
