"use client"

import { PlatformIcon } from "@/components/marketing/platform-icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  CODE_BUILDS,
  desktopPlatform,
  formatReleaseSize,
  type CodePlatform,
} from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { ChevronDown, Download } from "lucide-react"
import { useState, useSyncExternalStore } from "react"

const noopSubscribe = () => () => {}

/**
 * Reusable split download button for Orlon Code.
 * Primary action immediately initiates the recommended OS installer download;
 * the chevron opens a compact anchored menu with all available installers.
 */
export function DownloadSplitButton({
  className,
  align = "start",
  variant = "primary",
  showSublabel = true,
  selectedPlatform,
  onSelectPlatform,
}: {
  className?: string
  align?: "start" | "center" | "end"
  variant?: "primary" | "secondary"
  showSublabel?: boolean
  selectedPlatform?: CodePlatform | null
  onSelectPlatform?: (platform: CodePlatform) => void
}) {
  const detected = useSyncExternalStore(
    noopSubscribe,
    desktopPlatform,
    () => undefined
  )
  const [internalChosen, setInternalChosen] = useState<CodePlatform | null>(
    null
  )
  const release = useCodeRelease()

  const chosen = selectedPlatform ?? internalChosen
  const active = chosen ?? detected ?? CODE_BUILDS[0].id
  const build =
    CODE_BUILDS.find((entry) => entry.id === active) ?? CODE_BUILDS[0]
  const activeSize = formatReleaseSize(release?.[build.id]?.size)
  const label = "Download Orlon Code"
  const sublabel = `Desktop coding app · ${build.label}${activeSize ? ` · ${activeSize}` : ""}`

  const selectBuild = (platform: CodePlatform) => {
    setInternalChosen(platform)
    onSelectPlatform?.(platform)
  }

  const isPrimary = variant === "primary"

  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        align === "center"
          ? "items-center"
          : align === "end"
            ? "items-end"
            : "items-start",
        className
      )}
    >
      <div
        className={cn(
          "inline-flex h-11 max-w-full items-stretch overflow-hidden rounded-full",
          isPrimary
            ? "bg-white text-black"
            : "border border-white/15 bg-white/[0.08] text-white backdrop-blur-sm",
          className?.includes("w-full") && "w-full sm:w-auto"
        )}
      >
        <a
          href={build.href}
          download={build.filename}
          className={cn(
            "ease-standard inline-flex flex-1 items-center justify-center gap-2 pr-4 pl-5 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-hover) focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:outline-none sm:flex-initial",
            isPrimary
              ? "hover:bg-white/90 active:bg-white/80"
              : "hover:bg-white/[0.14] active:bg-white/[0.18]"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark */}
          <img
            src="/orlon-code-icon.png?v=sculpted-2"
            alt=""
            aria-hidden="true"
            className="size-4.5 shrink-0 rounded-[4px]"
          />
          <span>{label}</span>
        </a>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Choose another installer"
              className={cn(
                "ease-standard grid w-10 place-items-center transition-colors duration-(--duration-hover) focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:outline-none",
                isPrimary
                  ? "text-black/70 shadow-[inset_1px_0_0_rgba(0,0,0,0.14)] hover:bg-white/90 hover:text-black data-[state=open]:bg-black/[0.06]"
                  : "text-white/70 shadow-[inset_1px_0_0_rgba(255,255,255,0.12)] hover:bg-white/[0.14] hover:text-white data-[state=open]:bg-white/[0.14]"
              )}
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
            sideOffset={8}
            collisionPadding={12}
            className="w-[260px] rounded-2xl border border-white/12 bg-[#111114]/95 p-1.5 text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl duration-150"
          >
            <DropdownMenuLabel className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-white/50">
              <span>Orlon Code installers</span>
              {release?.version && (
                <span className="font-mono text-white/60 tabular-nums">
                  v{release.version}
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="mx-1.5 bg-white/[0.08]" />
            {CODE_BUILDS.map((entry) => {
              const size = formatReleaseSize(release?.[entry.id]?.size)
              const isRecommended = detected === entry.id
              const isSelected = active === entry.id
              return (
                <DropdownMenuItem
                  key={entry.id}
                  asChild
                  className={cn(
                    "cursor-pointer rounded-xl px-2.5 py-2 focus:bg-white/[0.08] focus:text-white",
                    isSelected && "bg-white/[0.05]"
                  )}
                >
                  <a
                    href={entry.href}
                    download={entry.filename}
                    onClick={() => selectBuild(entry.id)}
                    className="flex items-center gap-3"
                  >
                    <PlatformIcon
                      platform={entry.id}
                      className="size-4 shrink-0 text-white/75"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[13px] font-medium text-white">
                          {entry.label}
                        </span>
                        {isRecommended && (
                          <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-white/65">
                            Recommended
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-white/50 tabular-nums">
                        {size ? `${entry.format} · ${size}` : entry.format}
                      </span>
                    </span>
                    <Download
                      aria-hidden
                      className="size-3.5 shrink-0 text-white/45"
                      strokeWidth={1.8}
                    />
                  </a>
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {showSublabel && (
        <p className="text-xs leading-4 text-white/45 tabular-nums">
          {sublabel}
        </p>
      )}
    </div>
  )
}
