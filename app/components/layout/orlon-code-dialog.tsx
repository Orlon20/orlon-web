"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { copyText } from "@/lib/clipboard"
import { WindowsLogo } from "@phosphor-icons/react"
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  Files,
  Folder,
  Terminal,
} from "lucide-react"
import Image from "next/image"
import { useEffect, useId, useState, useSyncExternalStore } from "react"

const PLATFORMS = {
  windows: {
    label: "Windows",
    format: "EXE installer",
    requirements: "64-bit installer",
    filename: "orlon-code-win-x64.exe",
    href: process.env.NEXT_PUBLIC_ORLON_CODE_WINDOWS_URL ||
      "/api/orlon/code-download/orlon-code-win-x64.exe",
    icon: WindowsLogo,
  },
  linux: {
    label: "Linux",
    format: "AppImage",
    requirements: "x86_64 · AppImage",
    filename: "orlon-code-linux-x86_64.AppImage",
    href: process.env.NEXT_PUBLIC_ORLON_CODE_LINUX_URL ||
      "/api/orlon/code-download/orlon-code-linux-x86_64.AppImage",
    icon: Terminal,
  },
}

type Platform = keyof typeof PLATFORMS
type Release = {
  version: string | null
  releaseNotes?: string
  windows?: { size: number }
  linux?: { size: number }
}

const LINUX_COMMAND = [
  `chmod +x ./${PLATFORMS.linux.filename}`,
  `./${PLATFORMS.linux.filename}`,
].join("\n")
const noopSubscribe = () => () => {}

function OrlonCodeMark() {
  return (
    <Image
      src="/orlon-code-icon.png"
      alt=""
      width={40}
      height={40}
      unoptimized
      className="border-border/65 size-10 shrink-0 rounded-[25%] border sm:size-11"
    />
  )
}

function desktopPlatform(): Platform | null {
  const identity = `${navigator.platform} ${navigator.userAgent}`
  if (/android|iphone|ipad|ipod/i.test(identity) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return null
  if (/windows|win32|win64/i.test(identity)) return "windows"
  if (/linux/i.test(identity) && !/aarch64|arm64|armv\d|cros/i.test(identity)) return "linux"
  return null
}

function WorkspacePreview() {
  return (
    <div
      role="img"
      aria-label="Orlon Code workspace preview with a file tree, a code editor, and a chat refining the active file"
      className="bg-background border-border/75 overflow-hidden rounded-xl border"
    >
      <div aria-hidden className="border-border/60 text-muted-foreground relative grid h-6 place-items-center border-b text-[10px]">
        <div className="absolute left-3 flex gap-1">
          <span className="bg-muted-icon/55 size-1.5 rounded-full" />
          <span className="bg-muted-icon/40 size-1.5 rounded-full" />
          <span className="bg-muted-icon/30 size-1.5 rounded-full" />
        </div>
        Orlon Code
      </div>
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_5.75rem] sm:grid-cols-[4.75rem_minmax(0,1fr)_6.5rem]">
        <div className="text-muted-foreground border-border/60 hidden min-w-0 border-r px-2 py-2 sm:block">
          <div className="text-foreground mb-2 flex items-center gap-1.5 text-[10px] font-medium">
            <Files className="size-3" />
            Files
          </div>
          <div className="flex items-center gap-1.5 text-[10px]">
            <Folder className="size-3" />
            src
          </div>
          <div className="bg-selected text-foreground my-1 -mx-1 flex items-center gap-1 rounded px-1 py-0.5 text-[10px]">
            <FileCode2 className="size-3" />
            App.tsx
          </div>
          <div className="pl-1 text-[9px]">package.json</div>
        </div>
        <div className="min-w-0">
          <div className="border-border/60 text-muted-foreground flex h-5 items-center gap-1.5 border-b px-2 text-[9px]">
            <FileCode2 className="size-3" />
            App.tsx
          </div>
          <pre className="text-foreground/75 overflow-hidden px-2 py-1.5 font-mono text-[9px] leading-[1.4] sm:text-[10px]">
            <code>
              <span className="text-muted-foreground/70">1  </span><span className="text-primary">function</span>{" Workspace() {\n"}
              <span className="text-muted-foreground/70">2  </span>{"  "}<span className="text-primary">return</span>{" (\n"}
              <span className="text-muted-foreground/70">3  </span>{"    <Editor />\n"}
              <span className="text-muted-foreground/70">4  </span>{"  )\n"}
              <span className="text-muted-foreground/70">5  </span>{"}"}
            </code>
          </pre>
        </div>
        <div className="border-border/60 flex min-w-0 flex-col gap-1 border-l p-1.5 sm:p-2">
          <span className="text-foreground text-[10px] font-medium">Orlon</span>
          <span className="bg-selected text-foreground rounded-md p-1.5 text-[9px] leading-tight">Refine this component.</span>
          <div className="flex flex-col gap-1 px-0.5 py-1">
            <span className="bg-muted-icon/35 h-0.5 w-full rounded" />
            <span className="bg-muted-icon/30 h-0.5 w-5/6 rounded" />
            <span className="bg-muted-icon/30 h-0.5 w-2/3 rounded" />
          </div>
          <span className="border-border/65 text-muted-foreground mt-auto truncate rounded-md border px-1.5 py-1 text-[9px]">Ask anything</span>
        </div>
      </div>
    </div>
  )
}

function LinuxInstructions() {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle")

  useEffect(() => {
    if (copyState === "idle") return
    const timer = window.setTimeout(() => setCopyState("idle"), 2400)
    return () => window.clearTimeout(timer)
  }, [copyState])

  return (
    <>
      <p>Open a terminal in your Downloads folder and run these commands.</p>
      <div className="bg-background border-border/70 relative mt-2 rounded-lg border p-2.5 pr-11">
        <pre className="text-foreground overflow-x-auto text-[11px] leading-relaxed">
          <code>{LINUX_COMMAND}</code>
        </pre>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Copy Linux commands"
          className="text-muted-foreground absolute top-1.5 right-1.5 size-7 rounded-md"
          onClick={async () => setCopyState(await copyText(LINUX_COMMAND) ? "copied" : "failed")}
        >
          {copyState === "copied" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </Button>
      </div>
      <span role="status" className={copyState === "failed" ? "mt-1 block text-xs" : "sr-only"}>
        {copyState === "copied" ? "Commands copied" : copyState === "failed" ? "Select the commands to copy them." : ""}
      </span>
    </>
  )
}

export function OrlonCodeDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const detected = useSyncExternalStore(noopSubscribe, desktopPlatform, () => undefined)
  const [selected, setSelected] = useState<Platform | null>(null)
  const [release, setRelease] = useState<Release | null>(null)
  const id = useId()
  const active = selected ?? detected ?? "windows"
  const platform = PLATFORMS[active]
  const size = release?.[active]?.size ?? 0

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    fetch("/api/orlon/code-release", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data: Release | null) => {
        if (!controller.signal.aborted) setRelease(data)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="bg-card border-border/75 flex max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-[420px] sm:gap-3.5 sm:p-5 motion-reduce:animate-none"
      >
        <DialogHeader className="flex-row items-center gap-2.5 pr-8 text-left">
          <OrlonCodeMark />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <DialogTitle className="text-lg leading-tight tracking-tight sm:text-xl">
                Orlon Code
              </DialogTitle>
              {release?.version && (
                <span className="text-muted-foreground border-border/75 rounded-full border px-1.5 py-0.5 text-[10px] tabular-nums">
                  v{release.version}
                </span>
              )}
            </div>
            <DialogDescription className="text-xs leading-snug">
              An AI coding workspace for your local projects.
            </DialogDescription>
          </div>
        </DialogHeader>

        <WorkspacePreview />

        <fieldset className="min-w-0">
          <legend className="text-foreground mb-1.5 text-xs font-medium">Select your platform</legend>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PLATFORMS) as Platform[]).map((key) => {
              const { label, icon: Icon, requirements } = PLATFORMS[key]
              return (
                <label
                  key={key}
                  className="border-border/85 bg-background hover:bg-accent has-checked:bg-selected has-checked:border-muted-icon/70 has-focus-visible:ring-ring flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border px-2.5 py-2 transition-[background-color,border-color] outline-none has-focus-visible:ring-[3px]"
                >
                  <input
                    type="radio"
                    name={id}
                    value={key}
                    checked={key === active}
                    onChange={() => setSelected(key)}
                    className="sr-only"
                  />
                  <span className="flex items-center gap-1.5 text-sm font-semibold sm:gap-2">
                    <Icon aria-hidden className="text-muted-icon size-4 shrink-0" strokeWidth={1.8} />
                    {label}
                    {key === active && (
                      <span className="bg-foreground text-background ml-auto grid size-3.5 shrink-0 place-items-center rounded-full">
                        <Check aria-hidden className="size-2.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground text-xs">{requirements}</span>
                </label>
              )
            })}
          </div>
          {detected === null && (
            <p className="text-muted-foreground mt-2 text-xs">Available for Windows and Linux desktops.</p>
          )}
        </fieldset>

        <div className="space-y-1">
          <Button asChild size="lg" className="h-10 w-full rounded-xl">
            <a href={platform.href} download={platform.filename}>
              <Download aria-hidden className="size-4" strokeWidth={1.9} />
              Download for {platform.label}
            </a>
          </Button>
          <p className="text-muted-foreground text-center text-xs tabular-nums">
            {platform.format}{size > 0 ? ` · ${(size / (1024 * 1024)).toFixed(1)} MB` : ""}
          </p>
        </div>

        <div className="border-border/65 divide-border/65 divide-y border-t">
          <details className="group" key={active}>
            <summary className="text-foreground focus-visible:ring-ring flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
              <Terminal aria-hidden className="text-muted-icon size-4" strokeWidth={1.8} />
              Installation instructions
              <ChevronDown aria-hidden className="text-muted-icon ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="text-muted-foreground pb-2 text-sm leading-relaxed">
              {active === "linux" ? <LinuxInstructions /> : (
                <p>Open the downloaded <span className="text-foreground">.exe</span> and follow the setup prompts.</p>
              )}
            </div>
          </details>
          {release?.releaseNotes && (
            <details className="group">
              <summary className="text-foreground focus-visible:ring-ring flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
                Release notes
                <ChevronDown aria-hidden className="text-muted-icon ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="text-muted-foreground pb-2 text-sm leading-relaxed break-words whitespace-pre-line">
                {release.releaseNotes}
              </p>
            </details>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
