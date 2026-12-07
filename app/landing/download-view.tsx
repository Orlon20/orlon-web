"use client"

import { ChatPreview } from "@/app/home/chat-preview"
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
  type CodePlatform,
} from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import {
  AndroidLogo,
  AppleLogo,
  ArrowRight,
  CaretDown,
  Check,
  Copy,
  DownloadSimple,
  Globe,
  LinuxLogo,
  WindowsLogo,
  type Icon,
} from "@phosphor-icons/react"
import Image from "next/image"
import { useState, useSyncExternalStore } from "react"

/*
 * Direction: exact, unhurried, nocturnal. The night side of a planet before
 * dawn (the horizon Orlon already uses) carries the hero; everything else is
 * near-black graphite with hairlines, and the off-white button is the only
 * accent. Signature: every download names its real file, size and version in
 * mono, like a release manifest.
 */

const noopSubscribe = () => () => {}

const PAGE = "mx-auto w-full max-w-[1200px] px-6 sm:px-8"
const HAIRLINE = "border-white/[0.08]"
const TEXT_SECONDARY = "text-white/65"
const MANIFEST = "font-mono text-xs text-white/45 tabular-nums"
const ICON = "size-[18px] shrink-0"

const PRIMARY =
  "ease-standard inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-6 text-[14.5px] font-medium text-[#09090b] shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-[background-color,transform] duration-150 outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] active:scale-[0.98]"
const SECONDARY =
  "ease-standard inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-[#18181b] px-4 text-sm font-medium text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[background-color,border-color,transform] duration-150 outline-none hover:border-white/[0.16] hover:bg-[#222226] focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.98]"
const QUIET_LINK =
  "ease-standard inline-flex h-11 items-center gap-2 rounded-full px-3 text-[14.5px] font-medium text-white/65 transition-colors duration-150 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"

const SECTION_HEADING =
  "text-[32px] leading-[1.15] font-medium tracking-[-0.02em] text-balance text-[#ededed] sm:text-[40px]"
const SECTION_LEAD = cn("mt-4 max-w-[30rem] text-base leading-7", TEXT_SECONDARY)

const PLATFORM_ICON: Record<CodePlatform, Icon> = {
  windows: WindowsLogo,
  linux: LinuxLogo,
}

/** The hero's one download: picked for the device the page is read on. */
type Pick = {
  label: string
  href: string
  download?: string
  manifest: string
}

function pickFor(
  device: VisitorDevice | undefined,
  version: string | null | undefined,
  sizes: Record<CodePlatform, string | null>
): Pick {
  if (device === "android") {
    return {
      label: "Download for Android",
      href: ANDROID_APP.href,
      download: ANDROID_APP.filename,
      manifest: `${ANDROID_APP.filename} · ${formatSmallSize(ANDROID_APP.sizeBytes)} · v${ANDROID_APP.version}`,
    }
  }
  if (device === "windows" || device === "linux") {
    const build = CODE_BUILDS.find((entry) => entry.id === device)!
    return {
      label: `Download Orlon Code for ${build.label}`,
      href: build.href,
      download: build.filename,
      manifest: [build.filename, sizes[device], version ? `v${version}` : null]
        .filter(Boolean)
        .join(" · "),
    }
  }
  return {
    label: "Open Orlon Chat",
    href: "/",
    manifest:
      device === "ios"
        ? "Web app · Add to Home Screen via Safari"
        : "Web app · No installation required",
  }
}

function ProductLabel({
  product,
  name,
  manifest,
}: {
  product: "chat" | "code"
  name: string
  /** Version and date, in the page's mono manifest style. */
  manifest?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src={product === "chat" ? "/icon-192.png?v=mark-3" : "/orlon-code-icon.png?v=mark-2"}
        alt=""
        aria-hidden
        width={32}
        height={32}
        className="size-8 rounded-lg ring-1 ring-white/[0.08]"
      />
      <p className="text-[15px] font-medium text-[#ededed]">{name}</p>
      {manifest ? (
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-white/55 tabular-nums">
          {manifest}
        </span>
      ) : null}
    </div>
  )
}

/** One platform: icon, name, its manifest line, and an action when there is one. */
function PlatformRow({
  icon: IconComponent,
  name,
  manifest,
  recommended = false,
  muted = false,
  children,
}: {
  icon: Icon
  name: string
  manifest: string
  recommended?: boolean
  muted?: boolean
  children?: React.ReactNode
}) {
  return (
    <li
      className={cn(
        "flex min-h-[4.25rem] items-center gap-3.5 border-t py-3.5 transition-colors duration-150",
        HAIRLINE,
        !muted && "hover:bg-white/[0.02]",
        muted && "opacity-60"
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.035] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <IconComponent aria-hidden className={cn(ICON, "text-white/80")} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-[15px] font-medium text-[#ededed]">{name}</p>
          {recommended ? (
            <span className="rounded-full border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-medium tracking-[0.01em] text-white/80">
              Your device
            </span>
          ) : null}
        </div>
        <p className={cn(MANIFEST, "mt-0.5 [overflow-wrap:anywhere]")}>{manifest}</p>
      </div>
      {children}
    </li>
  )
}

function RowDownload({ href, filename }: { href: string; filename: string }) {
  return (
    <a href={href} download={filename} className={cn(SECONDARY, "max-sm:h-11 max-sm:w-11 max-sm:px-0")}>
      <DownloadSimple aria-hidden className="size-4" />
      <span className="max-sm:sr-only">Download</span>
    </a>
  )
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#121215] py-1.5 pr-1.5 pl-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
      <code className="min-w-0 flex-1 truncate font-mono text-xs text-white/80">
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
        className="ease-standard inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-white/55 transition-colors duration-150 outline-none hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {copied ? (
          <>
            <Check className="size-3.5 text-emerald-400" />
            <span className="text-emerald-400">Copied</span>
          </>
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </div>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-4 space-y-2.5">
      {steps.map((step, index) => (
        <li key={step} className={cn("flex items-start gap-3 text-[14.5px] leading-6", TEXT_SECONDARY)}>
          <span
            aria-hidden
            className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-white/[0.08] bg-white/[0.04] font-mono text-[11px] text-white/65 tabular-nums"
          >
            {index + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

export function DownloadView() {
  const device = useSyncExternalStore(noopSubscribe, visitorDevice, () => undefined)
  const release = useCodeRelease()
  const sizes: Record<CodePlatform, string | null> = {
    windows: formatReleaseSize(release?.windows?.size),
    linux: formatReleaseSize(release?.linux?.size),
  }
  const version = release?.version
  const published = formatReleaseDate(release?.publishedAt)
  const notes = release?.releaseNotes?.trim()
  const pick = pickFor(device, version, sizes)
  const linux: CodeBuild = CODE_BUILDS.find((entry) => entry.id === "linux")!
  const rise = (ms: number) =>
    ({ "--rise-delay": `${ms}ms` }) as React.CSSProperties

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-[#09090b] font-sans text-[#ededed] antialiased [color-scheme:dark]">
      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#orlon-chat", label: "Orlon Chat" },
          { href: "#orlon-code", label: "Orlon Code" },
          { href: "#install", label: "Installation" },
        ]}
      />

      <main id="main-content">
        {/* Hero: the horizon scene, text on its dark upper half. */}
        <section
          aria-labelledby="landing-heading"
          className="relative isolate flex min-h-[580px] flex-col overflow-clip sm:min-h-[660px] lg:min-h-[min(800px,calc(100svh-64px))]"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <Image
              src="/landing/hero-horizon.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-[center_72%] opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#09090b] via-[#09090b]/70 via-45% to-[#09090b]/10" />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#09090b] to-transparent" />
          </div>

          <div className={cn(PAGE, "pt-14 pb-32 sm:pt-24 lg:pt-28")}>
            {version ? (
              <div
                style={rise(0)}
                className="orlon-rise mb-5 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 font-mono text-[11.5px] text-white/70 tabular-nums backdrop-blur-sm"
              >
                <span className="size-1.5 rounded-full bg-emerald-400/90" aria-hidden />
                <span>Orlon Code v{version}{published ? ` · ${published}` : ""}</span>
              </div>
            ) : null}
            <h1
              id="landing-heading"
              style={rise(20)}
              className="orlon-rise max-w-[14ch] text-[40px] leading-[1.06] font-medium tracking-[-0.03em] text-balance sm:text-[56px] lg:text-[68px]"
            >
              Download Orlon
            </h1>
            <p
              style={rise(60)}
              className={cn("orlon-rise mt-6 max-w-[34rem] text-lg leading-8", TEXT_SECONDARY)}
            >
              Native desktop builds for Orlon Code on Windows and Linux, plus
              Orlon Chat for Android and the web.
            </p>

            <div
              style={rise(100)}
              className="orlon-rise mt-9"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <a href={pick.href} download={pick.download} className={cn(PRIMARY, "max-sm:w-full")}>
                  {pick.download ? <DownloadSimple aria-hidden className="size-[18px]" /> : null}
                  {pick.label}
                </a>
                <a href="#orlon-chat" className={QUIET_LINK}>
                  All downloads
                  <ArrowRight aria-hidden className="size-4" />
                </a>
              </div>
              <p className={cn(MANIFEST, "mt-4")}>{pick.manifest}</p>
            </div>
          </div>
        </section>

        {/* Orlon Chat */}
        <section
          id="orlon-chat"
          aria-labelledby="chat-heading"
          className="scroll-mt-16 py-24 sm:py-32"
        >
          <div className={cn(PAGE, "grid items-center gap-12 lg:grid-cols-12 lg:gap-16")}>
            <div className="min-w-0 lg:col-span-5">
              <ProductLabel product="chat" name="Orlon Chat" />
              <h2 id="chat-heading" className={cn(SECTION_HEADING, "mt-6")}>
                Web and mobile
              </h2>
              <p className={SECTION_LEAD}>
                Web research with citations, document analysis, image
                generation, and 3D creation across browser and Android.
              </p>
              <ul className={cn("mt-10 border-b", HAIRLINE)}>
                <PlatformRow icon={Globe} name="Web" manifest="Modern browsers · No installation required">
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
                  <a href="/" className={cn(SECONDARY, "max-sm:h-11 max-sm:w-11 max-sm:px-0")}>
                    <span className="max-sm:sr-only">Open</span>
                    <ArrowRight aria-hidden className="size-3.5" />
                  </a>
                </PlatformRow>
                <PlatformRow
                  icon={AndroidLogo}
                  name="Android"
                  recommended={device === "android"}
                  manifest={`${ANDROID_APP.filename} · ${formatSmallSize(ANDROID_APP.sizeBytes)} · v${ANDROID_APP.version}`}
                >
                  <RowDownload href={ANDROID_APP.href} filename={ANDROID_APP.filename} />
                </PlatformRow>
                <PlatformRow
                  icon={AppleLogo}
                  name="iOS and iPadOS"
                  recommended={device === "ios"}
                  manifest="Safari · Share · Add to Home Screen"
                />
              </ul>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <ChatPreview />
            </div>
          </div>
        </section>

        {/* Orlon Code */}
        <section
          id="orlon-code"
          aria-labelledby="code-heading"
          className={cn("scroll-mt-16 border-t bg-[#0f0f12] py-24 sm:py-32", HAIRLINE)}
        >
          <div className={cn(PAGE, "grid items-center gap-12 lg:grid-cols-12 lg:gap-16")}>
            <div className="min-w-0 lg:order-2 lg:col-span-5">
              <ProductLabel
                product="code"
                name="Orlon Code"
                manifest={
                  version
                    ? `v${version}${published ? ` · ${published}` : ""}`
                    : undefined
                }
              />
              <h2 id="code-heading" className={cn(SECTION_HEADING, "mt-6")}>
                Local coding desktop app
              </h2>
              <p className={SECTION_LEAD}>
                Repository-aware AI coding client with inline diff review,
                terminal execution, and multi-model routing on Windows and Linux.
              </p>
              <ul className={cn("mt-10 border-b", HAIRLINE)}>
                {CODE_BUILDS.map((build) => (
                  <PlatformRow
                    key={build.id}
                    icon={PLATFORM_ICON[build.id]}
                    name={build.label}
                    recommended={device === build.id}
                    manifest={[build.filename, sizes[build.id]].filter(Boolean).join(" · ")}
                  >
                    <RowDownload href={build.href} filename={build.filename} />
                  </PlatformRow>
                ))}
                <PlatformRow
                  icon={AppleLogo}
                  name="macOS"
                  manifest="Coming soon"
                  muted
                />
              </ul>
              {notes ? (
                <details className="group mt-4">
                  <summary
                    className={cn(
                      "ease-standard flex cursor-pointer list-none items-center gap-2 py-2 text-sm transition-colors duration-150 outline-none hover:text-white focus-visible:text-white [&::-webkit-details-marker]:hidden",
                      TEXT_SECONDARY
                    )}
                  >
                    Release notes (v{version})
                    <CaretDown aria-hidden className="size-3.5 transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className={cn("mt-2 text-sm leading-6 whitespace-pre-line", TEXT_SECONDARY)}>
                    {notes}
                  </p>
                </details>
              ) : null}
            </div>

            <figure className="min-w-0 lg:order-1 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111114] shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] ring-1 ring-inset ring-white/[0.04]">
                <div className="flex h-9 items-center justify-between border-b border-white/[0.06] bg-white/[0.025] px-4">
                  <div className="flex items-center gap-2">
                    <Image
                      src="/orlon-code-icon.png?v=mark-2"
                      alt=""
                      aria-hidden
                      width={16}
                      height={16}
                      className="size-4 rounded-[4px]"
                    />
                    <span className="text-xs font-medium text-white/70">Orlon Code</span>
                  </div>
                  {version ? (
                    <span className="font-mono text-[11px] text-white/45 tabular-nums">
                      v{version}
                    </span>
                  ) : null}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                <img
                  src="/landing/real-orlon-code.png"
                  alt="Orlon Code with a project selected and a new session ready"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[1418/823] w-full bg-[#111114] object-cover object-top"
                />
              </div>
            </figure>
          </div>
        </section>

        {/* Installation */}
        <section
          id="install"
          aria-labelledby="install-heading"
          className={cn("scroll-mt-16 border-t py-24 sm:py-32", HAIRLINE)}
        >
          <div className={PAGE}>
            <h2 id="install-heading" className={SECTION_HEADING}>
              Installation
            </h2>
            <div className={cn("mt-12 grid border-t md:grid-cols-3", HAIRLINE)}>
              <div className={cn("border-b py-8 md:border-r md:border-b-0 md:pr-8", HAIRLINE)}>
                <p className="flex items-center gap-3 text-[15px] font-medium">
                  <span className="grid size-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                    <AndroidLogo aria-hidden className={cn(ICON, "text-white/75")} />
                  </span>
                  Android
                </p>
                <Steps
                  steps={[
                    "Download and open orlon.apk.",
                    "Allow app installations from your browser if prompted.",
                    "Confirm installation and launch Orlon.",
                  ]}
                />
              </div>
              <div className={cn("border-b py-8 md:border-r md:border-b-0 md:px-8", HAIRLINE)}>
                <p className="flex items-center gap-3 text-[15px] font-medium">
                  <span className="grid size-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                    <WindowsLogo aria-hidden className={cn(ICON, "text-white/75")} />
                  </span>
                  Windows
                </p>
                <Steps
                  steps={[
                    "Run the downloaded .exe installer.",
                    "If Windows SmartScreen appears, select More info, then Run anyway.",
                    "Launch Orlon Code from the Start menu.",
                  ]}
                />
              </div>
              <div className="py-8 md:pl-8">
                <p className="flex items-center gap-3 text-[15px] font-medium">
                  <span className="grid size-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                    <LinuxLogo aria-hidden className={cn(ICON, "text-white/75")} />
                  </span>
                  Linux
                </p>
                <p className={cn("mt-4 text-[14.5px] leading-6", TEXT_SECONDARY)}>
                  Mark the AppImage as executable and launch it from your
                  terminal or file manager.
                </p>
                <CopyCommand command={linux.installHint} />
              </div>
            </div>
          </div>
        </section>

        {/* Web access */}
        <section className={cn("border-t py-24 sm:py-32", HAIRLINE)}>
          <div className={cn(PAGE, "flex flex-col items-start gap-8 sm:flex-row sm:items-end sm:justify-between")}>
            <div>
              <h2 className={SECTION_HEADING}>Use Orlon in the browser</h2>
              <p className={cn("mt-4 text-base leading-7", TEXT_SECONDARY)}>
                Full access to Orlon Chat with no installation required.
              </p>
            </div>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
            <a href="/" className={PRIMARY}>
              Open Orlon Chat
              <ArrowRight aria-hidden className="size-4" />
            </a>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
