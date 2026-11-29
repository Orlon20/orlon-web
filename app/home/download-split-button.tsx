"use client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CODE_BUILDS, desktopPlatform, type CodePlatform } from "@/lib/code-platform"
import { cn } from "@/lib/utils"
import { ChevronDown, Download } from "lucide-react"
import { useState, useSyncExternalStore } from "react"

const noopSubscribe = () => () => {}

/**
 * The release's one action: the build for the platform you are reading on,
 * with the other build one caret away. Detection happens after hydration, so
 * the server renders the generic label and a static page keeps working.
 */
export function DownloadSplitButton({
  className,
  align = "start",
}: {
  className?: string
  align?: "start" | "center"
}) {
  const detected = useSyncExternalStore(noopSubscribe, desktopPlatform, () => undefined)
  const [chosen, setChosen] = useState<CodePlatform | null>(null)
  const active = chosen ?? detected ?? "windows"
  const build = CODE_BUILDS.find((entry) => entry.id === active) ?? CODE_BUILDS[0]
  const label = detected ? `Download for ${build.label}` : "Download Orlon Code"

  return (
    <div className={cn("flex flex-col gap-2", align === "center" ? "items-center" : "items-start", className)}>
      <div className="inline-flex h-11 items-stretch overflow-hidden rounded-full bg-white text-black">
        <a
          href={build.href}
          download={build.filename}
          className="ease-standard group inline-flex items-center gap-2 pr-4 pl-5 text-sm font-medium transition-colors duration-(--duration-hover) hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:outline-none active:bg-white/80"
        >
          <Download aria-hidden className="size-4" strokeWidth={1.8} />
          {label}
        </a>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Other platforms"
              className="ease-standard grid w-10 place-items-center shadow-[inset_1px_0_0_rgba(0,0,0,0.15)] text-black/70 transition-colors duration-(--duration-hover) hover:bg-white/90 hover:text-black focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:outline-none data-[state=open]:bg-black/[0.06]"
            >
              <ChevronDown
                aria-hidden
                className="size-4 transition-transform duration-(--duration-hover) in-data-[state=open]:rotate-180"
                strokeWidth={2}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={10}
            className="w-64 rounded-2xl border-white/12 bg-[#0c0c0e]/95 p-1.5 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl"
          >
            {CODE_BUILDS.map((entry) => (
              <DropdownMenuItem
                key={entry.id}
                asChild
                className="cursor-pointer rounded-xl px-3 py-2.5 focus:bg-white/[0.08] focus:text-white"
              >
                <a
                  href={entry.href}
                  download={entry.filename}
                  onClick={() => setChosen(entry.id)}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-white">
                      {entry.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-white/55">
                      {entry.format}
                    </span>
                  </span>
                  <Download
                    aria-hidden
                    className="size-3.5 shrink-0 text-white/50"
                    strokeWidth={1.8}
                  />
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className={cn("text-xs text-white/55", align === "center" && "text-center")}>
        {detected
          ? "Both builds are the same release."
          : "Available for Windows and Linux desktops."}
      </p>
    </div>
  )
}
