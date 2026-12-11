import { keepAlive } from "@/lib/server/background"

/**
 * Small gallery previews.
 *
 * The gallery stores one full-size picture per post and serves it for
 * thumbnails too, so a page of twenty cost about 10 MB. Each picture is
 * reduced once and the small copy kept, so it is paid for a single time.
 * Outside Workers, or if reducing fails, the original is served as before.
 */
const WIDTH = 640
const KEEP_SECONDS = 60 * 60 * 24 * 60

type Images = {
  input: (stream: ReadableStream) => {
    transform: (options: { width: number; fit: "scale-down" }) => {
      output: (options: {
        format: "image/webp"
        quality: number
      }) => Promise<{ response: () => Response }>
    }
  }
}
type Store = {
  get: (key: string, type: "arrayBuffer") => Promise<ArrayBuffer | null>
  put: (
    key: string,
    value: ArrayBuffer,
    options: { expirationTtl: number }
  ) => Promise<void>
  delete: (key: string) => Promise<void>
}
export type ThumbEnv = { images: Images; store: Store }

const keyOf = (id: string) => `gallery-thumb:v1:${WIDTH}:${id}`

async function cloudflareEnv(): Promise<ThumbEnv | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as
      | Record<string, unknown>
      | undefined
    const images = env?.IMAGES as Images | undefined
    const store = env?.NEXT_INC_CACHE_KV as Store | undefined
    return images && typeof images.input === "function" && store
      ? { images, store }
      : null
  } catch {
    return null
  }
}

/**
 * The preview for a picture that `load` fetches from the gallery. The gallery
 * is still asked every time: a picture its owner or a moderator removed must
 * stop showing, whatever copy is kept here.
 */
export async function galleryThumb(
  id: string,
  load: () => Promise<Response>,
  env?: ThumbEnv | null
): Promise<Response> {
  const tools = env === undefined ? await cloudflareEnv() : env
  if (!tools) return load()
  const key = keyOf(id)
  const [original, saved] = await Promise.all([
    load(),
    tools.store.get(key, "arrayBuffer").catch(() => null),
  ])
  if (!original.ok || !original.body) {
    if (saved && original.status === 404)
      void keepAlive(tools.store.delete(key))
    return original
  }
  const small = (body: ArrayBuffer) =>
    new Response(body, { headers: { "Content-Type": "image/webp" } })
  if (saved) {
    void original.body.cancel().catch(() => {})
    return small(saved)
  }
  const spare = original.clone()
  try {
    const output = await tools.images
      .input(original.body)
      .transform({ width: WIDTH, fit: "scale-down" })
      .output({ format: "image/webp", quality: 80 })
    const body = await output.response().arrayBuffer()
    if (!body.byteLength) throw new Error("empty preview")
    void spare.body?.cancel().catch(() => {})
    void keepAlive(tools.store.put(key, body, { expirationTtl: KEEP_SECONDS }))
    return small(body)
  } catch (error) {
    console.warn(
      "gallery: preview failed, serving the original",
      error instanceof Error ? error.message : String(error)
    )
    return spare
  }
}
