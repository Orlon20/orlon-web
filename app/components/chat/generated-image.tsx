"use client"

import { AddToGallery } from "@/app/components/images/add-to-gallery"
import { ImageViewer } from "@/app/components/images/image-viewer"
import { downloadNameOf, shareImage } from "@/app/components/images/share-image"
import { toast } from "@/components/ui/toast"
import { copyImage } from "@/lib/clipboard"
import type { chatImageOf } from "@/lib/create-image/chat"
import { Check, Copy, Download, RotateCcw, Share2 } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ImageDeveloping } from "./image-developing"

type ImageResult = NonNullable<ReturnType<typeof chatImageOf>>

const IMAGE_ACTION =
  "focus-visible:ring-ring grid size-9 place-items-center rounded-full bg-black/60 text-white outline-none backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:ring-[3px] pointer-coarse:size-11 disabled:opacity-60"

export function GeneratedImage(props: {
  image: ImageResult
  onRedo?: () => void
  redoDisabled?: boolean
}) {
  return <GeneratedImageInner key={props.image.src} {...props} />
}

function GeneratedImageInner({
  image,
  onRedo,
  redoDisabled = false,
}: {
  image: ImageResult
  onRedo?: () => void
  redoDisabled?: boolean
}) {
  const [aspect, setAspect] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const copyTimer = useRef<number | undefined>(undefined)
  // Only pictures kept by the image service can join the gallery. Inline ones
  // (made by the backup service) exist in this chat alone.
  const galleryId =
    image.id && !image.src.startsWith("data:") ? image.id : undefined
  const downloadName = downloadNameOf({ src: image.src, galleryId })
  const viewable = useMemo(
    () => [{ key: image.src, src: image.src, title: image.title, galleryId }],
    [image.src, image.title, galleryId]
  )

  useEffect(() => () => window.clearTimeout(copyTimer.current), [])

  const markLoaded = useCallback((img: HTMLImageElement) => {
    const { naturalWidth, naturalHeight } = img
    if (naturalWidth > 0 && naturalHeight > 0) {
      setAspect(naturalWidth / naturalHeight)
    }
    setLoaded(true)
  }, [])

  const attachImg = useCallback(
    (node: HTMLImageElement | null) => {
      if (node && node.complete && node.naturalWidth > 0) {
        queueMicrotask(() => markLoaded(node))
      }
    },
    [markLoaded]
  )

  const copy = async () => {
    try {
      await copyImage(image.src)
      setCopied(true)
      window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast({ title: "Couldn't copy the image.", description: "You can still download it.", status: "error" })
    }
  }

  const share = async () => {
    setSharing(true)
    const shared = await shareImage({ src: image.src, galleryId })
    setSharing(false)
    // Browsers without a share sheet get the picture on the clipboard.
    if (shared === "unavailable") await copy()
  }

  return (
    <>
      <figure
        className="bg-card border-border/70 relative my-1.5 w-full overflow-hidden rounded-2xl border md:rounded-[22px]"
        style={{
          aspectRatio: aspect ?? 1,
          maxWidth: `min(34rem, calc(68dvh * ${aspect ?? 1}))`,
        }}
      >
        {failed ? (
          <p role="status" className="text-muted-foreground grid h-full place-items-center px-4 text-center text-sm">
            This image couldn&apos;t load.
          </p>
        ) : (
          <>
            {!loaded && (
              <ImageDeveloping showTimer={false} />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated image or inline result */}
            <img
              ref={attachImg}
              src={image.src}
              alt={image.title}
              loading="eager"
              decoding="async"
              className={
                loaded
                  ? "orlon-image-reveal absolute inset-0 block size-full object-contain"
                  : "absolute inset-0 block size-full object-contain opacity-0"
              }
              onLoad={(event) => markLoaded(event.currentTarget)}
              onError={() => setFailed(true)}
            />
          </>
        )}
        {loaded && !failed ? (
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label={`Open image: ${image.title}`}
            className="focus-visible:ring-ring absolute inset-0 cursor-zoom-in rounded-[inherit] outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
          />
        ) : null}
        {loaded && !failed ? (
          <div role="group" aria-label="Image actions" className="orlon-image-actions absolute top-2.5 right-2.5 flex gap-1.5">
            {galleryId && (
              <AddToGallery id={galleryId} src={image.src} title={image.title} iconOnly className={IMAGE_ACTION} />
            )}
            <button type="button" className={IMAGE_ACTION} aria-label="Share image" title="Share image" disabled={sharing} onClick={() => void share()}>
              <Share2 aria-hidden className="size-4" strokeWidth={1.8} />
            </button>
            <button type="button" className={`${IMAGE_ACTION} pointer-coarse:hidden`} aria-label={copied ? "Image copied" : "Copy image"} title={copied ? "Copied" : "Copy image"} onClick={() => void copy()}>
              {copied ? <Check aria-hidden className="size-4" strokeWidth={2} /> : <Copy aria-hidden className="size-4" strokeWidth={1.8} />}
            </button>
            <a href={image.src} download={downloadName} className={IMAGE_ACTION} aria-label="Download image" title="Download image">
              <Download aria-hidden className="size-4" strokeWidth={1.8} />
            </a>
          </div>
        ) : null}
        {loaded && !failed && onRedo ? (
          <button
            type="button"
            className={`${IMAGE_ACTION} orlon-image-actions absolute right-2.5 bottom-2.5`}
            aria-label="Regenerate image"
            title="Regenerate"
            disabled={redoDisabled}
            onClick={onRedo}
          >
            <RotateCcw aria-hidden className="size-4" strokeWidth={1.8} />
          </button>
        ) : null}
      </figure>

      <ImageViewer
        images={viewable}
        index={viewing ? 0 : null}
        onClose={() => setViewing(false)}
      />
    </>
  )
}
