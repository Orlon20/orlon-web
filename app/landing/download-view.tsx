"use client"

import { OruSprite } from "@/components/icons/oru-sprite"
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
import { SITE_URL } from "@/lib/seo"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import {
  AndroidLogo,
  AppleLogo,
  ArrowRight,
  CaretDown,
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Globe,
  LinuxLogo,
  WindowsLogo,
  type Icon,
} from "@phosphor-icons/react"
import { QRCodeSVG } from "qrcode.react"
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react"
import { HeroComposer } from "./hero-composer"
import { PixelField } from "./pixel-field"

const noopSubscribe = () => () => {}

const PAGE = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const MUTED = "text-muted-foreground"
const META = "text-[13px] text-(--text-subtle) tabular-nums"
const HEADING = "text-[28px] leading-[1.15] font-medium tracking-[-0.025em] sm:text-[36px]"

const CARD =
  "relative isolate flex flex-col overflow-hidden rounded-[20px] border border-white/[0.08] bg-card p-7 sm:p-9"
// Card captions are short lowercase lines in the code font, the way a terminal would say them.
const CAPTION = "font-mono text-[22px] leading-[1.25] tracking-[-0.01em] lowercase sm:text-[26px]"

const FAQ = [
  {
    question: "Which computers does Orlon Code run on?",
    answer: "Windows (64-bit installer) and Linux (x86-64 AppImage). A macOS build is coming.",
  },
  {
    question: "Do I need a separate account for Orlon Chat?",
    answer: "No. Sign in once and both apps use the same account and plan.",
  },
  {
    question: "Can I use Orlon on my phone?",
    answer: "Orlon Chat installs on Android. On iPhone and iPad, open it in Safari, tap Share, then Add to Home Screen.",
  },
  {
    question: "Where does Orlon Code do its work?",
    answer: "On your own computer, in the folder you open. It reads and edits the files there and runs commands, and asks first unless you turn on full access.",
  },
] as const

const PRIMARY =
  "ease-standard inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-[background-color,transform] duration-150 outline-none hover:bg-primary/90 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
const ROW_ACTION =
  "ease-standard inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
const TEXT_LINK =
  "ease-standard inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-foreground/85 transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"

function desktopFor(device: VisitorDevice | undefined): CodeBuild {
  const id: CodePlatform = device === "linux" ? "linux" : "windows"
  return CODE_BUILDS.find((entry) => entry.id === id) ?? CODE_BUILDS[0]
}

export function DownloadView() {
  const device = useSyncExternalStore(noopSubscribe, visitorDevice, () => undefined)
  const release = useCodeRelease()
  const [facing, setFacing] = useState<"left" | "right">("right")
  const followPointer = useCallback((x: number) => setFacing(x < 0.35 ? "left" : "right"), [])

  const sizes: Record<CodePlatform, string | null> = {
    windows: formatReleaseSize(release?.windows?.size),
    linux: formatReleaseSize(release?.linux?.size),
  }
  const version = release?.version
  const published = formatReleaseDate(release?.publishedAt)
  const notes = release?.releaseNotes?.trim()
  const primary = desktopFor(device)
  const windows = CODE_BUILDS.find((entry) => entry.id === "windows") ?? CODE_BUILDS[0]
  const linux = CODE_BUILDS.find((entry) => entry.id === "linux") ?? CODE_BUILDS[0]

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-background font-sans text-foreground antialiased [color-scheme:dark]">
      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#builds", label: "Downloads" },
          { href: "#chat", label: "Orlon Chat" },
          { href: "#install", label: "Install guide" },
          { href: "#faq", label: "FAQ" },
        ]}
      />

      <main id="main-content">
        <section aria-labelledby="landing-heading" className="relative isolate overflow-clip">
          <PixelField onPointer={followPointer} />
          <div className={cn(PAGE, "flex flex-col items-center pt-16 pb-14 text-center sm:pt-24 sm:pb-16 lg:pt-28")}>
            {/* Oru looks toward the pointer, so the page notices you before you click anything. */}
            <OruSprite pose="idle" facing={facing} className="size-12 [image-rendering:pixelated]" />
            <h1
              id="landing-heading"
              className="mt-6 max-w-[15ch] text-[44px] leading-[1.02] font-medium tracking-[-0.035em] text-balance sm:text-[64px]"
            >
              Code on your desktop. Chat everywhere else.
            </h1>
            <p className={cn("mt-5 max-w-[40rem] text-[17px] leading-7", MUTED)}>
              Orlon Code reads your project, edits the files and runs your tests on Windows and Linux. Orlon Chat is
              in your browser and on your phone. One account covers both.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
              <a href={primary.href} download={primary.filename} className={PRIMARY}>
                <DownloadSimple aria-hidden className="size-[18px]" />
                Download for {primary.label}
              </a>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
              <a href="/" className={TEXT_LINK}>
                Open Orlon Chat
                <ArrowRight aria-hidden className="size-3.5" />
              </a>
            </div>
            <p className={cn(META, "mt-4")}>
              {[version ? `Version ${version}` : null, sizes[primary.id], published].filter(Boolean).join(" · ") ||
                "Free to download"}
            </p>
          </div>
        </section>

        {/* Three cards, each with one thing worth looking at: the real app, the devices it reaches, what it costs. */}
        <section aria-label="What Orlon gives you" className="pb-20 sm:pb-28">
          <div className={cn(PAGE, "grid gap-4 lg:grid-cols-12")}>
            <article className={cn(CARD, "min-h-[460px] lg:col-span-7 lg:row-span-2 lg:min-h-[680px]")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- decorative scene behind the app */}
              <img
                src="/landing/hero-horizon.jpg"
                alt=""
                aria-hidden
                decoding="async"
                className="absolute inset-0 size-full object-cover object-[50%_80%] opacity-80"
              />
              <div className="relative">
                <p className={CAPTION}>works in your repo</p>
                <p className={cn("mt-2 max-w-[22rem] text-[14px]", MUTED)}>
                  Open a folder and it edits files and runs commands in your terminal. Windows and Linux now, macOS
                  later.
                </p>
              </div>
              {/* The app sits just under the horizon and runs off the card, like a window opened onto the view. */}
              <div className="absolute top-[52%] -right-[24%] left-7 overflow-hidden rounded-tl-[12px] border-t border-l border-white/[0.12] shadow-[0_40px_90px_-20px_rgb(0_0_0/0.9)] sm:left-10">
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                <img
                  src="/landing/real-orlon-code.png?v=2"
                  alt="Orlon Code with a project open and a new session ready"
                  decoding="async"
                  fetchPriority="high"
                  className="aspect-[1418/823] w-full object-cover object-left-top"
                />
              </div>
            </article>

            <article className={cn(CARD, "min-h-[300px] lg:col-span-5")}>
              <p className={CAPTION}>one account everywhere</p>
              <p className={cn("mt-2 max-w-[17rem] text-[14px]", MUTED)}>
                Desktop, browser and Android share your plan, and your chats come with you.
              </p>
              <DeviceTickets />
            </article>

            <article className={cn(CARD, "min-h-[300px] lg:col-span-5")}>
              <p className={CAPTION}>$0 to get going</p>
              <p className={cn("mt-2 max-w-[15rem] text-[14px]", MUTED)}>
                Both apps are free, and the free plan comes with models you can use every day.
              </p>
              <TokenReceipt />
            </article>
          </div>
        </section>

        <section id="builds" aria-labelledby="builds-heading" className="scroll-mt-20 py-20 sm:py-24">
          <div className={PAGE}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="builds-heading" className={HEADING}>
                Downloads
              </h2>
              {version ? (
                <p className={META}>
                  Orlon Code {version}
                  {published ? ` · ${published}` : ""}
                </p>
              ) : null}
            </div>

            <ul className="mt-8 divide-y divide-border/70 overflow-hidden rounded-[20px] border border-border/70 bg-card/40">
              <BuildRow
                icon={WindowsLogo}
                name="Windows"
                detail="Orlon Code · 64-bit installer"
                meta={[windows.filename, sizes.windows].filter(Boolean).join(" · ")}
                current={device === "windows"}
              >
                <a href={windows.href} download={windows.filename} className={ROW_ACTION}>
                  <DownloadSimple aria-hidden className="size-4" />
                  Download
                </a>
              </BuildRow>
              <BuildRow
                icon={LinuxLogo}
                name="Linux"
                detail="Orlon Code · AppImage, x86-64"
                meta={[linux.filename, sizes.linux].filter(Boolean).join(" · ")}
                current={device === "linux"}
              >
                <a href={linux.href} download={linux.filename} className={ROW_ACTION}>
                  <DownloadSimple aria-hidden className="size-4" />
                  Download
                </a>
              </BuildRow>
              <BuildRow icon={AppleLogo} name="macOS" detail="Orlon Code for Apple silicon and Intel" meta="">
                <span className={cn(META, "px-4")}>Coming soon</span>
              </BuildRow>
              <BuildRow
                icon={AndroidLogo}
                name="Android"
                detail="Orlon Chat · scan with your phone's camera"
                meta={`${ANDROID_APP.filename} · ${formatSmallSize(ANDROID_APP.sizeBytes)} · v${ANDROID_APP.version}`}
                current={device === "android"}
              >
                <div className="flex items-center gap-4">
                  <div className="hidden rounded-lg bg-white p-1.5 sm:block">
                    <QRCodeSVG
                      value={`${SITE_URL}${ANDROID_APP.href}`}
                      size={56}
                      level="M"
                      bgColor="#ffffff"
                      fgColor="#121214"
                      title="Scan to download Orlon for Android"
                    />
                  </div>
                  <a href={ANDROID_APP.href} download={ANDROID_APP.filename} className={ROW_ACTION}>
                    <DownloadSimple aria-hidden className="size-4" />
                    Download
                  </a>
                </div>
              </BuildRow>
              <BuildRow icon={Globe} name="Web" detail="Orlon Chat in any modern browser" meta="Nothing to install">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the chat uses its own document shell */}
                <a href="/" className={ROW_ACTION}>
                  Open
                  <ArrowRight aria-hidden className="size-3.5" />
                </a>
              </BuildRow>
              <BuildRow
                icon={DeviceMobile}
                name="iPhone and iPad"
                detail="Orlon Chat from Safari: Share, then Add to Home Screen"
                meta="No App Store app yet"
                current={device === "ios"}
              />
            </ul>

            <ReleaseNotes version={version} notes={notes} />
          </div>
        </section>

        <section id="chat" aria-labelledby="chat-heading" className="scroll-mt-20 border-t border-border/70 py-20 sm:py-24">
          <div className={cn(PAGE, "grid items-center gap-12 lg:grid-cols-12 lg:gap-14")}>
            <div className="min-w-0 lg:col-span-5">
              <h2 id="chat-heading" className={HEADING}>
                Or start in your browser
              </h2>
              <p className={cn("mt-4 max-w-[28rem] text-[16px] leading-7", MUTED)}>
                Orlon Chat searches the web and cites its sources, makes images and 3D models, and works with your
                Gmail, Drive and Slack. Type below and it opens with your message ready.
              </p>
              <HeroComposer />
            </div>
            <figure className="min-w-0 lg:col-span-7">
              <div className="overflow-hidden rounded-[14px] border border-white/[0.08] bg-card">
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Chat screenshot */}
                <img
                  src="/landing/real-orlon-chat.png"
                  alt="Orlon Chat in the browser with Oru and the composer"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[1418/860] w-full object-cover object-top"
                />
              </div>
            </figure>
          </div>
        </section>

        <section id="install" aria-labelledby="install-heading" className="scroll-mt-20 border-t border-border/70 py-20 sm:py-24">
          <div className={PAGE}>
            <h2 id="install-heading" className={HEADING}>
              Install guide
            </h2>
            <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              <Guide icon={WindowsLogo} title="Windows">
                <Steps
                  steps={[
                    "Run the .exe you downloaded.",
                    "If SmartScreen stops it, choose More info, then Run anyway.",
                    "Open Orlon Code from the Start menu.",
                  ]}
                />
              </Guide>
              <Guide icon={LinuxLogo} title="Linux">
                <p className={cn("mt-3 text-[14px] leading-6", MUTED)}>Make the AppImage executable, then open it.</p>
                <CopyCommand command={linux.installHint} />
              </Guide>
              <Guide icon={AndroidLogo} title="Android">
                <Steps
                  steps={[
                    "Open orlon.apk once it downloads.",
                    "Allow installs from your browser if asked.",
                    "Tap Install, then open Orlon.",
                  ]}
                />
              </Guide>
            </div>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 border-t border-border/70 py-20 sm:py-24">
          <div className={PAGE}>
            <h2 id="faq-heading" className={HEADING}>
              Common questions
            </h2>
            <dl className="mt-10 border-t border-border/70">
              {FAQ.map((item) => (
                <div
                  key={item.question}
                  className="grid gap-2 border-b border-border/70 py-6 md:grid-cols-12 md:gap-8"
                >
                  <dt className="font-mono text-[15px] lowercase md:col-span-5">{item.question}</dt>
                  <dd className={cn("m-0 text-[15px] leading-6 md:col-span-7", MUTED)}>{item.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}

function BuildRow({
  icon: IconComponent,
  name,
  detail,
  meta,
  current = false,
  children,
}: {
  icon: Icon
  name: string
  detail: string
  meta: string
  current?: boolean
  children?: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6 sm:py-5">
      <IconComponent aria-hidden className="size-5 shrink-0 text-muted-icon" />
      <div className="min-w-0 flex-1 basis-[14rem]">
        <p className="flex items-center gap-2 text-[15px] font-medium">
          {name}
          {current ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-normal text-muted-foreground">
              <Check aria-hidden className="size-3" />
              This device
            </span>
          ) : null}
        </p>
        <p className={cn("mt-0.5 text-[13.5px] leading-5", MUTED)}>{detail}</p>
      </div>
      <p className={cn(META, "hidden min-w-0 truncate md:block md:w-[16rem] md:text-right")}>{meta}</p>
      {children ? <div className="ms-auto shrink-0">{children}</div> : null}
    </li>
  )
}

function ReleaseNotes({ version, notes }: { version?: string | null; notes?: string }) {
  if (!notes) return null
  const lines = notes
    .split("\n")
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)

  return (
    <details className="group mt-4">
      <summary
        className={cn(
          TEXT_LINK,
          "min-h-11 cursor-pointer list-none text-muted-foreground [&::-webkit-details-marker]:hidden"
        )}
      >
        What&apos;s new in {version}
        <CaretDown aria-hidden className="size-3.5 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <ul className={cn("mt-2 max-w-[44rem] list-disc space-y-1.5 ps-5 text-[14px] leading-6", MUTED)}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  )
}

function Guide({ icon: IconComponent, title, children }: { icon: Icon; title: string; children: ReactNode }) {
  return (
    <div className="border-t border-border/70 pt-5">
      <p className="flex items-center gap-2.5 text-[15px] font-medium">
        <IconComponent aria-hidden className="size-[18px] text-muted-icon" />
        {title}
      </p>
      {children}
    </div>
  )
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-card/60 py-1.5 pr-1.5 pl-3.5">
      <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/90">{command}</code>
      <button
        type="button"
        onClick={async () => {
          if (!(await copyText(command))) return
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        }}
        aria-label={copied ? "Copied" : "Copy command"}
        className="ease-standard inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-150 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        {copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
        <span>{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-3 space-y-2.5">
      {steps.map((step, index) => (
        <li key={step} className={cn("flex items-start gap-3 text-[14px] leading-6", MUTED)}>
          <span aria-hidden className="w-4 shrink-0 text-right text-(--text-subtle) tabular-nums">
            {index + 1}.
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

/** The three places one account reaches, fanned like tickets so the stack reads as one set. */
function DeviceTickets() {
  const tickets = [
    { icon: WindowsLogo, name: "Orlon Code", where: "Windows and Linux", tilt: "-rotate-[5deg] translate-x-2" },
    { icon: Globe, name: "Orlon Chat", where: "Any browser", tilt: "rotate-[2deg] -translate-x-1" },
    { icon: AndroidLogo, name: "Orlon Chat", where: "Android", tilt: "-rotate-[1deg] translate-x-4" },
  ]

  return (
    <div aria-hidden className="mt-auto flex flex-col items-end pt-8">
      {tickets.map((ticket, index) => (
        <div
          key={ticket.where}
          className={cn(
            "flex w-[15.5rem] items-center gap-3 rounded-[12px] border border-white/[0.1] bg-[#1d1d20] px-4 py-3 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.9)]",
            ticket.tilt,
            index > 0 && "-mt-3",
          )}
        >
          <ticket.icon className="size-5 shrink-0 text-foreground/80" />
          <div className="min-w-0">
            <p className="text-[13px] leading-4 font-medium">{ticket.name}</p>
            <p className="font-mono text-[11px] leading-4 text-muted-foreground">{ticket.where}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** A paper receipt for getting started: both apps and the free plan's models, totalling nothing. */
function TokenReceipt() {
  const lines = [
    ["Orlon Code", "$0.00"],
    ["Orlon Chat", "$0.00"],
    ["free plan models", "included"],
  ]

  return (
    <div
      aria-hidden
      className="mt-auto ml-auto w-[16rem] translate-y-3 rotate-[2deg] rounded-t-[6px] bg-[#f3f1ec] px-5 pt-4 pb-5 font-mono text-[11px] leading-5 text-[#1b1b1d] shadow-[0_24px_50px_-20px_rgb(0_0_0/0.9)] sm:translate-y-6"
    >
      <p className="text-center text-[13px] font-medium">orlon</p>
      <p className="text-center text-[#6b6a66]">receipt</p>
      <div className="mt-3 border-t border-dashed border-[#b9b6ae] pt-3">
        {lines.map(([item, price]) => (
          <p key={item} className="flex justify-between">
            <span>{item}</span>
            <span>{price}</span>
          </p>
        ))}
      </div>
      <p className="mt-3 flex items-baseline justify-between border-t border-dashed border-[#b9b6ae] pt-3">
        <span className="text-[13px] font-medium">total</span>
        <span className="text-[22px] font-medium">$0.00</span>
      </p>
      <p className="mt-1 text-center text-[#6b6a66]">daily allowance on the free plan</p>
    </div>
  )
}
