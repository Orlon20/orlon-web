"use client"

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
  Desktop,
  DownloadSimple,
  Globe,
  LinuxLogo,
  Sparkle,
  PlugsConnected,
  WindowsLogo,
  type Icon,
} from "@phosphor-icons/react"
import Image from "next/image"
import {
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react"

const noopSubscribe = () => () => {}

const PAGE = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const HAIRLINE = "border-white/[0.08]"
const TEXT_SECONDARY = "text-white/65"
const MANIFEST = "font-mono text-xs text-white/50 tabular-nums"
const ICON = "size-[18px] shrink-0"

const PRIMARY =
  "ease-standard inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-6 text-[14.5px] font-medium text-[#09090b] shadow-[0_1px_2px_rgba(0,0,0,0.45),0_0_28px_-6px_rgba(255,255,255,0.35)] transition-[background-color,transform,box-shadow] duration-150 outline-none hover:bg-white hover:shadow-[0_4px_16px_-2px_rgba(255,255,255,0.28)] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] active:scale-[0.975]"
const SECONDARY =
  "ease-standard inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-white/[0.11] bg-[#16161a] px-4 text-sm font-medium text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[background-color,border-color,transform] duration-150 outline-none hover:border-white/[0.2] hover:bg-[#222228] focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.97] pointer-coarse:h-11"
const QUIET_LINK =
  "ease-standard inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-5 text-[14px] font-medium text-white/80 backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-150 outline-none hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.98]"

const SECTION_HEADING =
  "text-[30px] leading-[1.12] font-medium tracking-[-0.025em] text-balance text-[#f4f4f5] sm:text-[40px]"
const SECTION_LEAD = cn("mt-4 max-w-[32rem] text-[15.5px] leading-7", TEXT_SECONDARY)

const PLATFORM_ICON: Record<CodePlatform, Icon> = {
  windows: WindowsLogo,
  linux: LinuxLogo,
}

type HeroPlatform = "web" | "android" | "windows" | "linux"

type Pick = {
  platform: HeroPlatform
  label: string
  href: string
  download?: string
  manifest: string
  subtitle: string
}

const PLATFORM_TABS: readonly { id: HeroPlatform; label: string; icon: Icon }[] = [
  { id: "windows", label: "Windows", icon: WindowsLogo },
  { id: "linux", label: "Linux", icon: LinuxLogo },
  { id: "android", label: "Android", icon: AndroidLogo },
  { id: "web", label: "Web", icon: Globe },
]

function defaultHeroPlatform(device: VisitorDevice | undefined): HeroPlatform {
  if (device === "android") return "android"
  if (device === "windows") return "windows"
  if (device === "linux") return "linux"
  if (device === "ios") return "web"
  return "windows"
}

function pickForPlatform(
  platform: HeroPlatform,
  device: VisitorDevice | undefined,
  version: string | null | undefined,
  sizes: Record<CodePlatform, string | null>
): Pick {
  if (platform === "android") {
    return {
      platform,
      label: "Download for Android",
      href: ANDROID_APP.href,
      download: ANDROID_APP.filename,
      manifest: `${ANDROID_APP.filename} · ${formatSmallSize(ANDROID_APP.sizeBytes)} · v${ANDROID_APP.version}`,
      subtitle: "Orlon Chat packaged for Android with native navigation and gestures.",
    }
  }
  if (platform === "windows" || platform === "linux") {
    const build = CODE_BUILDS.find((entry) => entry.id === platform)!
    return {
      platform,
      label: `Download for ${build.label}`,
      href: build.href,
      download: build.filename,
      manifest: [build.filename, sizes[platform], version ? `v${version}` : null]
        .filter(Boolean)
        .join(" · "),
      subtitle:
        platform === "windows"
          ? "Orlon Code desktop installer (.exe) with local repos, terminal, and app tools."
          : "Orlon Code AppImage with local repos, terminal, and app tools.",
    }
  }
  return {
    platform: "web",
    label: "Open Orlon Chat",
    href: "/",
    manifest:
      device === "ios"
        ? "Web app · Add to Home Screen in Safari"
        : "Runs in any modern browser · No install",
    subtitle: "Launch straight in your browser—nothing to download.",
  }
}

function ProductLabel({
  product,
  name,
  manifest,
}: {
  product: "chat" | "code"
  name: string
  manifest?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src={product === "chat" ? "/icon-192.png?v=mark-3" : "/orlon-code-icon.png?v=mark-2"}
        alt=""
        aria-hidden
        width={34}
        height={34}
        className="size-[34px] rounded-xl ring-1 ring-white/[0.12] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.8)]"
      />
      <p className="text-[15px] font-medium tracking-[-0.01em] text-[#f4f4f5]">{name}</p>
      {manifest ? (
        <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-white/65 tabular-nums">
          {manifest}
        </span>
      ) : null}
    </div>
  )
}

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
        "flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-[background-color,border-color,transform] duration-150",
        !muted && "hover:-translate-y-0.5 hover:border-white/[0.16] hover:bg-white/[0.045]",
        muted && "opacity-55"
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-[#16161b] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <IconComponent aria-hidden className={cn(ICON, "text-white/85")} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[14.5px] font-medium text-[#f4f4f5]">{name}</p>
          {recommended ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
              Recommended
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
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0b0b0e] py-1.5 pr-1.5 pl-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <code className="min-w-0 flex-1 truncate font-mono text-xs text-white/85">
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
        className="ease-standard inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white/60 transition-colors duration-150 outline-none hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 pointer-coarse:min-h-11"
      >
        {copied ? (
          <>
            <Check className="size-3.5 text-emerald-400" />
            <span className="text-emerald-400">Copied</span>
          </>
        ) : (
          <>
            <Copy className="size-3.5" />
            <span>Copy</span>
          </>
        )}
      </button>
    </div>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {steps.map((step, index) => (
        <li key={step} className={cn("flex items-start gap-3 text-[14px] leading-6", TEXT_SECONDARY)}>
          <span
            aria-hidden
            className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.05] font-mono text-[11px] text-white/75 tabular-nums"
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
  const [pickedPlatform, setPickedPlatform] = useState<HeroPlatform | null>(null)
  const selectedPlatform = pickedPlatform ?? defaultHeroPlatform(device)

  const sizes: Record<CodePlatform, string | null> = {
    windows: formatReleaseSize(release?.windows?.size),
    linux: formatReleaseSize(release?.linux?.size),
  }
  const version = release?.version
  const published = formatReleaseDate(release?.publishedAt)
  const notes = release?.releaseNotes?.trim()
  const pick = pickForPlatform(selectedPlatform, device, version, sizes)
  const linux: CodeBuild = CODE_BUILDS.find((entry) => entry.id === "linux")!
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  // Platform choice follows the radios pattern: one tabbable stop (the
  // selected platform), ArrowLeft/Right moves and selects, Home/End jump to
  // the ends, so the download below always matches the focused option. This
  // is a radiogroup, not a tablist — there is no tabpanel to show.
  const onPlatformKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = PLATFORM_TABS.findIndex((tab) => tab.id === selectedPlatform)
    let next = current
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (current + 1) % PLATFORM_TABS.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (current - 1 + PLATFORM_TABS.length) % PLATFORM_TABS.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = PLATFORM_TABS.length - 1
    else return
    event.preventDefault()
    setPickedPlatform(PLATFORM_TABS[next].id)
    tabRefs.current[next]?.focus()
  }
  const rise = (ms: number) => ({ "--rise-delay": `${ms}ms` }) as React.CSSProperties

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-[#08080a] font-sans text-[#f4f4f5] antialiased [color-scheme:dark]">
      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#orlon-chat", label: "Orlon Chat" },
          { href: "#orlon-code", label: "Orlon Code" },
          { href: "#install", label: "Installation" },
        ]}
      />

      <main id="main-content">
        {/* Hero */}
        <section
          aria-labelledby="landing-heading"
          className="relative isolate flex flex-col overflow-clip border-b border-white/[0.06]"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <Image
              src="/landing/hero-horizon.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-[center_74%] opacity-60"
            />
            <div className="absolute inset-0 bg-[radial-gradient(64%_54%_at_50%_18%,rgba(56,189,140,0.13),transparent_72%)]" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#08080a]/90 via-[#08080a]/65 to-[#08080a]" />
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
                backgroundSize: "56px 56px",
                maskImage: "radial-gradient(65% 60% at 50% 25%, black, transparent)",
              }}
            />
          </div>

          <div className={cn(PAGE, "flex flex-col items-center pt-16 pb-20 text-center sm:pt-24 sm:pb-24 lg:pt-28")}>
            <h1
              id="landing-heading"
              style={rise(20)}
              className="orlon-rise max-w-[16ch] text-[42px] leading-[1.04] font-semibold tracking-[-0.035em] text-white sm:text-[60px] lg:text-[72px]"
            >
              Download Orlon
            </h1>
            <p
              style={rise(60)}
              className="orlon-rise mt-5 max-w-[36rem] text-[16.5px] leading-7 text-white/68 sm:text-[18px]"
            >
              Research, write, code, and connect your tools from desktop, Android, or the browser.
            </p>

            {/* Interactive Platform Selector Dock */}
            <div
              style={rise(90)}
              className="orlon-rise mt-9 w-full max-w-[660px] rounded-3xl border border-white/[0.11] bg-[#101014]/85 p-3 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:p-4"
            >
              <div
                role="radiogroup"
                aria-label="Choose your platform"
                className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.06] bg-black/45 p-1 sm:grid-cols-4"
              >
                {PLATFORM_TABS.map((tab, index) => {
                  const IconComp = tab.icon
                  const active = selectedPlatform === tab.id
                  const isVisitor =
                    (device === "android" && tab.id === "android") ||
                    (device === "windows" && tab.id === "windows") ||
                    (device === "linux" && tab.id === "linux")
                  return (
                    <button
                      key={tab.id}
                      ref={(node) => {
                        tabRefs.current[index] = node
                      }}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      tabIndex={active ? 0 : -1}
                      onKeyDown={onPlatformKeyDown}
                      onClick={() => setPickedPlatform(tab.id)}
                      className={cn(
                        "ease-standard flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset pointer-coarse:h-11",
                        active
                          ? "bg-[#f4f4f5] text-[#09090b] shadow-sm"
                          : "text-white/65 hover:bg-white/[0.06] hover:text-white"
                      )}
                    >
                      <IconComp aria-hidden className="size-4 shrink-0" />
                      <span>{tab.label}</span>
                      {isVisitor && !active ? (
                        <span className="flex items-center gap-1" title="Your device">
                          <span aria-hidden className="size-1.5 rounded-full bg-emerald-400" />
                          <span className="sr-only">(your device)</span>
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 flex flex-col items-center justify-between gap-4 px-2 pb-1 text-left sm:flex-row">
                <div className="min-w-0 flex-1 max-sm:text-center">
                  <p className="text-[13.5px] leading-5 text-white/75">{pick.subtitle}</p>
                  <p className={cn(MANIFEST, "mt-1.5 text-white/50")}>{pick.manifest}</p>
                </div>
                <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2.5 sm:w-auto">
                  <a href={pick.href} download={pick.download} className={cn(PRIMARY, "max-sm:w-full")}>
                    {pick.download ? <DownloadSimple aria-hidden className="size-[18px]" /> : null}
                    {pick.label}
                  </a>
                </div>
              </div>
            </div>

            <div style={rise(120)} className="orlon-rise mt-6 flex flex-wrap items-center justify-center gap-3">
              <a href="#orlon-code" className={QUIET_LINK}>
                All desktop builds
                <ArrowRight aria-hidden className="size-3.5" />
              </a>
              <a href="#orlon-chat" className={QUIET_LINK}>
                Web & Android
                <ArrowRight aria-hidden className="size-3.5" />
              </a>
            </div>

            {/* Bento Highlights */}
            <div style={rise(150)} className="orlon-rise mt-14 grid w-full gap-3.5 text-left sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm transition-[border-color,background-color] duration-150 hover:border-white/[0.15] hover:bg-white/[0.04]">
                <div className="mb-3 inline-flex size-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-emerald-300">
                  <PlugsConnected className="size-[18px]" />
                </div>
                <h2 className="text-[14.5px] font-medium text-[#f4f4f5]">Works with your apps</h2>
                <p className="mt-1.5 text-[13px] leading-5 text-white/60">
                  Connect Gmail, Calendar, GitHub, Slack, and Drive so Orlon reads context and takes action directly.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm transition-[border-color,background-color] duration-150 hover:border-white/[0.15] hover:bg-white/[0.04]">
                <div className="mb-3 inline-flex size-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-amber-300">
                  <Sparkle className="size-[18px]" />
                </div>
                <h2 className="text-[14.5px] font-medium text-[#f4f4f5]">Crafted interface</h2>
                <p className="mt-1.5 text-[13px] leading-5 text-white/60">
                  Fluid gestures, curated dark and seasonal themes, and an Oru companion you can customize.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm transition-[border-color,background-color] duration-150 hover:border-white/[0.15] hover:bg-white/[0.04]">
                <div className="mb-3 inline-flex size-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-sky-300">
                  <Desktop className="size-[18px]" />
                </div>
                <h2 className="text-[14.5px] font-medium text-[#f4f4f5]">Shared across devices</h2>
                <p className="mt-1.5 text-[13px] leading-5 text-white/60">
                  Sign in once to share your allowance and app connections across Web, Android, and desktop.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Orlon Chat */}
        <section
          id="orlon-chat"
          aria-labelledby="chat-heading"
          className="scroll-mt-16 py-20 sm:py-28"
        >
          <div className={cn(PAGE, "grid items-center gap-12 lg:grid-cols-12 lg:gap-16")}>
            <div className="min-w-0 lg:col-span-5">
              <ProductLabel product="chat" name="Orlon Chat" />
              <h2 id="chat-heading" className={cn(SECTION_HEADING, "mt-5")}>
                Web and Android
              </h2>
              <p className={SECTION_LEAD}>
                Sourced web research, connected workspace apps, image generation, and 3D creation—from any browser or Android phone.
              </p>
              <ul className="mt-8 space-y-2.5">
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

            <figure className="min-w-0 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-white/[0.11] bg-[#111115] shadow-[0_40px_96px_-36px_rgba(0,0,0,0.95)] ring-1 ring-inset ring-white/[0.05]">
                <div className="flex h-10 items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-4">
                  <div className="flex items-center gap-2">
                    <Image
                      src="/icon-192.png?v=mark-3"
                      alt=""
                      aria-hidden
                      width={16}
                      height={16}
                      className="size-4 rounded-[4px]"
                    />
                    <span className="text-xs font-medium text-white/75">Orlon Chat</span>
                  </div>
                  <span className="font-mono text-[11px] text-white/50 tabular-nums">orlon.org</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Chat screenshot */}
                <img
                  src="/landing/real-orlon-chat.png"
                  alt="Orlon Chat on the web with the Oru companion, composer, and quick actions"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[1418/860] w-full bg-[#09090b] object-cover object-top"
                />
              </div>
            </figure>
          </div>
        </section>

        {/* Orlon Code */}
        <section
          id="orlon-code"
          aria-labelledby="code-heading"
          className={cn("scroll-mt-16 border-t bg-[#0c0c0f] py-20 sm:py-28", HAIRLINE)}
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
              <h2 id="code-heading" className={cn(SECTION_HEADING, "mt-5")}>
                Built for your codebase
              </h2>
              <p className={SECTION_LEAD}>
                Local desktop app with full repository context, inline diffs, integrated terminal, and app connectors on Windows and Linux.
              </p>
              <ul className="mt-8 space-y-2.5">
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
                  manifest="Universal build · Coming soon"
                  muted
                />
              </ul>
              {notes ? (
                <details className="group mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-2">
                  <summary
                    className={cn(
                      "ease-standard flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-1 text-sm font-medium transition-colors duration-150 outline-none hover:text-white focus-visible:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none [&::-webkit-details-marker]:hidden",
                      TEXT_SECONDARY
                    )}
                  >
                    <span>Release notes (v{version})</span>
                    <CaretDown aria-hidden className="size-3.5 transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className={cn("mt-2 border-t border-white/[0.06] pt-2.5 pb-1 text-sm leading-6 whitespace-pre-line", TEXT_SECONDARY)}>
                    {notes}
                  </p>
                </details>
              ) : null}
            </div>

            <figure className="min-w-0 lg:order-1 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-white/[0.11] bg-[#111115] shadow-[0_40px_96px_-36px_rgba(0,0,0,0.95)] ring-1 ring-inset ring-white/[0.05]">
                <div className="flex h-10 items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-4">
                  <div className="flex items-center gap-2">
                    <Image
                      src="/orlon-code-icon.png?v=mark-2"
                      alt=""
                      aria-hidden
                      width={16}
                      height={16}
                      className="size-4 rounded-[4px]"
                    />
                    <span className="text-xs font-medium text-white/75">Orlon Code</span>
                  </div>
                  {version ? (
                    <span className="font-mono text-[11px] text-white/50 tabular-nums">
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
          className={cn("scroll-mt-16 border-t py-20 sm:py-28", HAIRLINE)}
        >
          <div className={PAGE}>
            <div className="flex flex-col gap-2">
              <h2 id="install-heading" className={SECTION_HEADING}>
                Install guide
              </h2>
              <p className="text-[15px] text-white/60">
                Choose your operating system below to get set up.
              </p>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.09] bg-[#101014] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                <p className="flex items-center gap-3 text-[15px] font-medium text-[#f4f4f5]">
                  <span className="grid size-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                    <AndroidLogo aria-hidden className={cn(ICON, "text-emerald-300")} />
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
              <div className="rounded-2xl border border-white/[0.09] bg-[#101014] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                <p className="flex items-center gap-3 text-[15px] font-medium text-[#f4f4f5]">
                  <span className="grid size-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                    <WindowsLogo aria-hidden className={cn(ICON, "text-sky-300")} />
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
              <div className="rounded-2xl border border-white/[0.09] bg-[#101014] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                <p className="flex items-center gap-3 text-[15px] font-medium text-[#f4f4f5]">
                  <span className="grid size-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                    <LinuxLogo aria-hidden className={cn(ICON, "text-amber-300")} />
                  </span>
                  Linux
                </p>
                <p className={cn("mt-4 text-[14px] leading-6", TEXT_SECONDARY)}>
                  Mark the AppImage as executable and launch it directly from your terminal or launcher.
                </p>
                <CopyCommand command={linux.installHint} />
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className={cn("border-t py-16 sm:py-24", HAIRLINE)}>
          <div className={PAGE}>
            <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-transparent p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-12">
              <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[28px] leading-[1.15] font-medium tracking-[-0.025em] text-[#f4f4f5] sm:text-[34px]">
                    Try Orlon in your browser
                  </h2>
                  <p className={cn("mt-2.5 max-w-[32rem] text-[15.5px] leading-7", TEXT_SECONDARY)}>
                    Chat, research with citations, generate images and 3D, or connect your workspace apps right away.
                  </p>
                </div>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
                <a href="/" className={PRIMARY}>
                  Open Orlon Chat
                  <ArrowRight aria-hidden className="size-4" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
