"use client"

import { PlatformIcon } from "@/components/marketing/platform-icon"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { copyText } from "@/lib/clipboard"
import { CODE_BUILDS, formatReleaseSize } from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { ArrowUpRight, Check, Copy, Download } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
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
        <div className="border-border/55 flex items-center gap-2.5 border-b px-1 pt-0.5 pb-2.5">
          <div className="border-border/50 grid size-9 shrink-0 place-items-center rounded-xl border bg-zinc-950 p-1.5 shadow-xs">
            <Image
              src="/orlon-code-icon.png"
              alt=""
              width={24}
              height={24}
              unoptimized
              className="size-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-foreground text-[13.5px] font-semibold tracking-tight">
                Orlon Code
              </span>
              {release?.version && (
                <span className="text-foreground/80 border-border/55 bg-muted/60 rounded-full border px-1.5 py-px text-[10px] font-medium tabular-nums">
                  v{release.version}
                </span>
              )}
            </div>
            <p className="text-muted-foreground truncate text-[11px]">
              Desktop client for local codebases
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        {CODE_BUILDS.map((build) => {
          const size = formatReleaseSize(release?.[build.id]?.size)
          return (
            <a
              key={build.id}
              href={build.href}
              download={build.filename}
              onClick={onNavigate}
              className="group/dl border-border/55 bg-muted/35 hover:bg-accent/80 hover:border-border/80 active:bg-selected focus-visible:ring-ring flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors outline-none focus-visible:ring-[2px]"
            >
              <span className="bg-background/70 border-border/50 text-foreground grid size-8 shrink-0 place-items-center rounded-lg border">
                <PlatformIcon platform={build.id} className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-foreground block text-[13px] leading-tight font-medium">
                  {build.label}
                </span>
                <span className="text-muted-foreground block truncate text-[11px]">
                  {size ? `${build.format} · ${size}` : build.format}
                </span>
              </span>
              <Download
                className="text-muted-icon group-hover/dl:text-foreground size-3.5 shrink-0 transition-all group-hover/dl:translate-y-0.5"
                strokeWidth={1.8}
              />
            </a>
          )
        })}
      </div>

      <div className="border-border/55 flex items-center justify-between gap-1 border-t pt-2 text-[11px]">
        <button
          type="button"
          onClick={copyLinuxCommand}
          className="text-muted-foreground hover:bg-accent/70 hover:text-foreground inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors"
        >
          {copied ? (
            <Check className="text-success size-3" strokeWidth={2} />
          ) : (
            <Copy className="size-3" strokeWidth={1.8} />
          )}
          <span>{copied ? "Copied command" : "Copy Linux command"}</span>
        </button>
        <Link
          href="/home#orlon-code"
          onClick={onNavigate}
          className="text-muted-foreground hover:bg-accent/70 hover:text-foreground inline-flex items-center gap-0.5 rounded-lg px-2 py-1 font-medium transition-colors"
        >
          <span>Learn more</span>
          <ArrowUpRight className="size-3" strokeWidth={1.8} />
        </Link>
      </div>
    </div>
  )
}

export function OrlonCodePopout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={12}
        className="bg-popover/95 border-border/70 w-[280px] rounded-2xl p-2.5 shadow-[0_16px_44px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <OrlonCodeLinks open={open} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
