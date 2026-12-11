const EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/webp": ".webp",
  "image/jpeg": ".jpg",
  "image/avif": ".avif",
  "image/gif": ".gif",
}

const normalType = (type: string) => {
  const plain = type.split(";")[0].trim().toLowerCase()
  return plain === "image/jpg" ? "image/jpeg" : plain
}

export const imageExtension = (type: string) =>
  EXTENSIONS[normalType(type)] ?? ""

/**
 * The bytes of a picture on the page. Inline pictures are decoded here: the
 * page's CSP (`connect-src`) rightly refuses fetch() of data: URLs.
 */
export async function imageBlob(src: string): Promise<Blob> {
  if (src.startsWith("data:")) {
    const comma = src.indexOf(",")
    const meta = src.slice(5, comma)
    if (comma < 0 || !/;base64$/i.test(meta))
      throw new Error("The image couldn't be read.")
    const binary = atob(src.slice(comma + 1))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: normalType(meta) })
  }
  const response = await fetch(src)
  if (!response.ok) throw new Error("The image couldn't load.")
  const blob = await response.blob()
  const type = normalType(blob.type)
  if (!type.startsWith("image/")) throw new Error("The image couldn't load.")
  return type === blob.type ? blob : new Blob([blob], { type })
}
