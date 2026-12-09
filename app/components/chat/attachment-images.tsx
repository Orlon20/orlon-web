"use client"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useState } from "react"

type Picture = { url: string; name?: string }

/**
 * Pictures the person sent, above their message. One picture keeps its own
 * shape; several sit as an even row of squares. Each fades in once decoded,
 * over a quiet tone, so nothing flashes grey or jumps in size.
 */
export function AttachmentImages({ pictures }: { pictures: Picture[] }) {
  const [open, setOpen] = useState<Picture | null>(null)
  if (pictures.length === 0) return null
  const single = pictures.length === 1

  return (
    <>
      <div
        className={cn(
          "mb-1 flex max-w-[min(100%,26rem)] flex-wrap justify-end gap-1.5",
          single && "max-w-[min(100%,18rem)]"
        )}
      >
        {pictures.map((picture, index) => (
          <button
            key={`${picture.name ?? "image"}-${index}`}
            type="button"
            onClick={() => setOpen(picture)}
            aria-label={`Open ${picture.name || "image"}`}
            className={cn(
              "bg-muted/60 border-border/60 focus-visible:ring-ring relative cursor-zoom-in overflow-hidden rounded-2xl border outline-none focus-visible:ring-[3px]",
              single ? "max-h-80 min-h-24 min-w-24" : "size-28 md:size-32"
            )}
          >
            <FadeImage
              src={picture.url}
              alt={picture.name || "Attachment"}
              className={single ? "block max-h-80 w-auto max-w-full" : "size-full object-cover"}
            />
          </button>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] gap-0 p-2 sm:max-w-3xl">
          <DialogTitle className="sr-only">{open?.name || "Image"}</DialogTitle>
          {open && (
            // eslint-disable-next-line @next/next/no-img-element -- data or private URL
            <img
              src={open.url}
              alt={open.name || ""}
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** An image that stays invisible until decoded, then fades and settles in. */
export function FadeImage({
  src,
  alt,
  className,
}: {
  src: string
  alt: string
  className?: string
}) {
  const [ready, setReady] = useState(false)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data, blob or private URL
    <img
      src={src}
      alt={alt}
      decoding="async"
      draggable={false}
      ref={(img) => {
        // Cached or already-decoded images never fire onLoad after hydration.
        if (img?.complete && img.naturalWidth > 0 && !ready) setReady(true)
      }}
      onLoad={() => setReady(true)}
      className={cn(
        "ease-standard transition-[opacity,scale,filter] duration-300",
        ready ? "scale-100 opacity-100 blur-0" : "scale-[1.02] opacity-0 blur-sm",
        className
      )}
    />
  )
}
