"use client"

import { toast } from "@/components/ui/toast"
import { copyImage } from "@/lib/clipboard"
import { cn } from "@/lib/utils"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { Check, Copy, Download, Pencil, Share2, Trash2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { AddToGallery } from "./add-to-gallery"
import { ImageStage, type StageImage } from "./image-stage"
import { downloadNameOf, shareImage } from "./share-image"

export type ViewerImage = StageImage & {
  /** Set only when this picture can be added to the public gallery. */
  galleryId?: string
}

const CONTROL =
  "ease-standard grid size-11 shrink-0 place-items-center rounded-full text-white/85 outline-none transition-[background-color,color,scale] duration-(--duration-hover) hover:bg-white/12 hover:text-white active:scale-95 focus-visible:ring-[3px] focus-visible:ring-white/70 disabled:opacity-50"

/** Full-screen picture viewer used wherever a picture can be opened. */
export function ImageViewer({
  images,
  index,
  onIndex,
  onClose,
  onEdit,
  onDelete,
}: {
  images: ViewerImage[]
  /** The picture on screen, or null when closed. */
  index: number | null
  onIndex?: (index: number) => void
  onClose: () => void
  onEdit?: (image: ViewerImage) => void
  onDelete?: (image: ViewerImage) => void
}) {
  const image = index === null ? undefined : images[index]
  const open = image !== undefined
  // Keeps the last picture in place while the viewer fades out.
  const [shown, setShown] = useState({ images, index: index ?? 0 })
  if (open && (shown.images !== images || shown.index !== index)) {
    setShown({ images, index: index as number })
  }
  const shownImage = shown.images[shown.index]

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => !next && onClose()}
    >
      <DialogPrimitive.Portal>
        {/* Holds the page still behind the viewer; the backdrop is drawn below. */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--z-dialog)" />
        {shownImage && (
          <DialogPrimitive.Content
            data-image-viewer=""
            data-slot="image-viewer"
            aria-describedby={undefined}
            className="orlon-viewer fixed inset-0 z-(--z-dialog) flex flex-col overflow-hidden text-white outline-none"
            // Opening from a tap shouldn't draw a focus ring on the close button.
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
            }}
            onCloseAutoFocus={() => {
              document.body.style.pointerEvents = ""
            }}
          >
            <ViewerBody
              images={shown.images}
              image={shownImage}
              index={shown.index}
              onIndex={onIndex ?? (() => {})}
              onClose={onClose}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function ViewerBody({
  images,
  image,
  index,
  onIndex,
  onClose,
  onEdit,
  onDelete,
}: {
  images: ViewerImage[]
  image: ViewerImage
  index: number
  onIndex: (index: number) => void
  onClose: () => void
  onEdit?: (image: ViewerImage) => void
  onDelete?: (image: ViewerImage) => void
}) {
  const [bare, setBare] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const copied = copiedKey === image.key
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await copyImage(image.src)
      setCopiedKey(image.key)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopiedKey(null), 1600)
    } catch {
      toast({
        title: "Couldn't copy the picture.",
        description: "You can still download it.",
        status: "error",
      })
    }
  }

  const share = async () => {
    setSharing(true)
    const shared = await shareImage(image)
    setSharing(false)
    // Browsers without a share sheet get the picture on the clipboard.
    if (shared === "unavailable") await copy()
  }

  const bar = cn(
    "orlon-viewer-bar ease-standard relative z-10 flex shrink-0 items-center transition-[opacity,translate,visibility] duration-200",
    bare && "invisible opacity-0"
  )

  return (
    <>
      <div
        aria-hidden
        className="orlon-viewer-backdrop absolute inset-0 bg-[#0a0a0b]"
      />
      <header
        className={cn(
          bar,
          "gap-2 bg-gradient-to-b from-black/70 to-transparent px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:px-4",
          bare && "-translate-y-2"
        )}
      >
        <DialogPrimitive.Close aria-label="Close" className={CONTROL}>
          <X aria-hidden className="size-5" strokeWidth={1.8} />
        </DialogPrimitive.Close>
        <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-sm font-medium text-white/90">
          {image.title}
        </DialogPrimitive.Title>
        {images.length > 1 && (
          <span className="px-2 text-xs text-white/60 tabular-nums">
            {index + 1} of {images.length}
          </span>
        )}
        {onEdit && (
          <button type="button" className={CONTROL} aria-label="Edit in chat" title="Edit in chat" onClick={() => onEdit(image)}>
            <Pencil aria-hidden className="size-[18px]" strokeWidth={1.8} />
          </button>
        )}
        {onDelete && (
          <button type="button" className={CONTROL} aria-label="Delete image" title="Delete image" onClick={() => onDelete(image)}>
            <Trash2 aria-hidden className="size-[18px]" strokeWidth={1.8} />
          </button>
        )}
      </header>

      <ImageStage
        images={images}
        index={index}
        onIndex={onIndex}
        onDismiss={onClose}
        onTap={() => setBare((value) => !value)}
        className="orlon-viewer-stage mx-3 flex-1 overflow-visible md:mx-6"
      />

      <footer
        className={cn(
          bar,
          "justify-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
          bare && "translate-y-2"
        )}
      >
        {image.galleryId && (
          <AddToGallery
            key={image.key}
            id={image.galleryId}
            src={image.src}
            title={image.title}
            className="ease-standard mr-1 inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-black transition-[background-color,scale] duration-(--duration-hover) outline-none hover:bg-white/90 focus-visible:ring-[3px] focus-visible:ring-white/60 active:scale-[0.98] disabled:bg-white/15 disabled:text-white/80"
          />
        )}
        <button type="button" className={CONTROL} aria-label="Share image" title="Share" disabled={sharing} onClick={() => void share()}>
          <Share2 aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </button>
        <button type="button" className={CONTROL} aria-label={copied ? "Image copied" : "Copy image"} title={copied ? "Copied" : "Copy"} onClick={() => void copy()}>
          {copied ? (
            <Check aria-hidden className="size-[18px]" strokeWidth={2} />
          ) : (
            <Copy aria-hidden className="size-[18px]" strokeWidth={1.8} />
          )}
        </button>
        <a href={image.src} download={downloadNameOf(image)} className={CONTROL} aria-label="Download image" title="Download">
          <Download aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </a>
      </footer>
    </>
  )
}
