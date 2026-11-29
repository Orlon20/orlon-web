import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const ALLOWED_IMAGE = /\.(?:jpe?g|png|webp|gif)(?:\?|$)/i

type WikimediaPage = {
  title?: string
  imageinfo?: Array<{
    thumburl?: string
    url?: string
    descriptionurl?: string
    mime?: string
  }>
}

/**
 * Lightweight same-origin image search for `orlon-images` blocks.
 * Queries Wikimedia Commons (public, no key required) and returns validated
 * https:// image URLs with captions and source links.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const q = (searchParams.get("q") ?? "").trim().slice(0, 120)
  const limit = Math.min(6, Math.max(1, Number(searchParams.get("limit")) || 6))

  if (!q) {
    return NextResponse.json({ items: [] }, { status: 400 })
  }

  try {
    const endpoint = new URL("https://commons.wikimedia.org/w/api.php")
    endpoint.searchParams.set("action", "query")
    endpoint.searchParams.set("generator", "search")
    endpoint.searchParams.set("gsrnamespace", "6")
    endpoint.searchParams.set("gsrsearch", `${q} filetype:bitmap`)
    endpoint.searchParams.set("gsrlimit", String(limit * 2))
    endpoint.searchParams.set("prop", "imageinfo")
    endpoint.searchParams.set("iiprop", "url|mime")
    endpoint.searchParams.set("iiurlwidth", "720")
    endpoint.searchParams.set("format", "json")

    const response = await fetch(endpoint, {
      headers: { "User-Agent": "Orlon-Web/1.0 (https://orlon.org)" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]),
    })
    if (!response.ok) {
      return NextResponse.json({ items: [] })
    }

    const data = (await response.json().catch(() => null)) as {
      query?: { pages?: Record<string, WikimediaPage> }
    } | null
    const pages = Object.values(data?.query?.pages ?? {})

    const items = pages
      .map((page) => {
        const info = page.imageinfo?.[0]
        const rawUrl = info?.thumburl || info?.url || ""
        const mime = info?.mime || ""
        if (!rawUrl.startsWith("https://")) return null
        if (
          !mime.startsWith("image/") ||
          mime === "image/svg+xml" ||
          (!ALLOWED_IMAGE.test(rawUrl) && !mime.startsWith("image/jpeg") && !mime.startsWith("image/png") && !mime.startsWith("image/webp"))
        ) {
          return null
        }
        const caption = (page.title ?? "")
          .replace(/^File:/i, "")
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/[_-]+/g, " ")
          .trim()
          .slice(0, 120)
        const source =
          typeof info?.descriptionurl === "string" &&
          info.descriptionurl.startsWith("https://")
            ? info.descriptionurl
            : null
        return {
          url: rawUrl,
          caption,
          alt: caption || q,
          source,
        }
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .slice(0, limit)

    return NextResponse.json(
      { items },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        },
      }
    )
  } catch {
    return NextResponse.json({ items: [] })
  }
}
