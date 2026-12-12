"use client"

import { FadeImage } from "@/app/components/chat/attachment-images"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { X } from "@phosphor-icons/react"
import {
  FileArchive,
  FileAudio,
  FileCode,
  File as FileIcon,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from "lucide-react"
import { useEffect, useState } from "react"

type FileItemProps = {
  file: File
  onRemove: (file: File) => void
}

function fileExtension(name: string) {
  if (/^dockerfile$/i.test(name)) return "DOCKER"
  const parts = name.split(".")
  if (parts.length < 2) return "FILE"
  return parts.pop()!.trim().toUpperCase().slice(0, 5) || "FILE"
}

const CODE =
  /^(JS|JSX|TS|TSX|PY|RB|GO|RS|JAVA|C|CPP|H|CS|PHP|SWIFT|KT|SH|JSON|YAML|YML|TOML|XML|HTML|CSS|SQL|MD|DOCKER)$/
const SHEET = /^(CSV|TSV|XLS|XLSX)$/
// Types whose first lines read well as a document preview, like a first page.
const TEXT_PREVIEW =
  /^(TXT|MD|LOG|CSV|TSV|JSON|YAML|YML|TOML|XML|HTML|CSS|SQL|JS|JSX|TS|TSX|PY|RB|GO|RS|JAVA|C|CPP|H|CS|PHP|SH|DOCKER)$/

function FileGlyph({
  ext,
  type,
  className,
}: {
  ext: string
  type?: string
  className?: string
}) {
  const kind = type?.split("/")[0]
  const Icon =
    ext === "JSON"
      ? FileJson
      : CODE.test(ext)
        ? FileCode
        : SHEET.test(ext)
          ? FileSpreadsheet
          : ext === "PDF" || ext === "DOC" || ext === "DOCX"
            ? FileText
            : kind === "image"
              ? FileImage
              : kind === "audio"
                ? FileAudio
                : kind === "video"
                  ? FileVideo
                  : type === "application/zip" ||
                      type === "application/x-tar" ||
                      ext === "ZIP" ||
                      ext === "TAR" ||
                      ext === "GZ"
                    ? FileArchive
                    : FileIcon
  return (
    <Icon
      className={cn(
        "size-5 shrink-0",
        ext === "PDF" && "text-red-500 dark:text-red-400",
        SHEET.test(ext) && "text-emerald-600/80 dark:text-emerald-400/80",
        ext !== "PDF" && !SHEET.test(ext) && "text-muted-foreground",
        className
      )}
      strokeWidth={1.6}
      aria-hidden
    />
  )
}

/**
 * An attached file as a tall card, like the preview cards in other chat apps:
 * a preview pane on top (the picture itself, the first lines of a text file,
 * or a large file glyph) and the filename in a footer strip below it. The
 * remove control sits inside the card's corner so nothing is clipped.
 */
export function FileItem({ file, onRemove }: FileItemProps) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const isImage = file.type.startsWith("image/")
  const ext = fileExtension(file.name)

  // Created inside the effect so a remount (or Strict Mode's double run)
  // gets a fresh URL instead of one the previous cleanup already revoked.
  const [imageUrl, setImageUrl] = useState("")
  useEffect(() => {
    if (!isImage) return
    const url = URL.createObjectURL(file)
    setImageUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file, isImage])

  // First lines of small text files, shown as a document page in the preview
  // pane. Read asynchronously and cancelled on unmount/file change.
  const [textPreview, setTextPreview] = useState("")
  useEffect(() => {
    if (isImage || !TEXT_PREVIEW.test(ext) || file.size > 512 * 1024) return
    let cancelled = false
    file
      .text()
      .then((text) => {
        if (!cancelled) setTextPreview(text.trim().slice(0, 600))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [file, isImage, ext])

  const remove = (
    <RemoveButton
      label={`Remove ${file.name}`}
      onClick={() => onRemove(file)}
    />
  )

  const footer = (
    <div className="border-border/50 bg-card flex h-11 items-center gap-2 border-t px-3">
      <FileGlyph ext={ext} type={file.type} />
      <span className="min-w-0 flex-1 truncate text-[13px] leading-4 font-medium">
        {file.name}
      </span>
    </div>
  )

  const preview = isImage ? (
    imageUrl ? (
      <FadeImage src={imageUrl} alt="" className="size-full object-cover" />
    ) : null
  ) : textPreview ? (
    <div className="bg-muted/60 border-border/50 bg-card mx-3 mt-3 flex min-h-0 flex-1 overflow-hidden rounded-t-xl border border-b-0 px-3 pt-2.5 shadow-[0_1px_4px_-1px_rgb(0_0_0/0.08)]">
      <pre className="text-muted-foreground/90 [mask-image:linear-gradient(to_bottom,black_65%,transparent)] font-mono text-[10px] leading-[1.5] break-words whitespace-pre-wrap">
        {textPreview}
      </pre>
    </div>
  ) : (
    <div className="text-muted-foreground/70 grid flex-1 place-items-center">
      <FileGlyph
        ext={ext}
        type={file.type}
        className="size-10 opacity-80 [&]:stroke-[1.2]"
      />
    </div>
  )

  return (
    <div
      className="group/file relative w-[148px] sm:w-[168px]"
      title={file.name}
    >
      <div className="border-border/60 bg-muted/30 flex h-[172px] flex-col overflow-hidden rounded-[20px] border shadow-[0_1px_6px_-2px_rgb(0_0_0/0.06)] sm:h-[192px]">
        {isImage && imageUrl ? (
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            className="focus-visible:ring-ring relative block h-[128px] shrink-0 cursor-zoom-in overflow-hidden outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:h-[148px]"
            aria-label={`Preview ${file.name}`}
          >
            {preview}
          </button>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">{preview}</div>
        )}
        {footer}
      </div>
      {remove}
      {isImage && imageUrl && (
        <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
          <DialogContent
            aria-describedby={undefined}
            className="max-w-[calc(100vw-2rem)] gap-0 p-2 sm:max-w-3xl"
          >
            <DialogTitle className="sr-only">{file.name}</DialogTitle>
            {/* Local object URL, so Next Image optimization is not useful. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={file.name}
              loading="lazy"
              decoding="async"
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/** Corner remove control shared by file cards and the reference card. Sits inside the card so nothing is clipped; fades in on hover with a pointer, always visible on touch where there is no hover. */
function RemoveButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className={cn(
            "bg-background/85 text-muted-foreground hover:text-foreground border-border/70 focus-visible:ring-ring absolute top-1.5 right-1.5 z-10 grid size-8 place-items-center rounded-full border shadow-sm backdrop-blur-sm outline-none focus-visible:ring-[3px] pointer-coarse:size-11",
            "ease-standard transition-[opacity,scale,color] duration-(--duration-hover) [@media(hover:hover)]:scale-90 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/file:scale-100 [@media(hover:hover)]:group-hover/file:opacity-100 [@media(hover:hover)]:focus-visible:scale-100 [@media(hover:hover)]:focus-visible:opacity-100"
          )}
        >
          <X className="size-2.5" weight="bold" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Remove</TooltipContent>
    </Tooltip>
  )
}
