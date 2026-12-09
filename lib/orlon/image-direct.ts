import { generateUUID } from "@/lib/utils"
import type { FallbackImage } from "./image-fallback"

/**
 * Local development only. The image worker (`orlon-web`) has no public
 * address; production reaches it over the private `WEB` service binding,
 * which `next dev` does not have. So in development an image goes straight
 * to the image API (`/v1/image` on quark-proxy, which local chat already
 * uses) and comes back inline, the same shape as the Workers AI fallback.
 * Nothing is saved to the image library on this path.
 */
export type DirectResult =
  | { ok: true; image: FallbackImage }
  | { ok: false; status: number; body: Record<string, unknown> }

type Fetcher = (path: string, init: RequestInit & { headers: Record<string, string> }) => Promise<Response>

function base64Of(image: string) {
  const comma = image.indexOf(",")
  return image.startsWith("data:") && comma > 0 ? image.slice(comma + 1) : image
}

function dataUrlOf(base64: string) {
  const type = base64.startsWith("iVBOR")
    ? "image/png"
    : base64.startsWith("UklGR")
      ? "image/webp"
      : "image/jpeg"
  return `data:${type};base64,${base64}`
}

export async function generateDirectImage({
  prompt,
  image,
  token,
  signal,
  fetcher,
}: {
  prompt: string
  image?: string | null
  token: string
  signal?: AbortSignal
  fetcher: Fetcher
}): Promise<DirectResult> {
  const reply = await fetcher("/v1/image", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, ...(image ? { image: base64Of(image) } : {}) }),
    signal,
  })
  const body = ((await reply.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const base64 = typeof body.image === "string" ? body.image : ""
  if (!reply.ok || !base64) {
    return {
      ok: false,
      status: reply.ok ? 502 : reply.status,
      body: reply.ok ? { error: "The image service returned no picture." } : body,
    }
  }
  const clean = prompt.trim().replace(/\s+/g, " ")
  return {
    ok: true,
    image: {
      id: generateUUID(),
      title: clean.length > 80 ? `${clean.slice(0, 77)}…` : clean || "Image",
      created: Date.now(),
      src: dataUrlOf(base64),
      fallback: true,
      model: typeof body.model === "string" ? body.model : "Orlon",
    },
  }
}
