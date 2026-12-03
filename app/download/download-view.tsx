"use client"

import { ChatPreview } from "@/app/home/chat-preview"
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
import { EASE_STANDARD } from "@/lib/motion"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { AndroidLogo, AppleLogo } from "@phosphor-icons/react"
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  Globe,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Image from "next/image"
import { useState, useSyncExternalStore } from "react"

const noopSubscribe = () => () => {}

const PAGE_WIDTH = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const EYEBROW = "text-sm font-medium text-white/50"
const SECTION_HEADING =
  "text-[32px] leading-[1.1] font-semibold tracking-[-0.025em] text-balance sm:text-[44px]"
const SECTION_LEAD =
  "mt-4 max-w-md text-base leading-7 text-pretty text-white/62 sm:text-[17px] sm:leading-8"
const PRIMARY_BUTTON =
  "ease-standard inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-[background-color,transform,box-shadow] duration-(--duration-hover) outline-none hover:bg-white/92 hover:shadow-[0_6px_24px_-8px_rgba(255,255,255,0.35)] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.98]"
const QUIET_BUTTON =
  "ease-standard inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-medium text-white transition-[background-color,border-color,transform] duration-(--duration-hover) outline-none hover:border-white/[0.16] hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.98]"
/** Row actions shrink to a round icon button on phones, so the text beside them has room. */
const ROW_BUTTON = "max-sm:w-11 max-sm:px-0"
const FRAME =
  "overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02] p-1.5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]"
const ICON = "size-5"

/* Motion: one easing, short distances, everything plays once. The hero
   uses the CSS .orlon-rise entrance, so it is visible without JavaScript. */
const rise = (ms: number) =>
  ({ "--rise-delay": `${ms}ms` }) as React.CSSProperties

/** Fades content up the first time it scrolls into view. */
function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, ease: EASE_STANDARD, delay }}
    >
      {children}
    </motion.div>
  )
}

type Recommendation = {
  title: string
  detail: string
  href: string
  download?: string
  action: string
  product: "chat" | "code"
}

function recommendationFor(
  device: VisitorDevice | undefined,
  sizes: Partial<Record<CodeBuild["id"], string | null>>
): Recommendation {
  if (device === "android") {
    return {
      title: "Orlon for Android",
      detail: `Version ${ANDROID_APP.version} · ${formatSmallSize(ANDROID_APP.sizeBytes)}`,
      href: ANDROID_APP.href,
      download: ANDROID_APP.filename,
      action: "Download for Android",
      product: "chat",
    }
  }
  if (device === "windows" || device === "linux") {
    const build = CODE_BUILDS.find((entry) => entry.id === device)!
    const size = sizes[device]
    return {
      title: `Orlon Code for ${build.label}`,
      detail: `${build.format}${size ? ` · ${size}` : ""}`,
      href: build.href,
      download: build.filename,
      action: `Download for ${build.label}`,
      product: "code",
    }
  }
  return {
    title: "Orlon Chat",
    detail:
      device === "ios"
        ? "Runs in Safari. Add it to your Home Screen."
        : "Runs in your browser. Nothing to install.",
    href: "/",
    action: "Open Orlon Chat",
    product: "chat",
  }
}

function ProductMark({
  product,
  className,
}: {
  product: "chat" | "code"
  className?: string
}) {
  return (
    <Image
      src={product === "chat" ? "/icon-192.png" : "/orlon-code-icon.png"}
      alt=""
      aria-hidden
      width={56}
      height={56}
      className={cn("rounded-[14px]", className)}
    />
  )
}

/** The app icon with its name (and version), above a product section's heading. */
function ProductLabel({
  product,
  name,
  detail,
}: {
  product: "chat" | "code"
  name: string
  detail?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <ProductMark product={product} className="size-10 rounded-[11px]" />
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-white">{name}</p>
        {detail ? (
          <p className="truncate text-[13px] text-white/45">{detail}</p>
        ) : null}
      </div>
    </div>
  )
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
    <li className="group/row ease-standard flex min-h-[76px] items-center gap-4 rounded-2xl px-3 py-3 transition-colors duration-(--duration-hover) hover:bg-white/[0.035] sm:px-4">
      <span
        aria-hidden
        className="ease-standard grid size-11 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.04] text-white/85 transition-[transform,background-color] duration-300 group-hover/row:scale-[1.06] group-hover/row:bg-white/[0.07]"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium text-white">{name}</p>
        <p className="mt-0.5 text-sm leading-5 text-white/52">{detail}</p>
      </div>
      {children}
    </li>
  )
}

function DownloadLink({ href, filename }: { href: string; filename: string }) {
  return (
    <a href={href} download={filename} className={cn(PRIMARY_BUTTON, ROW_BUTTON)}>
      <Download aria-hidden className="size-4" strokeWidth={2} />
      <span className="max-sm:sr-only">Download</span>
    </a>
  )
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/50 py-1.5 pr-1.5 pl-4">
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-white/80">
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
        className="ease-standard grid size-9 shrink-0 place-items-center rounded-lg text-white/60 transition-colors duration-(--duration-hover) outline-none hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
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

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-[15px] leading-7 text-white/62">
      <span
        aria-hidden
        className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[11px] font-medium text-white/75 tabular-nums"
      >
        {n}
      </span>
      <span>{children}</span>
    </li>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-2.5">
      {steps.map((step, index) => (
        <Step key={step} n={index + 1}>
          {step}
        </Step>
      ))}
    </ol>
  )
}

export function DownloadView() {
  const reduce = useReducedMotion()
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

  const platforms = [
    { href: "#orlon-chat", label: "Web", icon: <Globe className="size-4" strokeWidth={1.7} /> },
    { href: "#orlon-chat", label: "Android", icon: <AndroidLogo className="size-4" /> },
    { href: "#orlon-chat", label: "iPhone", icon: <AppleLogo className="size-4" /> },
    { href: "#orlon-code", label: "Windows", icon: <PlatformIcon platform="windows" className="size-4" /> },
    { href: "#orlon-code", label: "Linux", icon: <PlatformIcon platform="linux" className="size-4" /> },
  ]

  const installCards = [
    {
      key: "android",
      icon: <AndroidLogo className={ICON} />,
      title: "Android",
      body: (
        <Steps
          steps={[
            "Open the downloaded orlon.apk.",
            "If Android asks, allow your browser to install apps.",
            "Tap Install, then open Orlon.",
          ]}
        />
      ),
    },
    {
      key: "windows",
      icon: <PlatformIcon platform="windows" className={ICON} />,
      title: "Windows",
      body: (
        <Steps
          steps={[
            "Run the downloaded .exe installer.",
            "If SmartScreen appears, choose More info, then Run anyway.",
            "Open Orlon Code from the Start menu.",
          ]}
        />
      ),
    },
    {
      key: "linux",
      icon: <PlatformIcon platform="linux" className={ICON} />,
      title: "Linux",
      body: (
        <>
          <p className="text-[15px] leading-7 text-white/62">
            Make the AppImage executable, then run it from the folder you
            saved it to.
          </p>
          <CopyCommand command={linux.installHint} />
        </>
      ),
    },
  ]

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-black font-sans text-white antialiased [color-scheme:dark]">
      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#orlon-chat", label: "Orlon Chat" },
          { href: "#orlon-code", label: "Orlon Code" },
          { href: "#install", label: "Install help" },
        ]}
      />

      <main id="main-content">
        {/* Hero */}
        <section aria-labelledby="download-heading" className="relative isolate overflow-clip">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-x-0 bottom-0 h-[62%]">
              <Image
                src="/landing/hero-horizon.jpg"
                alt=""
                fill
                priority
                sizes="100vw"
                className="object-cover object-[center_40%] opacity-70"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black via-black/40 via-45% to-black" />
            </div>
            <div className="absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(55%_60%_at_50%_0%,rgba(255,255,255,0.08),transparent_70%)]" />
          </div>

          <div
            className={cn(
              PAGE_WIDTH,
              "flex flex-col items-center pt-14 pb-16 text-center sm:pt-28 sm:pb-32 lg:pt-32"
            )}
          >
            <p
              style={rise(0)}
              className="orlon-rise inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-white/70 backdrop-blur-sm"
            >
              <Download aria-hidden className="size-3.5" strokeWidth={2} />
              Downloads
            </p>
            <h1
              id="download-heading"
              style={rise(80)}
              className="orlon-rise mt-6 max-w-3xl text-[clamp(40px,6.4vw,76px)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance"
            >
              Orlon, on every device
            </h1>
            <p
              style={rise(160)}
              className="orlon-rise mt-6 max-w-xl text-[17px] leading-8 text-pretty text-white/64 sm:text-lg"
            >
              Orlon Chat on the web and Android. Orlon Code on Windows and
              Linux. Pick the one that fits how you work.
            </p>

            <div
              style={rise(240)}
              className={cn(
                "orlon-rise mt-11 w-full max-w-[560px] rounded-[22px] border border-white/[0.1] bg-white/[0.04] p-2 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl",
                device === undefined && "invisible"
              )}
            >
              <div className="flex flex-col items-center gap-4 rounded-2xl bg-black/40 p-4 text-left sm:flex-row sm:p-3 sm:pl-4">
                <div className="flex min-w-0 flex-1 items-center gap-4 self-stretch sm:self-auto">
                  <ProductMark product={pick.product} className="size-12" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white/50">
                      Recommended for this device
                    </p>
                    <p className="mt-0.5 truncate text-base font-medium">
                      {pick.title}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-white/52">
                      {pick.detail}
                    </p>
                  </div>
                </div>
                <a
                  href={pick.href}
                  download={pick.download}
                  className={cn(PRIMARY_BUTTON, "h-12 w-full px-6 sm:w-auto")}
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

            <nav
              style={rise(320)}
              aria-label="Platforms"
              className="orlon-rise mt-8 hidden flex-wrap items-center justify-center gap-1.5 sm:flex"
            >
              {platforms.map((platform) => (
                <a
                  key={platform.label}
                  href={platform.href}
                  className="ease-standard inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] text-white/55 transition-colors duration-(--duration-hover) outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span aria-hidden className="text-white/70">
                    {platform.icon}
                  </span>
                  {platform.label}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* Orlon Chat */}
        <section
          id="orlon-chat"
          aria-labelledby="chat-heading"
          className="scroll-mt-16 border-t border-white/[0.07] py-16 sm:py-28 lg:py-32"
        >
          <div className={cn(PAGE_WIDTH, "grid items-center gap-10 lg:grid-cols-12 lg:gap-16")}>
            <Reveal className="min-w-0 lg:col-span-5">
              <ProductLabel product="chat" name="Orlon Chat" />
              <h2 id="chat-heading" className={cn(SECTION_HEADING, "mt-5")}>
                Ask, research and create
              </h2>
              <p className={SECTION_LEAD}>
                Answers with sources you can open, documents you can ask
                about, and every chat where you left it.
              </p>
              <ul className="-mx-3 mt-8 sm:-mx-4">
                <PlatformRow
                  icon={<Globe className={ICON} strokeWidth={1.6} />}
                  name="Web"
                  detail="Any modern browser. Nothing to install."
                >
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
                  <a href="/" className={cn(QUIET_BUTTON, ROW_BUTTON)}>
                    <span className="max-sm:sr-only">Open</span>
                    <ArrowRight aria-hidden className="size-4 sm:hidden" strokeWidth={2} />
                  </a>
                </PlatformRow>
                <PlatformRow
                  icon={<AndroidLogo className={ICON} />}
                  name="Android"
                  detail={`Version ${ANDROID_APP.version} · ${formatSmallSize(ANDROID_APP.sizeBytes)} APK`}
                >
                  <DownloadLink href={ANDROID_APP.href} filename={ANDROID_APP.filename} />
                </PlatformRow>
                <PlatformRow
                  icon={<AppleLogo className={ICON} />}
                  name="iPhone and iPad"
                  detail="In Safari, tap Share, then Add to Home Screen."
                />
              </ul>
            </Reveal>

            <Reveal className="min-w-0 lg:col-span-7" delay={0.1}>
              <motion.div
                whileHover={reduce ? undefined : { y: -4 }}
                transition={{ duration: 0.5, ease: EASE_STANDARD }}
                className={FRAME}
              >
                <ChatPreview />
              </motion.div>
            </Reveal>
          </div>
        </section>

        {/* Orlon Code */}
        <section
          id="orlon-code"
          aria-labelledby="code-heading"
          className="scroll-mt-16 border-t border-white/[0.07] bg-[#060606] py-16 sm:py-28 lg:py-32"
        >
          <div className={cn(PAGE_WIDTH, "grid items-center gap-10 lg:grid-cols-12 lg:gap-16")}>
            <Reveal className="min-w-0 lg:order-2 lg:col-span-5">
              <ProductLabel
                product="code"
                name="Orlon Code"
                detail={
                  release?.version
                    ? `Version ${release.version}${published ? ` · ${published}` : ""}`
                    : undefined
                }
              />
              <h2 id="code-heading" className={cn(SECTION_HEADING, "mt-5")}>
                Build with Orlon on your desktop
              </h2>
              <p className={SECTION_LEAD}>
                Open a project, ask for a change, and review every edit in your
                own files before you keep it.
              </p>
              <ul className="-mx-3 mt-8 sm:-mx-4">
                {CODE_BUILDS.map((build) => (
                  <PlatformRow
                    key={build.id}
                    icon={<PlatformIcon platform={build.id} className={ICON} />}
                    name={build.label}
                    detail={`${build.format}${sizes[build.id] ? ` · ${sizes[build.id]}` : ""}`}
                  >
                    <DownloadLink href={build.href} filename={build.filename} />
                  </PlatformRow>
                ))}
                <PlatformRow
                  icon={<AppleLogo className={ICON} />}
                  name="macOS"
                  detail="Not available yet. Orlon Chat works in Safari."
                />
              </ul>
              {notes ? (
                <details className="group mt-5 rounded-2xl border border-white/[0.07] px-4 py-3">
                  <summary className="ease-standard flex cursor-pointer list-none items-center justify-between text-sm font-medium text-white/70 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:text-white [&::-webkit-details-marker]:hidden">
                    What&apos;s new in {release?.version}
                    <ChevronDown
                      aria-hidden
                      className="size-4 transition-transform duration-300 group-open:rotate-180"
                      strokeWidth={1.8}
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-6 whitespace-pre-line text-white/60">
                    {notes}
                  </p>
                </details>
              ) : null}
            </Reveal>

            <Reveal className="min-w-0 lg:order-1 lg:col-span-7" delay={0.1}>
              <motion.figure
                whileHover={reduce ? undefined : { y: -4 }}
                transition={{ duration: 0.5, ease: EASE_STANDARD }}
                className={FRAME}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                <img
                  src="/landing/real-orlon-code-auto.jpg"
                  alt="Orlon Code starting a new session in a project"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/10] w-full rounded-xl bg-[#0d0d0d] object-cover object-top"
                />
              </motion.figure>
            </Reveal>
          </div>
        </section>

        {/* Install help */}
        <section
          id="install"
          aria-labelledby="install-heading"
          className="scroll-mt-16 border-t border-white/[0.07] py-16 sm:py-28"
        >
          <div className={PAGE_WIDTH}>
            <Reveal>
              <p className={EYEBROW}>Install help</p>
              <h2 id="install-heading" className={cn(SECTION_HEADING, "mt-2")}>
                Up and running in a minute
              </h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-3 md:gap-5">
              {installCards.map((card, index) => (
                <Reveal key={card.key} delay={index * 0.08}>
                  <div className="ease-standard h-full rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6 transition-[border-color,background-color] duration-300 hover:border-white/[0.13] hover:bg-white/[0.04] sm:p-7">
                    <p className="flex items-center gap-3 text-base font-medium">
                      <span
                        aria-hidden
                        className="grid size-10 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.04] text-white/85"
                      >
                        {card.icon}
                      </span>
                      {card.title}
                    </p>
                    <div className="mt-5">{card.body}</div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Closing call to action */}
        <section className="border-t border-white/[0.07] py-16 sm:py-24">
          <Reveal className={cn(PAGE_WIDTH, "flex flex-col items-center text-center")}>
            <h2 className="max-w-2xl text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[36px]">
              Nothing to install? Start in your browser.
            </h2>
            <p className="mt-4 max-w-md text-base leading-7 text-white/60">
              Orlon Chat runs on any device with a modern browser.
            </p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
            <a href="/" className={cn(PRIMARY_BUTTON, "mt-8 h-12 px-6")}>
              Open Orlon Chat
              <ArrowRight aria-hidden className="size-4" strokeWidth={2} />
            </a>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
