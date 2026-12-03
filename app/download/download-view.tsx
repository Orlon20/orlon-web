"use client"

import { PlatformIcon } from "@/components/marketing/platform-icon"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import {
  ANDROID_APP,
  formatSmallSize,
  visitorDevice,
  type VisitorDevice,
} from "@/lib/android-app"
import { copyText } from "@/lib/clipboard"
import {
  CODE_BUILDS,
  formatReleaseDate,
  formatReleaseSize,
  type CodeBuild,
} from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { AndroidLogo, AppleLogo } from "@phosphor-icons/react"
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Globe,
  type LucideIcon,
} from "lucide-react"
import Image from "next/image"
import { useState, useSyncExternalStore } from "react"

const noopSubscribe = () => () => {}

const PAGE_WIDTH = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const PANEL =
  "rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7"
const ROW =
  "flex min-h-16 items-center gap-4 border-t border-white/[0.07] py-3.5 first:border-t-0"
const ROW_ICON =
  "grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-white/85"
const PRIMARY_BUTTON =
  "ease-standard inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) outline-none hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.98]"
const QUIET_BUTTON =
  "ease-standard inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-white/[0.07] px-4 text-sm font-medium text-white transition-[background-color,transform] duration-(--duration-hover) outline-none hover:bg-white/[0.11] focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.98]"

/** Row actions shrink to a round icon button on phones, so the text beside them has room. */
const ROW_BUTTON = "max-sm:w-10 max-sm:px-0"

type Recommendation = {
  title: string
  detail: string
  href: string
  download?: string
  action: string
  icon: React.ReactNode
}

function recommendationFor(
  device: VisitorDevice | undefined,
  sizes: Partial<Record<CodeBuild["id"], string | null>>
): Recommendation {
  const chatIcon = (
    <Image
      src="/icon-192.png"
      alt=""
      aria-hidden
      width={44}
      height={44}
      className="size-11 rounded-xl"
    />
  )
  const codeIcon = (
    <Image
      src="/orlon-code-icon.png"
      alt=""
      aria-hidden
      width={44}
      height={44}
      className="size-11 rounded-xl"
    />
  )
  if (device === "android") {
    return {
      title: "Orlon for Android",
      detail: `Version ${ANDROID_APP.version} · ${formatSmallSize(ANDROID_APP.sizeBytes)} APK`,
      href: ANDROID_APP.href,
      download: ANDROID_APP.filename,
      action: "Download for Android",
      icon: chatIcon,
    }
  }
  if (device === "windows" || device === "linux") {
    const build = CODE_BUILDS.find((entry) => entry.id === device)!
    const size = sizes[device]
    return {
      title: "Orlon Code",
      detail: `${build.label} · ${build.format}${size ? ` · ${size}` : ""}`,
      href: build.href,
      download: build.filename,
      action: `Download for ${build.label}`,
      icon: codeIcon,
    }
  }
  return {
    title: "Orlon Chat",
    detail:
      device === "ios"
        ? "Runs in Safari. Add it to your Home Screen for an app icon."
        : "Runs in your browser. Nothing to install.",
    href: "/",
    action: "Open Orlon Chat",
    icon: chatIcon,
  }
}

function PlatformRow({
  icon,
  name,
  detail,
  children,
}: {
  icon: React.ReactNode
  name: string
  detail: string
  children?: React.ReactNode
}) {
  return (
    <li className={ROW}>
      <span aria-hidden className={ROW_ICON}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-white">{name}</p>
        <p className="mt-0.5 text-[13px] leading-5 text-white/55">{detail}</p>
      </div>
      {children}
    </li>
  )
}

function LucideMark({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon className="size-[18px]" strokeWidth={1.7} />
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/40 py-1.5 pr-1.5 pl-3.5">
      <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-white/80">
        {command}
      </code>
      <button
        type="button"
        onClick={async () => {
          if (!(await copyText(command))) return
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        }}
        aria-label={copied ? "Copied" : "Copy command"}
        className="ease-standard grid size-8 shrink-0 place-items-center rounded-lg text-white/60 transition-colors duration-(--duration-hover) outline-none hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {copied ? (
          <Check className="size-4" strokeWidth={1.8} />
        ) : (
          <Copy className="size-4" strokeWidth={1.8} />
        )}
      </button>
    </div>
  )
}

export function DownloadView() {
  const device = useSyncExternalStore(
    noopSubscribe,
    visitorDevice,
    () => undefined
  )
  const release = useCodeRelease()
  const sizes = {
    windows: formatReleaseSize(release?.windows?.size),
    linux: formatReleaseSize(release?.linux?.size),
  }
  const published = formatReleaseDate(release?.publishedAt)
  const notes = release?.releaseNotes?.trim()
  const pick = recommendationFor(device, sizes)
  const linux = CODE_BUILDS.find((entry) => entry.id === "linux")!

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-black font-sans text-white [color-scheme:dark]">
      <SiteHeader
        anchors={[
          { href: "#orlon-chat", label: "Orlon Chat" },
          { href: "#orlon-code", label: "Orlon Code" },
          { href: "#install", label: "Install help" },
        ]}
      />

      <main id="main-content">
        {/* Hero: one recommended download for the device in hand. */}
        <section aria-labelledby="download-heading" className="relative isolate">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_70%_at_50%_0%,rgba(255,255,255,0.07),transparent_70%)]"
          />
          <div className={cn(PAGE_WIDTH, "pt-16 pb-14 text-center sm:pt-24 sm:pb-18")}>
            <h1
              id="download-heading"
              className="mx-auto max-w-2xl text-[clamp(34px,5vw,56px)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance"
            >
              Get Orlon on every device
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base leading-7 text-pretty text-white/66 sm:text-lg sm:leading-8">
              Orlon Chat on the web and Android. Orlon Code on Windows and
              Linux.
            </p>

            <div
              className={cn(
                PANEL,
                "mx-auto mt-10 flex max-w-xl flex-col items-center gap-5 text-left sm:flex-row sm:p-5",
                device === undefined && "invisible"
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-4 self-stretch sm:self-auto">
                {pick.icon}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white/50">
                    Recommended for this device
                  </p>
                  <p className="mt-0.5 text-[15px] font-medium">{pick.title}</p>
                  <p className="mt-0.5 text-[13px] leading-5 text-white/55">
                    {pick.detail}
                  </p>
                </div>
              </div>
              <a
                href={pick.href}
                download={pick.download}
                className={cn(PRIMARY_BUTTON, "w-full sm:w-auto")}
              >
                {pick.download ? (
                  <Download aria-hidden className="size-4" strokeWidth={2} />
                ) : null}
                {pick.action}
                {pick.download ? null : (
                  <ArrowRight aria-hidden className="size-4" strokeWidth={2} />
                )}
              </a>
            </div>
          </div>
        </section>

        <section
          aria-label="All downloads"
          className="border-t border-white/[0.07] bg-[#070707] py-14 sm:py-20"
        >
          <div className={cn(PAGE_WIDTH, "grid gap-5 lg:grid-cols-2 lg:gap-6")}>
            {/* Orlon Chat */}
            <article id="orlon-chat" className={cn(PANEL, "scroll-mt-24")}>
              <header className="flex items-center gap-3.5">
                <Image
                  src="/icon-192.png"
                  alt=""
                  aria-hidden
                  width={40}
                  height={40}
                  className="size-10 rounded-[10px]"
                />
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">
                    Orlon Chat
                  </h2>
                  <p className="text-[13px] text-white/55">
                    Research, write and create with sources.
                  </p>
                </div>
              </header>
              <ul className="mt-5">
                <PlatformRow
                  icon={<LucideMark icon={Globe} />}
                  name="Web"
                  detail="Any modern browser. Nothing to install."
                >
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
                  <a href="/" className={QUIET_BUTTON}>
                    Open
                  </a>
                </PlatformRow>
                <PlatformRow
                  icon={<AndroidLogo className="size-[18px]" />}
                  name="Android"
                  detail={`Version ${ANDROID_APP.version} · ${formatSmallSize(ANDROID_APP.sizeBytes)} APK`}
                >
                  <a
                    href={ANDROID_APP.href}
                    download={ANDROID_APP.filename}
                    className={cn(PRIMARY_BUTTON, ROW_BUTTON)}
                  >
                    <Download aria-hidden className="size-4" strokeWidth={2} />
                    <span className="max-sm:sr-only">Download</span>
                  </a>
                </PlatformRow>
                <PlatformRow
                  icon={<AppleLogo className="size-[18px]" />}
                  name="iPhone and iPad"
                  detail="Open orlon.org in Safari, tap Share, then Add to Home Screen."
                />
              </ul>
            </article>

            {/* Orlon Code */}
            <article id="orlon-code" className={cn(PANEL, "scroll-mt-24")}>
              <header className="flex items-center gap-3.5">
                <Image
                  src="/orlon-code-icon.png"
                  alt=""
                  aria-hidden
                  width={40}
                  height={40}
                  className="size-10 rounded-[10px]"
                />
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold tracking-tight">
                    Orlon Code
                  </h2>
                  <p className="text-[13px] text-white/55">
                    {release?.version
                      ? `Version ${release.version}${published ? ` · ${published}` : ""}`
                      : "The desktop coding app."}
                  </p>
                </div>
              </header>
              <ul className="mt-5">
                {CODE_BUILDS.map((build) => (
                  <PlatformRow
                    key={build.id}
                    icon={<PlatformIcon platform={build.id} className="size-[18px]" />}
                    name={build.label}
                    detail={`${build.format}${sizes[build.id] ? ` · ${sizes[build.id]}` : ""}`}
                  >
                    <a
                      href={build.href}
                      download={build.filename}
                      className={cn(PRIMARY_BUTTON, ROW_BUTTON)}
                    >
                      <Download aria-hidden className="size-4" strokeWidth={2} />
                      <span className="max-sm:sr-only">Download</span>
                    </a>
                  </PlatformRow>
                ))}
                <PlatformRow
                  icon={<AppleLogo className="size-[18px]" />}
                  name="macOS"
                  detail="Not available yet. Orlon Chat works in Safari."
                />
              </ul>
              {notes ? (
                <details className="group mt-4 border-t border-white/[0.07] pt-4">
                  <summary className="ease-standard cursor-pointer list-none text-[13px] font-medium text-white/60 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:text-white [&::-webkit-details-marker]:hidden">
                    What&apos;s new in {release?.version}
                  </summary>
                  <p className="mt-2 text-[13px] leading-6 whitespace-pre-line text-white/60">
                    {notes}
                  </p>
                </details>
              ) : null}
            </article>
          </div>
        </section>

        {/* Install help */}
        <section
          id="install"
          aria-labelledby="install-heading"
          className="scroll-mt-20 border-t border-white/[0.07] py-14 sm:py-20"
        >
          <div className={PAGE_WIDTH}>
            <h2
              id="install-heading"
              className="text-[26px] font-semibold tracking-tight sm:text-[32px]"
            >
              Installing
            </h2>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              <div className={PANEL}>
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <AndroidLogo aria-hidden className="size-[18px] text-white/80" />
                  Android
                </p>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-6 text-white/64">
                  <li>Open the downloaded orlon.apk.</li>
                  <li>
                    If Android asks, allow your browser to install apps.
                  </li>
                  <li>Tap Install, then open Orlon.</li>
                </ol>
              </div>
              <div className={PANEL}>
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <PlatformIcon platform="windows" className="size-[18px] text-white/80" />
                  Windows
                </p>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13.5px] leading-6 text-white/64">
                  <li>Run the downloaded .exe installer.</li>
                  <li>
                    If SmartScreen appears, choose More info, then Run anyway.
                  </li>
                  <li>Open Orlon Code from the Start menu.</li>
                </ol>
              </div>
              <div className={PANEL}>
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <PlatformIcon platform="linux" className="size-[18px] text-white/80" />
                  Linux
                </p>
                <p className="mt-3 text-[13.5px] leading-6 text-white/64">
                  Make the AppImage executable, then run it from the folder
                  you saved it to.
                </p>
                <CopyCommand command={linux.installHint} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
