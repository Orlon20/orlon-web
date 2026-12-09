import { webFetch } from "@/lib/orlon/legacy-web"
import { readBoundedResponse } from "@/lib/orlon/route-utils"

export const dynamic = "force-dynamic"

const HOST =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const MAX = 320_000

/**
 * A site's own icon, for recommendation lists. The original web Worker
 * already fetches and caches these safely (HTTPS only, declared icons first,
 * raster only); this route keeps the browser on Orlon's origin.
 */
export async function GET(request: Request) {
  const domain = (new URL(request.url).searchParams.get("domain") || "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
  if (!HOST.test(domain)) {
    return new Response(null, { status: 404 })
  }

  try {
    const reply = await webFetch(
      `/api/logo?domain=${encodeURIComponent(domain)}`,
      {
        headers: { Accept: "image/png,image/webp,image/*;q=0.8" },
        signal: AbortSignal.timeout(8000),
      }
    )
    const type = (reply.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase()
    if (!reply.ok || !type.startsWith("image/")) {
      await reply.body?.cancel().catch(() => {})
      // A miss may be temporary (the site could add an icon): retry soon
      // instead of pinning the 404 for a day. Successes below stay long-lived.
      return new Response(null, {
        status: 404,
        headers: { "Cache-Control": "public, max-age=300" },
      })
    }
    const length = Number(reply.headers.get("content-length") || 0)
    if (length > MAX) {
      await reply.body?.cancel().catch(() => {})
      return new Response(null, { status: 404 })
    }
    // Count the stream itself: a chunked body with no length header must not
    // be buffered in full before the cap is enforced.
    const image = await readBoundedResponse(reply, MAX)
    if (!image) return new Response(null, { status: 404 })
    return new Response(image, {
      headers: {
        "Content-Type": type,
        "Cache-Control":
          "public, max-age=604800, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
