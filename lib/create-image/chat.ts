export const IMAGE_ID = /^[a-f0-9]{32}$/
export const IMAGE_DATA_URL =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i
export const CHAT_IMAGE = "orlon-generated-image"

export function chatImageOf(annotations: unknown) {
  if (!Array.isArray(annotations)) return null
  for (const annotation of annotations) {
    if (!annotation || annotation.type !== CHAT_IMAGE) continue
    const { id, title, src } = annotation
    if (
      typeof src === "string" &&
      src.length <= 4_000_000 &&
      IMAGE_DATA_URL.test(src)
    ) {
      return {
        id: null,
        title: typeof title === "string" ? title : "Generated image",
        src,
      }
    }
    if (typeof id === "string" && IMAGE_ID.test(id)) {
      return {
        id,
        title: typeof title === "string" ? title : "Generated image",
        src: `/api/orlon/images/${id}`,
      }
    }
  }
  return null
}
