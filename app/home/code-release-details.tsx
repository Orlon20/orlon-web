"use client"

import { PlatformIcon } from "@/components/marketing/platform-icon"
import { copyText } from "@/lib/clipboard"
import {
  CODE_BUILDS,
  desktopPlatform,
  formatReleaseDate,
  formatReleaseSize,
  type CodePlatform,
} from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { Check, ChevronDown, Copy } from "lucide-react"
import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"

const noopSubscribe = () => () => {}

export function CodeReleaseDetails({
  selectedPlatform,
  onSelectPlatform,
}: {
  selectedPlatform: CodePlatform | null
  onSelectPlatform: (platform: CodePlatform) => void
}) {
  const detected = useSyncExternalStore(
    noopSubscribe,
    desktopPlatform,
    () => undefined
  )
  const release = useCodeRelease()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const active = selectedPlatform ?? detected ?? CODE_BUILDS[0].id
  const build =
    CODE_BUILDS.find((entry) => entry.id === active) ?? CODE_BUILDS[0]
  const size = formatReleaseSize(release?.[build.id]?.size)
  const published = formatReleaseDate(release?.publishedAt)
  const notes = release?.releaseNotes?.trim()

  const copyCommand = async () => {
    if (!(await copyText(build.installHint))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  const platformRefs = useRef<Array<HTMLButtonElement | null>>([])
  // One tab stop on the chosen platform; arrows move and choose, Home/End
  // jump to the ends. (A radiogroup, not a tablist: there is no tabpanel.)
  const onPlatformKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = CODE_BUILDS.findIndex((entry) => entry.id === build.id)
    let next = current
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (current + 1) % CODE_BUILDS.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (current - 1 + CODE_BUILDS.length) % CODE_BUILDS.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = CODE_BUILDS.length - 1
    else return
    event.preventDefault()
    onSelectPlatform(CODE_BUILDS[next].id)
    platformRefs.current[next]?.focus()
  }

  return (
    <div className="mt-5 max-w-md border-t border-white/[0.08] pt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="release-details-panel"
        onClick={() => setOpen((v) => !v)}
        className="ease-standard inline-flex items-center gap-2 rounded-lg py-1.5 text-xs font-medium text-white/60 transition-colors duration-(--duration-hover) hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
      >
        <span>Release details &amp; install instructions</span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-3.5 transition-transform duration-150",
            open && "rotate-180"
          )}
          strokeWidth={2}
        />
      </button>

      <div
        id="release-details-panel"
        className={cn(
          "ease-standard grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pt-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/55">
        {release?.version ? (
          <span className="font-mono text-white/80 tabular-nums">
            Version {release.version}
          </span>
        ) : (
          <span>Latest desktop release</span>
        )}
        {published && (
          <>
            <span aria-hidden className="text-white/25">
              ·
            </span>
            <span>{published}</span>
          </>
        )}
        {size && (
          <>
            <span aria-hidden className="text-white/25">
              ·
            </span>
            <span className="tabular-nums">{size}</span>
          </>
        )}
      </div>

      {notes && (
        <p className="mt-3 text-[13px] leading-relaxed text-white/60">
          {notes}
        </p>
      )}

      <div className="mt-4">
        <div
          role="radiogroup"
          aria-label="Installation instructions"
          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.02] p-0.5"
        >
          {CODE_BUILDS.map((entry, index) => {
            const selected = entry.id === build.id
            return (
              <button
                key={entry.id}
                ref={(node) => {
                  platformRefs.current[index] = node
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onKeyDown={onPlatformKeyDown}
                onClick={() => onSelectPlatform(entry.id)}
                className={cn(
                  "ease-standard inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-(--duration-hover) focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none",
                  selected
                    ? "bg-white/[0.1] text-white"
                    : "text-white/50 hover:text-white/80"
                )}
              >
                <PlatformIcon platform={entry.id} className="size-3.5" />
                {entry.label}
              </button>
            )
          })}
        </div>

        <div className="mt-2.5 rounded-xl border border-white/[0.08] bg-[#08080a] px-3.5 py-2.5">
          {build.id === "linux" ? (
            <div className="flex items-center justify-between gap-3">
              <code className="min-w-0 overflow-x-auto font-mono text-[11.5px] whitespace-nowrap text-white/75 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {build.installHint}
              </code>
              <button
                type="button"
                onClick={copyCommand}
                aria-label="Copy Linux install command"
                className="ease-standard inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/60 transition-colors duration-(--duration-hover) hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
              >
                {copied ? (
                  <>
                    <Check className="size-3 text-white" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" strokeWidth={1.8} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-white/65">
              Download{" "}
              <code className="font-mono text-white/85">{build.filename}</code>{" "}
              and run the installer.
            </p>
          )}
        </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}
