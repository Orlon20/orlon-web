import { worker } from "@/lib/orlon/image-service"
import { fail, json } from "@/lib/orlon/route-utils"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

export const dynamic = "force-dynamic"

const KINDS = new Set([
  "product",
  "place",
  "hotel",
  "restaurant",
  "vehicle",
  "destination",
  "other",
])

/** The worker's picture address, served through this app's own relay. */
const relay = (value: unknown) =>
  typeof value === "string" && value.startsWith("/api/web-image?u=")
    ? value.replace("/api/web-image?u=", "/api/orlon/web-image?u=")
    : null

/**
 * One verified picture for one item in an answer (a product, place, hotel…).
 * Orlon's web worker finds it and keeps it only when it is clearly that exact
 * item; otherwise the card stays text-only. Loaded after the answer, so it
 * never delays the reply.
 */
export async function GET(request: Request) {
  // Each uncached name costs a worker-side web search and verification, so
  // cap how often one network can ask for new pictures.
  const rl = await checkRateLimit(
    "RATE_API",
    `item-image:${clientNetworkKey(request)}`
  )
  if (!rl.success) return fail(429, "Too many pictures. Try again shortly.")
  const url = new URL(request.url)
  const name = (url.searchParams.get("name") ?? "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, 100)
  const kind = url.searchParams.get("kind") ?? "product"
  if (name.length < 2) return fail(422, "Say which item.")
  const query = new URLSearchParams({
    name,
    kind: KINDS.has(kind) ? kind : "product",
  })
  const reply = await worker(request, `/api/item-image?${query}`).catch(
    () => null
  )
  if (!reply?.ok) return json({ name, image: null })
  const data = (await reply.json().catch(() => null)) as Record<
    string,
    unknown
  > | null
  const image = relay(data?.image)
  const body = image
    ? {
        name,
        image,
        thumb: relay(data?.thumb) ?? image,
        page:
          typeof data?.page === "string" && data.page.startsWith("https://")
            ? data.page
            : null,
        site: typeof data?.site === "string" ? data.site.slice(0, 80) : "",
      }
    : { name, image: null }
  // The same item gets the same picture all day; let the browser keep it.
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": image ? "private, max-age=86400" : "no-store",
    },
  })
}
