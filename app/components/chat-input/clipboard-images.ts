const GENERIC_IMAGE_NAME = /^image\.(png|jpe?g|webp|gif|avif|heic|heif)$/i
const IMAGE_NAME = /\.(png|jpe?g|webp|gif|avif|heic|heif|svg)$/i

const isImage = (file: File) =>
  file.type.startsWith("image/") || IMAGE_NAME.test(file.name)

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/svg+xml": "svg",
}

/**
 * Images on the clipboard. Prefer `files`: it is the canonical list, while
 * `items` can expose the same image through a second wrapper. Some browsers
 * only fill `items`, so fall back to it.
 */
export function clipboardImages(data: DataTransfer | null): File[] {
  if (!data) return []

  const files = Array.from(data.files ?? []).filter(isImage)
  if (files.length > 0) return files

  return Array.from(data.items ?? [])
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))
    .filter(isImage)
}

/**
 * Clipboard screenshots usually arrive as "image.png". Give each paste a
 * distinct name so multi-image attachments keep their own list rows.
 */
export function preparePastedImages(files: File[]): File[] {
  const stamp = Date.now()
  const used = new Set<string>()

  return files.map((file, index) => {
    const extension =
      EXTENSIONS[file.type] ||
      file.name.split(".").pop()?.toLowerCase() ||
      "png"
    const generic = !file.name || GENERIC_IMAGE_NAME.test(file.name)
    let name = generic
      ? `pasted-image-${stamp}-${index + 1}.${extension}`
      : file.name

    if (used.has(name)) {
      const dot = name.lastIndexOf(".")
      name =
        dot > 0
          ? `${name.slice(0, dot)}-${index + 1}${name.slice(dot)}`
          : `${name}-${index + 1}.${extension}`
    }
    used.add(name)

    return new File([file], name, {
      type: file.type || "image/png",
      lastModified: file.lastModified || stamp,
    })
  })
}
