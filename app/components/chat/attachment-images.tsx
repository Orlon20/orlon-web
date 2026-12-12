"use client"

import { ImageViewer } from "@/app/components/images/image-viewer"
import { cn } from "@/lib/utils"
import { useMemo, useState } from "react"

type Picture = { url: string; name?: string }

/**
 * Pictures the person sent, above their message. One picture keeps its own
 * shape; several sit as an even row of squares. Each fades in once decoded,
 * over a quiet tone, so nothing flashes grey or jumps in size.
 */
export function AttachmentImages({ pictures }: { pictures: Picture[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const viewable = useMemo(
    () =>
      pictures.map((picture, index) => ({
        key: `${index}-${picture.name ?? "image"}`,
        src: picture.url,
        title: picture.name || "Image",
      })),
    [pictures]
  )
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
            onClick={() => setOpen(index)}
            aria-label={`Open ${picture.name || "image"}`}
            className={cn(
              "bg-muted/30 border-border/60 focus-visible:ring-ring relative cursor-zoom-in overflow-hidden rounded-2xl border outline-none focus-visible:ring-[3px]",
              single ? "max-h-80 min-h-24 min-w-24" : "h-[128px] w-[132px] shrink-0"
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
      <ImageViewer
        images={viewable}
        index={open}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
      />
    </>
  )
}

/** An image that stays invisible until decoded, then fades and settles in. */
export function FadeImage({
  src,
  alt,
  className,
  lazy = false,
}: {
  src: string
  alt: string
  lazy?: boolean
  className?: string
}) {
  const [ready, setReady] = useState(false)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data, blob or private URL
    <img
      src={src}
      alt={alt}
      decoding="async"
      loading={lazy ? "lazy" : undefined}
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
