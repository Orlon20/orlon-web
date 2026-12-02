import { worker } from "@/lib/orlon/image-service"
import { fail } from "@/lib/orlon/route-utils"

export const dynamic = "force-dynamic"

/**
 * A picture from the web, relayed through Orlon so the page only ever loads
 * images from its own origin. Orlon's web worker fetches it and refuses
 * anything that is not a public https image; this route only checks the
 * address is https and passes image responses through.
 */
export async function GET(request: Request) {
  const u = new URL(request.url).searchParams.get("u") ?? ""
  let target: URL
  try {
    target = new URL(u)
  } catch {
    return fail(422, "That isn't a picture address.")
  }
  if (target.protocol !== "https:" || u.length > 2000)
    return fail(422, "That isn't a picture address.")

  const reply = await worker(
    request,
    `/api/web-image?u=${encodeURIComponent(target.href)}`,
    { accept: "image/*" }
  ).catch(() => null)
  const type = reply?.headers.get("Content-Type") ?? ""
  if (!reply?.ok || !reply.body || !/^image\//.test(type))
    return fail(502, "That picture isn't available.")
  return new Response(reply.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  })
}
