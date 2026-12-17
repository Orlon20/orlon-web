import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { generateUUID } from "@/lib/utils"
import type { FallbackImage } from "./image-fallback"

function bytesOfDataUrl(dataUrl: string) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl)
  if (!match) return null
  try {
    const buf = Buffer.from(match[2], "base64")
    return { bytes: new Uint8Array(buf), type: match[1] }
  } catch {
    return null
  }
}

function dataUrlFromBase64(base64: string) {
  const type = base64.startsWith("iVBOR")
    ? "image/png"
    : base64.startsWith("UklGR")
      ? "image/webp"
      : "image/jpeg"
  return `data:${type};base64,${base64}`
}

async function resolveImageDataUrl(item: {
  b64_json?: unknown
  url?: unknown
}): Promise<string | null> {
  if (typeof item.b64_json === "string" && item.b64_json.trim()) {
    return dataUrlFromBase64(item.b64_json.trim())
  }
  if (typeof item.url === "string" && /^https:\/\//i.test(item.url.trim())) {
    const res = await fetch(item.url.trim(), {
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return null
    const mime = (res.headers.get("content-type") || "image/png").split(";")[0].trim()
    if (!/^image\//i.test(mime)) return null
    const b64 = Buffer.from(await res.arrayBuffer()).toString("base64")
    return b64 ? `data:${mime};base64,${b64}` : null
  }
  return null
}

/**
 * Generates or edits an image using the configured MartLLM image model.
 * Returns a self-contained data URL so third-party URLs never leak to clients.
 */
export async function generateMartLLMImage({
  model,
  prompt,
  image,
  signal,
}: {
  model: string
  prompt: string
  image?: string | null
  signal?: AbortSignal
}): Promise<FallbackImage | null> {
  const apiKey = await resolveMartLLMApiKey()
  if (!apiKey) return null

  const timeout = AbortSignal.timeout(90_000)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout

  let res: Response
  if (image) {
    const parsed = bytesOfDataUrl(image)
    if (!parsed) return null
    const form = new FormData()
    form.append("model", model)
    form.append("prompt", prompt)
    form.append("n", "1")
    form.append("response_format", "b64_json")
    const ext = parsed.type.includes("png") ? "png" : parsed.type.includes("webp") ? "webp" : "jpg"
    form.append("image", new Blob([parsed.bytes], { type: parsed.type }), `reference.${ext}`)
    res = await fetch(`${MARTLLM_BASE_URL}/images/edits`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      body: form,
      cache: "no-store",
      signal: combined,
    })
  } else {
    res = await fetch(`${MARTLLM_BASE_URL}/images/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model,
        prompt,
        n: 1,
        size: "1024x1024",
        response_format: "b64_json",
      }),
      cache: "no-store",
      signal: combined,
    })
  }

  if (!res.ok) return null
  const json = (await res.json().catch(() => null)) as {
    data?: Array<{ b64_json?: unknown; url?: unknown }>
  } | null
  const first = Array.isArray(json?.data) ? json.data[0] : null
  if (!first) return null

  const src = await resolveImageDataUrl(first)
  if (!src) return null

  const clean = prompt.trim().replace(/\s+/g, " ")
  return {
    id: generateUUID(),
    title: clean.length > 80 ? `${clean.slice(0, 77)}…` : clean || "Image",
    created: Date.now(),
    src,
    fallback: true,
    model: "Orlon",
  }
}
