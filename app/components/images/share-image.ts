import { imageBlob, imageExtension } from "@/lib/image-file"

type Shareable = {
  src: string
  galleryId?: string | null
  /** File name without its extension, when the default doesn't fit. */
  name?: string
}

/** Added by the Orlon Android app, whose WebView can't save or share files. */
type NativeWindow = Window & {
  /** Given to the top page only, so framed previews can't use the bridge. */
  __orlonNativeToken?: string
  OrlonNative?: {
    image(
      token: string,
      action: "save" | "share",
      name: string,
      type: string,
      base64: string
    ): boolean
  }
}

export function downloadNameOf(image: Shareable, type: string) {
  const base =
    image.name ??
    (image.galleryId ? `orlon-${image.galleryId.slice(0, 8)}` : "orlon-image")
  return `${base}${imageExtension(type)}`
}

// The last picture stays ready, so tapping Share again opens the sheet at once.
let ready: { src: string; blob: Blob } | null = null

async function load(image: Shareable) {
  if (ready?.src !== image.src)
    ready = { src: image.src, blob: await imageBlob(image.src) }
  return ready.blob
}

const inAndroidApp = () => /\bOrlonAndroid\//.test(navigator.userAgent)

async function base64Of(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

async function native(action: "save" | "share", image: Shareable) {
  const { OrlonNative, __orlonNativeToken } = window as NativeWindow
  // Versions before 1.0.5 have no way to receive a picture.
  if (!OrlonNative || !__orlonNativeToken) return "update"
  const blob = await load(image)
  return OrlonNative.image(
    __orlonNativeToken,
    action,
    downloadNameOf(image, blob.type),
    blob.type,
    await base64Of(blob)
  )
    ? "done"
    : "failed"
}

/** Saves the picture. "handled" means the Android app shows its own message. */
export async function downloadImage(
  image: Shareable
): Promise<"saved" | "handled" | "update" | "failed"> {
  try {
    if (inAndroidApp()) {
      const result = await native("save", image)
      return result === "done" ? "handled" : result
    }
    const blob = await load(image)
    const link = document.createElement("a")
    const href = URL.createObjectURL(blob)
    link.href = href
    link.download = downloadNameOf(image, blob.type)
    document.body.append(link)
    link.click()
    link.remove()
    // Safari reads the address after the click; freeing it early cancels it.
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000)
    return "saved"
  } catch {
    return "failed"
  }
}

/** Opens the device's share sheet with the picture itself. */
export async function shareImage(
  image: Shareable
): Promise<
  "shared" | "cancelled" | "retry" | "update" | "unavailable" | "failed"
> {
  try {
    if (inAndroidApp()) {
      const result = await native("share", image)
      return result === "done" ? "shared" : result
    }
    if (!navigator.share || !navigator.canShare) return "unavailable"
    const blob = await load(image)
    const file = new File([blob], downloadNameOf(image, blob.type), {
      type: blob.type,
    })
    if (!navigator.canShare({ files: [file] })) return "unavailable"
    await navigator.share({ files: [file] })
    return "shared"
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ""
    if (name === "AbortError") return "cancelled"
    // The picture took longer to load than the browser honours a tap.
    return name === "NotAllowedError" ? "retry" : "failed"
  }
}
