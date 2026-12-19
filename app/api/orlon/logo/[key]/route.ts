import { apiFetch } from "@/lib/orlon/api-client"
import { resolveLogoKey } from "@/lib/orlon/logo-key"

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const { key } = await params

  if (!KEY_PATTERN.test(key)) {
    return new Response("Not found", { status: 404 })
  }

  try {
    const response = await apiFetch(`/v1/logo/${resolveLogoKey(key)}`, {
      headers: { Accept: "image/webp,image/png,image/*" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    })
    const contentType = response.headers.get("content-type") || ""

    if (!response.ok || !contentType.startsWith("image/")) {
      return new Response("Not found", { status: 404 })
    }

    const image = await response.arrayBuffer()

    return new Response(image, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    })
  } catch {
    return new Response("Not found", { status: 404 })
  }
}
