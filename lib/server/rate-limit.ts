/**
 * Cloudflare Workers Rate Limiting helper (free on Workers Paid, no DO calls).
 * Falls back to `{ success: true }` in local Node or when the binding is absent.
 */

type RateLimitBinding = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
}

export type RateLimitBucket = "RATE_AUTH" | "RATE_CHAT" | "RATE_API"

export function clientNetworkKey(request: Request): string {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  if (ip.includes(":")) {
    return ip.split(":").slice(0, 4).join(":") + "::/64"
  }
  return ip
}

export async function checkRateLimit(
  bucket: RateLimitBucket,
  key: string
): Promise<{ success: boolean }> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as
      | Record<string, unknown>
      | undefined
    const limiter = env?.[bucket] as RateLimitBinding | undefined
    if (!limiter || typeof limiter.limit !== "function") {
      return { success: true }
    }
    return await limiter.limit({ key: key.slice(0, 128) })
  } catch {
    return { success: true }
  }
}
