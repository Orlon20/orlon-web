"use client"

import { PlatformIcon } from "@/components/marketing/platform-icon"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useIsMobile } from "@/app/hooks/use-mobile"
import { copyText } from "@/lib/clipboard"
import { CODE_BUILDS, formatReleaseSize } from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { Check, Copy, Download } from "lucide-react"
import Image from "next/image"
import { useState, type ReactNode } from "react"

const LINUX_COMMAND =
  CODE_BUILDS.find((b) => b.id === "linux")?.installHint ??
  "chmod +x ./orlon-code-linux-x86_64.AppImage && ./orlon-code-linux-x86_64.AppImage"

export function OrlonCodeLinks({
  open,
  onNavigate,
  compact = false,
}: {
  open: boolean
  onNavigate?: () => void
  compact?: boolean
}) {
  const release = useCodeRelease(open)
  const [copied, setCopied] = useState(false)

  const copyLinuxCommand = async () => {
    if (!(await copyText(LINUX_COMMAND))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="flex flex-col gap-2">
      {!compact && (
        <div className="flex items-center gap-2.5 px-2 pt-1 pb-2 max-md:gap-3 max-md:px-3 max-md:pt-2.5 max-md:pb-3">
          <Image
            src="/orlon-code-icon.png"
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-9 shrink-0 rounded-[10px] max-md:size-10 max-md:rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-foreground text-[13.5px] font-semibold tracking-tight max-md:text-[15px]">
                Orlon Code
              </span>
              {release?.version && (
                <span className="bg-muted text-muted-foreground rounded-full px-1.5 py-px text-[10px] font-medium tabular-nums">
                  v{release.version}
                </span>
              )}
            </div>
            <p className="text-muted-foreground truncate text-[11px] max-md:text-[12px]">
              Desktop client for local codebases
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col">
        {CODE_BUILDS.map((build) => {
          const size = formatReleaseSize(release?.[build.id]?.size)
          return (
            <a
              key={build.id}
              href={build.href}
              download={build.filename}
              onClick={onNavigate}
              className="group/dl hover:bg-accent/70 active:bg-selected focus-visible:ring-ring flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors outline-none focus-visible:ring-[2px] max-md:gap-3 max-md:rounded-xl max-md:px-3 max-md:py-3"
            >
              <span className="bg-muted/60 text-foreground grid size-8 shrink-0 place-items-center rounded-md max-md:size-9 max-md:rounded-lg">
                <PlatformIcon platform={build.id} className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-foreground block text-[13px] leading-tight font-medium max-md:text-[14.5px]">
                  {build.label}
                </span>
                <span className="text-muted-foreground block truncate text-[11px] max-md:text-[12.5px]">
                  {size ? `${build.format} · ${size}` : build.format}
                </span>
              </span>
              <Download
                className="text-muted-icon group-hover/dl:text-foreground size-3.5 shrink-0 transition-all group-hover/dl:translate-y-0.5 max-md:size-4"
                strokeWidth={1.8}
              />
            </a>
          )
        })}
      </div>

      <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px]">
        <button
          type="button"
          onClick={copyLinuxCommand}
          className="text-muted-foreground hover:bg-accent/70 hover:text-foreground inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors max-md:h-11 max-md:w-full max-md:gap-2 max-md:rounded-xl max-md:px-3 max-md:text-[13px]"
        >
          {copied ? (
            <Check className="text-success size-3" strokeWidth={2} />
          ) : (
            <Copy className="size-3" strokeWidth={1.8} />
          )}
          <span>{copied ? "Copied command" : "Copy Linux command"}</span>
        </button>
      </div>
    </div>
  )
}

export function OrlonCodePopout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()

  // A phone has no room beside the drawer, so the downloads get the centre of
  // the screen as their own dialog. A desktop keeps them beside the rail,
  // which stays out of the way while you read.
  if (isMobile)
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-2xl p-1.5 max-md:w-[calc(100vw-2rem)] max-md:rounded-3xl max-md:bg-popover max-md:p-2">
          <DialogTitle className="sr-only">Orlon Code downloads</DialogTitle>
          <OrlonCodeLinks open={open} onNavigate={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={12}
        collisionPadding={12}
        className="bg-popover/95 border-border/70 w-[296px] rounded-2xl p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <OrlonCodeLinks open={open} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
