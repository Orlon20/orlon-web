import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { getMessageUsage, resolveUsageIdentity } from "./api"

export const dynamic = "force-dynamic"

const json = (body: unknown, status = 200, headers?: HeadersInit) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers,
    },
  })

export async function GET(req: Request) {
  const rl = await checkRateLimit(
    "RATE_API",
    `rate-limits:${clientNetworkKey(req)}`
  )
  if (!rl.success) {
    return json(
      { error: "Too many requests. Try again shortly." },
      429,
      { "Retry-After": "60" }
    )
  }

  try {
    const identity = await resolveUsageIdentity()

    if (identity === "unavailable") {
      return json({ error: "Supabase not available in this deployment." })
    }

    if (identity === "unauthorized") {
      return json({ error: "Unauthorized" }, 401)
    }

    const usage = await getMessageUsage(
      identity.userId,
      identity.isAuthenticated,
      identity.session
    )

    if (!usage) {
      return json({ error: "Supabase not available in this deployment." })
    }

    return json(usage)
  } catch (err: unknown) {
    console.error("Error in rate-limits endpoint:", err)
    return json({ error: "Failed to load usage" }, 500)
  }
}
