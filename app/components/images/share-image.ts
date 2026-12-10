const EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/webp": ".webp",
  "image/jpeg": ".jpg",
  "image/avif": ".avif",
}

type Shareable = { src: string; galleryId?: string | null }

const baseName = (image: Shareable) =>
  image.galleryId ? `orlon-${image.galleryId.slice(0, 8)}` : "orlon-image"

/** Inline pictures carry their type; for others the server's type decides. */
export function downloadNameOf(image: Shareable) {
  const type = image.src.startsWith("data:")
    ? image.src.slice(5, image.src.indexOf(";"))
    : ""
  return `${baseName(image)}${EXTENSIONS[type] ?? ""}`
}

/** Opens the device's share sheet with the picture itself. */
export async function shareImage(
  image: Shareable
): Promise<"shared" | "cancelled" | "unavailable"> {
  if (!navigator.share || !navigator.canShare) return "unavailable"
  try {
    const response = await fetch(image.src)
    if (!response.ok) return "unavailable"
    const blob = await response.blob()
    const file = new File([blob], `${baseName(image)}${EXTENSIONS[blob.type] ?? ""}`, {
      type: blob.type,
    })
    if (!navigator.canShare({ files: [file] })) return "unavailable"
    await navigator.share({ files: [file] })
    return "shared"
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError"
      ? "cancelled"
      : "unavailable"
  }
}
