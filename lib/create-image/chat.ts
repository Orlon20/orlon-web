export const IMAGE_ID = /^[a-f0-9]{32}$/
const UUID_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const IMAGE_DATA_URL =
  /^data:image\/(?:png|jpeg|jpg|webp|avif);base64,[A-Za-z0-9+/]+=*$/i
export const CHAT_IMAGE = "orlon-generated-image"

const MAX_DATA_URL_CHARS = 12_000_000

export function normalizeImageId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  return IMAGE_ID.test(trimmed) ? trimmed : null
}

function normalizeFetchableId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  if (IMAGE_ID.test(trimmed) || UUID_ID.test(trimmed)) return trimmed
  return null
}

export function normalizeImageSrc(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith("data:")) {
    const compact = trimmed.replace(/\s+/g, "")
    return compact.length <= MAX_DATA_URL_CHARS && IMAGE_DATA_URL.test(compact)
      ? compact
      : null
  }
  const localMatch =
    /^\/api\/(?:orlon\/)?images\/([a-f0-9-]{32,36})(?:\/image)?$/i.exec(trimmed)
  if (localMatch) {
    const id = normalizeFetchableId(localMatch[1])
    return id ? `/api/orlon/images/${id}` : null
  }
  try {
    const url = new URL(trimmed)
    if (url.protocol === "https:") return url.href
  } catch {
    // Ignore non-URL strings.
  }
  return null
}

export function extractChatImage(
  raw: unknown,
  fallbackTitle?: string
): { id: string | null; src: string | null; title: string } | null {
  if (!raw || typeof raw !== "object") return null
  const record = raw as Record<string, unknown>
  const nested =
    Array.isArray(record.data) &&
    record.data[0] &&
    typeof record.data[0] === "object"
      ? (record.data[0] as Record<string, unknown>)
      : null

  const id =
    normalizeImageId(record.id) ?? normalizeImageId(nested?.id) ?? null
  const fetchId =
    normalizeFetchableId(record.id) ?? normalizeFetchableId(nested?.id) ?? null

  const rawB64 =
    typeof record.b64_json === "string"
      ? record.b64_json
      : typeof nested?.b64_json === "string"
        ? nested.b64_json
        : null
  const b64DataUrl = rawB64
    ? `data:${rawB64.trim().startsWith("iVBOR") ? "image/png" : "image/jpeg"};base64,${rawB64.trim()}`
    : null

  let src =
    normalizeImageSrc(record.src) ??
    normalizeImageSrc(record.url) ??
    normalizeImageSrc(record.image) ??
    normalizeImageSrc(nested?.src) ??
    normalizeImageSrc(nested?.url) ??
    normalizeImageSrc(b64DataUrl)

  // If the upstream returned a UUID without a direct src, proxy via id route.
  if (!id && !src && fetchId) {
    src = `/api/orlon/images/${fetchId}`
  }

  if (!id && !src) return null

  const rawTitle =
    fallbackTitle?.trim() ||
    (typeof record.title === "string" ? record.title.trim() : "") ||
    (typeof nested?.revised_prompt === "string"
      ? nested.revised_prompt.trim()
      : "")
  const title = rawTitle ? rawTitle.slice(0, 160) : "Generated image"

  return { id, src, title }
}

export function chatImageOf(annotations: unknown) {
  if (!Array.isArray(annotations)) return null
  for (const annotation of annotations) {
    if (!annotation || typeof annotation !== "object") continue
    const record = annotation as Record<string, unknown>
    if (record.type !== CHAT_IMAGE) continue
    const id = normalizeImageId(record.id)
    const src = normalizeImageSrc(record.src)
    const title =
      typeof record.title === "string" && record.title.trim()
        ? record.title
        : "Generated image"
    if (src) {
      return {
        id,
        title,
        src,
      }
    }
    const fetchId = normalizeFetchableId(record.id)
    if (fetchId) {
      return {
        id,
        title,
        src: `/api/orlon/images/${fetchId}`,
      }
    }
  }
  return null
}
