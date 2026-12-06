"use client"

import { CodeReleaseDetails } from "./code-release-details"
import { ChatPreview } from "./chat-preview"
import { DownloadSplitButton } from "./download-split-button"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import type { CodePlatform } from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { ArrowDown, ArrowRight, ArrowUpRight, Smartphone } from "lucide-react"
import Image from "next/image"
import { useState } from "react"

const PAGE_WIDTH = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const PRODUCT_LAYOUT = cn(
  PAGE_WIDTH,
  "grid items-center gap-10 sm:gap-14 lg:grid-cols-12 lg:gap-16"
)
const PRODUCT_FRAME =
  "overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03] p-1"
const PRODUCT_HEADING =
  "text-[28px] font-semibold leading-[1.15] tracking-tight text-white sm:text-[36px]"
const PRODUCT_DESCRIPTION =
  "mt-4 max-w-md text-[15px] leading-7 text-white/64 sm:text-base"

function OpenChatLink({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- Chat uses a separate document shell.
    <a
      href="/"
      className={cn(
        "ease-standard group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) outline-none hover:bg-white/92 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.98]",
        className
      )}
    >
      Open Orlon Chat
      <ArrowRight
        aria-hidden
        className="size-4"
        strokeWidth={2}
      />
    </a>
  )
}

export function LandingView() {
  const release = useCodeRelease()
  const [platform, setPlatform] = useState<CodePlatform | null>(null)

  return (
    <div className="dark min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-black font-sans text-white [color-scheme:dark]">
      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#mission", label: "Company" },
          { href: "#orlon-chat", label: "Orlon Chat" },
          { href: "#orlon-code", label: "Orlon Code" },
        ]}
      />

      <main id="main-content">
        {/* Hero */}
        <section
          className="relative isolate flex min-h-[470px] flex-col overflow-clip bg-black sm:min-h-[540px] lg:min-h-[600px]"
          aria-label="Hero"
        >
          <div className={cn(PAGE_WIDTH, "relative z-10 flex flex-1 flex-col pt-16 pb-32 sm:pt-22 lg:pt-26")}>
            <h1 className="max-w-3xl text-[clamp(36px,5.6vw,64px)] font-semibold leading-[1.02] tracking-[-0.03em] text-balance text-white">
              Orlon Technologies
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-pretty text-white/72 sm:text-lg sm:leading-8">
              We build AI tools for research, writing, and software development.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <OpenChatLink />
              <a
                href="#mission"
                className="ease-standard group inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-white/72 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                About Orlon
                <ArrowDown
                  aria-hidden
                  className="ease-standard size-4 transition-transform duration-(--duration-hover) group-hover:translate-y-px"
                  strokeWidth={1.8}
                />
              </a>
            </div>
          </div>

          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[245px] sm:h-[310px] lg:h-[360px]"
          >
            <Image
              src="/landing/hero-horizon.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-[center_38%] opacity-[0.88]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black via-black/30 via-40% to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
          </div>
        </section>

        <section
          id="mission"
          aria-labelledby="company-heading"
          className="scroll-mt-16 border-t border-white/[0.10] bg-[#0b0b0b] py-14 sm:py-18 lg:py-22"
        >
          <div className={cn(PAGE_WIDTH, "grid gap-8 lg:grid-cols-12 lg:gap-16")}>
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-white/55">Company</p>
              <h2 id="company-heading" className={cn(PRODUCT_HEADING, "mt-3 max-w-sm text-balance")}>
                What guides our work
              </h2>
              <p className={cn(PRODUCT_DESCRIPTION, "max-w-sm")}>
                The work is still yours. We build around the parts of a task you
                need to check, revisit, or change yourself.
              </p>
            </div>
            <dl className="divide-y divide-white/[0.10] border-y border-white/[0.10] lg:col-span-7">
              <div className="grid gap-1.5 py-5 sm:grid-cols-[10rem_1fr] sm:gap-5">
                <dt className="text-sm font-medium text-white">Trace the answer</dt>
                <dd className="text-sm leading-6 text-white/66">
                  Open the sources behind a web answer and read the original for yourself.
                </dd>
              </div>
              <div className="grid gap-1.5 py-5 sm:grid-cols-[10rem_1fr] sm:gap-5">
                <dt className="text-sm font-medium text-white">Review the changes</dt>
                <dd className="text-sm leading-6 text-white/66">
                  See what Orlon Code changed in your project and decide what to keep.
                </dd>
              </div>
              <div className="grid gap-1.5 py-5 sm:grid-cols-[10rem_1fr] sm:gap-5">
                <dt className="text-sm font-medium text-white">Keep your place</dt>
                <dd className="text-sm leading-6 text-white/66">
                  Use projects to keep related chats and their instructions together.
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Announcement */}
        <section id="announcements" aria-label="Latest release" className="scroll-mt-20 border-y border-white/[0.07] bg-black">
          <div className={cn(PAGE_WIDTH, "py-5 sm:py-6")}>
            <a
              href="#orlon-code"
              className="ease-standard group flex items-center justify-between gap-6 rounded-xl px-1 py-1 transition-colors duration-(--duration-hover) outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-xs font-medium tracking-wide text-white/50 uppercase">
                  Latest release
                </p>
                <p className="text-sm font-medium text-white sm:text-base">
                  Orlon Code{release?.version ? ` ${release.version}` : ""}
                </p>
              </div>
              <span
                aria-hidden
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] text-white/46 transition-[color,border-color,background-color] duration-(--duration-hover) group-hover:border-white/[0.14] group-hover:bg-white/[0.04] group-hover:text-white/80"
              >
                <ArrowUpRight className="size-4" strokeWidth={1.8} />
              </span>
            </a>
          </div>
        </section>

        {/* Orlon Chat */}
        <section
          id="orlon-chat"
          className="scroll-mt-20 py-20 sm:py-28"
        >
          <div className={PRODUCT_LAYOUT}>
            <div className="min-w-0 lg:col-span-5">
              <div className="flex items-center gap-3">
                <Image
                  src="/icon-192.png?v=mark-3"
                  alt=""
                  aria-hidden
                  width={40}
                  height={40}
                  className="size-9 rounded-[10px] sm:size-10"
                />
                <h2 className={PRODUCT_HEADING}>Orlon Chat</h2>
              </div>
              <p className={PRODUCT_DESCRIPTION}>
                Web research with citations, document analysis, image
                generation, and 3D creation across web and Android.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <OpenChatLink />
                <a
                  href="/downloads/orlon.apk"
                  download="orlon.apk"
                  className="ease-standard inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-white/64 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <Smartphone aria-hidden className="size-4" strokeWidth={1.7} />
                  Get the Android app
                </a>
              </div>
            </div>

            <div className="relative min-w-0 lg:col-span-7">
              {/* Drawn in code, so it always matches the app and stays sharp. */}
              <ChatPreview />
            </div>
          </div>
        </section>

        {/* Orlon Code */}
        <section
          id="orlon-code"
          className="scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-28"
        >
          <div className={PRODUCT_LAYOUT}>
            <div className="min-w-0 lg:order-2 lg:col-span-5">
              <div className="flex items-center gap-3">
                <Image
                  src="/orlon-code-icon.png?v=mark-2"
                  alt=""
                  aria-hidden
                  width={40}
                  height={40}
                  className="size-9 rounded-[10px] sm:size-10"
                />
                <h2 className={PRODUCT_HEADING}>Orlon Code</h2>
              </div>
              <p className={PRODUCT_DESCRIPTION}>
                Repository-aware AI coding client with inline diff review,
                terminal execution, and multi-model routing for Windows and Linux.
              </p>
              <div className="mt-8">
                <DownloadSplitButton
                  variant="primary"
                  selectedPlatform={platform}
                  onSelectPlatform={setPlatform}
                />
              </div>
              <CodeReleaseDetails
                selectedPlatform={platform}
                onSelectPlatform={setPlatform}
              />
            </div>

            <div className="relative min-w-0 lg:order-1 lg:col-span-7">
              <figure>
                <div className={PRODUCT_FRAME}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                  <img
                    src="/landing/real-orlon-code.png"
                    alt="Orlon Code desktop workspace showing a project list and a new coding session"
                    loading="lazy"
                    decoding="async"
                    className="aspect-[1418/823] w-full rounded-lg bg-[#0d0d0d] object-cover object-top"
                  />
                </div>
                <figcaption className="mt-3 text-xs text-white/45">
                  Orlon Code with a project selected and a new session ready to
                  explain, test or review the code.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
