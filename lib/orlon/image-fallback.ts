import { generateUUID } from "@/lib/utils"

const MODEL = "@cf/black-forest-labs/flux-2-klein-9b"

type AiBinding = {
  run: (model: string, input: unknown) => Promise<unknown>
}

async function aiBinding(): Promise<AiBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as
      | { AI?: AiBinding }
      | undefined
    return env?.AI && typeof env.AI.run === "function" ? env.AI : null
  } catch {
    return null
  }
}

function bytesOf(dataUrl: string) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl)
  if (!match) return null
  try {
    const binary = atob(match[2])
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index++)
      bytes[index] = binary.charCodeAt(index)
    return { bytes, type: match[1] }
  } catch {
    return null
  }
}

function dataUrlOf(base64: string) {
  const type = base64.startsWith("iVBOR") ? "image/png" : "image/jpeg"
  return `data:${type};base64,${base64}`
}

export type FallbackImage = {
  id: string
  title: string
  created: number
  src: string
  fallback: true
  model: string
}

/**
 * When Orlon's image service is at capacity, FLUX.2 on Workers AI can still
 * make the picture. It also accepts a reference image, so edits keep working.
 * The returned data URL is self-contained; nothing is written to the primary
 * image store.
 */
export async function generateFallbackImage({
  prompt,
  image,
}: {
  prompt: string
  image?: string | null
}): Promise<FallbackImage | null> {
  const ai = await aiBinding()
  if (!ai) return null

  const form = new FormData()
  form.append("prompt", prompt)
  form.append("width", "1024")
  form.append("height", "1024")
  if (image) {
    const parsed = bytesOf(image)
    if (parsed) {
      form.append(
        "input_image_0",
        new Blob([parsed.bytes], { type: parsed.type }),
        "reference.jpg"
      )
    }
  }

  // The binding cannot read FormData directly; serialize it through a
  // Response so the multipart boundary and content type are generated.
  const serialized = new Response(form)
  const result = (await ai.run(MODEL, {
    multipart: {
      body: serialized.body,
      contentType: serialized.headers.get("content-type"),
    },
  })) as { image?: unknown } | null

  const base64 = typeof result?.image === "string" ? result.image : ""
  if (!base64) return null

  const clean = prompt.trim().replace(/\s+/g, " ")
  return {
    id: generateUUID(),
    title: clean.length > 80 ? `${clean.slice(0, 77)}…` : clean || "Image",
    created: Date.now(),
    src: dataUrlOf(base64),
    fallback: true,
    model: "flux-2-klein-9b",
  }
}
