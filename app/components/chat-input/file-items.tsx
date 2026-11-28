"use client"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { X } from "@phosphor-icons/react"
import {
  FileCode,
  File as FileIcon,
  FileSpreadsheet,
  FileText,
} from "lucide-react"
import Image from "next/image"
import { useEffect, useState } from "react"

type FileItemProps = {
  file: File
  onRemove: (file: File) => void
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  const kilobytes = bytes / 1024
  if (kilobytes < 1024) {
    return `${kilobytes.toFixed(1)} KB`
  }

  return `${(kilobytes / 1024).toFixed(1)} MB`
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

function FileGlyph({ ext }: { ext: string }) {
  const Icon = CODE.test(ext)
    ? FileCode
    : SHEET.test(ext)
      ? FileSpreadsheet
      : ext === "PDF" || ext === "TXT" || ext === "DOC" || ext === "DOCX"
        ? FileText
        : FileIcon
  return <Icon className="size-[18px]" strokeWidth={1.8} />
}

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

  // Sits inside the card so nothing is clipped; fades in on hover with a
  // pointer, always visible on touch where there is no hover.
  const remove = (
    <RemoveButton
      label={`Remove ${file.name}`}
      onClick={() => onRemove(file)}
    />
  )

  if (isImage && imageUrl) {
    return (
      <div className="group/file relative">
        <button
          type="button"
          onClick={() => setIsPreviewOpen(true)}
          className="border-border/60 bg-muted focus-visible:ring-ring block size-14 cursor-zoom-in overflow-hidden rounded-xl border outline-none focus-visible:ring-[3px]"
          aria-label={`Preview ${file.name}`}
        >
          <Image
            src={imageUrl}
            alt=""
            width={56}
            height={56}
            unoptimized
            className="ease-standard size-full object-cover transition-transform duration-(--duration-select) group-hover/file:scale-105 motion-reduce:group-hover/file:scale-100"
          />
        </button>
        {remove}
        <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
          <DialogContent className="max-w-[calc(100vw-2rem)] gap-0 p-2 sm:max-w-3xl">
            <DialogTitle className="sr-only">{file.name}</DialogTitle>
            {/* Local object URL, so Next Image optimization is not useful. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={file.name}
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
            />
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return (
    <div
      className="group/file border-border/60 bg-muted/40 hover:bg-muted/70 ease-standard relative flex h-14 w-[220px] items-center gap-2.5 rounded-xl border pr-3 pl-2 transition-colors duration-(--duration-hover)"
      title={file.name}
    >
      <span className="bg-background/60 border-border/50 text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg border">
        <FileGlyph ext={ext} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate pr-3 text-[13px] leading-4 font-medium">
          {file.name}
        </span>
        <span className="text-muted-foreground text-[11px] leading-4 tabular-nums">
          {ext} · {formatFileSize(file.size)}
        </span>
      </span>
      {remove}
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
            "bg-background/85 text-muted-foreground hover:text-foreground border-border/70 focus-visible:ring-ring absolute top-1 right-1 z-10 grid size-5 place-items-center rounded-full border backdrop-blur-sm outline-none focus-visible:ring-[3px]",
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

type ReferenceItemProps = {
  /** Object URL, data URL or same-origin image URL. */
  src: string
  title: string
  source: string
  onRemove?: () => void
  className?: string
}

/** A picture used as the reference for an image edit, shown as a file card with its source underneath. */
export function ReferenceItem({
  src,
  title,
  source,
  onRemove,
  className,
}: ReferenceItemProps) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  return (
    <div
      className={cn(
        "group/file border-border/60 bg-muted/40 hover:bg-muted/70 ease-standard relative flex h-14 w-[220px] max-w-full items-center gap-2.5 rounded-xl border py-2 pr-3 pl-2 transition-colors duration-(--duration-hover)",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setIsPreviewOpen(true)}
        className="border-border/50 bg-background/60 focus-visible:ring-ring block size-10 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border outline-none focus-visible:ring-[3px]"
        aria-label="Preview reference image"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- local or proxied preview */}
        <img
          src={src}
          alt=""
          className="ease-standard size-full object-cover transition-transform duration-(--duration-select) group-hover/file:scale-105 motion-reduce:group-hover/file:scale-100"
        />
      </button>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate pr-3 text-[13px] leading-4 font-medium">
          {title}
        </span>
        <span className="text-muted-foreground truncate pr-3 text-[11px] leading-4">
          {source}
        </span>
      </span>
      {onRemove && (
        <RemoveButton label="Remove reference image" onClick={onRemove} />
      )}
      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-w-[calc(100vw-2rem)] gap-0 p-2 sm:max-w-3xl">
          <DialogTitle className="sr-only">{title}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element -- local or proxied preview */}
          <img
            src={src}
            alt={source}
            className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
