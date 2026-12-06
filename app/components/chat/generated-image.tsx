"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { copyImage } from "@/lib/clipboard"
import type { chatImageOf } from "@/lib/create-image/chat"
import { Check, Copy, Download, RotateCcw, Share2 } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

type ImageResult = NonNullable<ReturnType<typeof chatImageOf>>

const IMAGE_ACTION =
  "focus-visible:ring-ring grid size-9 place-items-center rounded-full bg-black/60 text-white outline-none backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:ring-[3px] disabled:opacity-60"

function extension(type: string) {
  if (type === "image/png") return ".png"
  if (type === "image/webp") return ".webp"
  if (type === "image/jpeg") return ".jpg"
  return ""
}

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
  const [shareOpen, setShareOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const copyTimer = useRef<number | undefined>(undefined)
  const basename = image.id ? `orlon-${image.id.slice(0, 8)}` : "orlon-image"
  const dataType = image.src.startsWith("data:") ? image.src.slice(5, image.src.indexOf(";")) : ""
  const downloadName = `${basename}${extension(dataType)}`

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
    if (!navigator.share || !navigator.canShare) {
      setShareOpen(true)
      return
    }

    setSharing(true)
    try {
      const response = await fetch(image.src)
      if (!response.ok) throw new Error("Image unavailable.")
      const blob = await response.blob()
      const file = new File([blob], `${basename}${extension(blob.type)}`, { type: blob.type })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] })
      } else {
        setShareOpen(true)
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareOpen(true)
    } finally {
      setSharing(false)
    }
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
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="orlon-develop-aurora absolute -inset-10" />
                <div className="orlon-develop-grid absolute inset-0" />
                <div className="orlon-develop absolute inset-0" />
              </div>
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
          <div role="group" aria-label="Image actions" className="orlon-image-actions absolute top-2.5 right-2.5 flex gap-1.5">
            <button type="button" className={IMAGE_ACTION} aria-label="Share image" title="Share image" disabled={sharing} onClick={() => void share()}>
              <Share2 aria-hidden className="size-4" strokeWidth={1.8} />
            </button>
            <button type="button" className={IMAGE_ACTION} aria-label={copied ? "Image copied" : "Copy image"} title={copied ? "Copied" : "Copy image"} onClick={() => void copy()}>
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

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="gap-4 sm:max-w-sm">
          <DialogHeader className="text-left">
            <DialogTitle>Share image</DialogTitle>
            <DialogDescription>Share a copy of the image. Your chat stays private.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => void copy()} className="rounded-full">
              {copied ? "Image copied" : "Copy image"}
            </Button>
            <Button asChild className="rounded-full">
              <a href={image.src} download={downloadName}>Download</a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
