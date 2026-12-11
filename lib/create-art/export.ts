import { imageBlob } from "@/lib/image-file"

/** The image service reads JPEGs up to 1 MB (1.4 million base64 characters). */
const MAX_JPEG_CHARS = 1_300_000

function scaled(source: CanvasImageSource, w: number, h: number, maxSide: number, paper: string) {
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("The sketch couldn't be read.")
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** A JPEG that always fits the image service, however detailed the drawing. */
function fittingJpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.92, 0.82, 0.7, 0.55]) {
    const url = canvas.toDataURL("image/jpeg", quality)
    if (url.length <= MAX_JPEG_CHARS) return url
  }
  throw new Error("That sketch is too detailed to send.")
}

/** The drawing on its paper, as the person sees it. */
export const sketchPng = (canvas: HTMLCanvasElement, paper: string) =>
  scaled(canvas, canvas.width, canvas.height, canvas.width, paper).toDataURL("image/png")

export const sketchJpeg = (canvas: HTMLCanvasElement, paper: string, maxSide = 1024) =>
  fittingJpeg(scaled(canvas, canvas.width, canvas.height, maxSide, paper))

/** Any picture on the page as the JPEG that 3D Creator accepts. */
export async function pictureJpeg(src: string): Promise<string> {
  const bitmap = await createImageBitmap(await imageBlob(src))
  try {
    return fittingJpeg(scaled(bitmap, bitmap.width, bitmap.height, 1024, "#ffffff"))
  } finally {
    bitmap.close()
  }
}
