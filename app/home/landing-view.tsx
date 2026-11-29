"use client"

import { CodeReleaseDetails } from "./code-release-details"
import { DownloadSplitButton } from "./download-split-button"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import type { CodePlatform } from "@/lib/code-platform"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { ArrowUpRight, Smartphone } from "lucide-react"
import Image from "next/image"
import { useState } from "react"

const PAGE_WIDTH = "mx-auto w-full max-w-[1200px] px-5 sm:px-8"
const PRODUCT_LAYOUT = cn(PAGE_WIDTH, "grid items-center gap-7 sm:gap-10 lg:grid-cols-12 lg:gap-14")
const PRODUCT_FRAME = "overflow-hidden rounded-xl border border-white/15 bg-white/[0.04] p-1"
const PRODUCT_HEADING = "text-[28px] leading-tight font-semibold tracking-tight sm:text-4xl"
const PRODUCT_DESCRIPTION = "mt-3 max-w-md text-base leading-relaxed text-white/70"

function OpenChatLink({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees
    <a href="/" className={cn(
      "ease-standard inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-colors duration-(--duration-hover) outline-none hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black",
      className
    )}>
      Open Orlon Chat
      <ArrowUpRight aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
    </a>
  )
}

export function LandingView() {
  const [codePlatform, setCodePlatform] = useState<CodePlatform | null>(null)
  const codeRelease = useCodeRelease()
  const codeVersion = codeRelease?.version ?? null

  return (
    <div className="min-h-dvh w-full bg-black text-white selection:bg-white selection:text-black">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
      >
        Skip to content
      </a>

      <SiteHeader
        hideMobileChatAction
        anchors={[
          { href: "#company", label: "Company" },
          { href: "#announcements", label: "Releases" },
          { href: "#mission", label: "Mission" },
        ]}
      />

      <main id="landing-main" className="overflow-x-clip">
        <section aria-labelledby="landing-title" className="relative isolate overflow-hidden pt-[clamp(5rem,12svh,8rem)] pb-[clamp(10rem,23vw,19rem)]">
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-[-8%] left-1/2 -z-10 aspect-[16/8.4] w-[190vw] max-w-[1680px] -translate-x-1/2 select-none sm:bottom-[-18%] sm:aspect-[16/7.6] sm:w-[126vw] lg:bottom-[-22%] lg:w-[116vw]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- bespoke orbital horizon artwork */}
            <img
              src="/landing/hero-horizon.jpg"
              alt=""
              fetchPriority="high"
              className="size-full origin-bottom scale-[1.55] object-cover object-[center_46%] opacity-100 sm:scale-100 sm:object-[center_42%] sm:opacity-95"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black via-black/10 to-black" />
            <div className="absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-black to-transparent sm:h-[40%]" />
            <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-black via-black/75 to-transparent sm:h-[46%] sm:via-black/80" />
            <div className="absolute inset-y-0 left-0 w-[18%] bg-gradient-to-r from-black to-transparent" />
            <div className="absolute inset-y-0 right-0 w-[18%] bg-gradient-to-l from-black to-transparent" />
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-24 bg-gradient-to-t from-black to-transparent sm:h-36"
          />

          <div className={cn(PAGE_WIDTH, "relative z-10")}>
            <div className="mx-auto max-w-5xl text-center motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-300">
              <h1 id="landing-title" className="text-[clamp(2.25rem,6.8vw,4.75rem)] leading-[1.04] font-semibold tracking-[-0.045em] text-balance">
                Research, create, and code
              </h1>
              <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/75 text-pretty sm:mt-5 sm:text-lg">
                Find answers and make things with Orlon Chat. Work on local projects with Orlon Code.
              </p>

              <div className="mx-auto mt-7 flex w-full max-w-[260px] flex-col items-stretch justify-center gap-3 sm:mt-9 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
                <OpenChatLink />
                <DownloadSplitButton
                  variant="secondary"
                  align="center"
                  showSublabel={false}
                  className="w-full sm:w-auto"
                />
              </div>
            </div>
          </div>
        </section>

        <section id="company" className="scroll-mt-20 py-10 sm:py-16">
          <div className={cn(PAGE_WIDTH, "grid gap-3 sm:grid-cols-[1fr_1fr] sm:gap-8")}>
            <h2 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-4xl">
              What we build
            </h2>
            <p className="max-w-lg text-base leading-relaxed text-white/70">
              Orlon makes tools for research, writing, creative work, and software development.
            </p>
          </div>
        </section>

        {/* Orlon Chat — copy left, live workspace right */}
        <section
          id="orlon-chat"
          className="scroll-mt-20 py-10 sm:py-16"
        >
          <div className={PRODUCT_LAYOUT}>
            <div className="min-w-0 lg:col-span-5">
              <div className="flex items-center gap-3.5">
                <Image
                  src="/icon-192.png"
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="size-9 shrink-0 rounded-lg sm:size-10"
                />
                <h2 className={PRODUCT_HEADING}>
                  Orlon Chat
                </h2>
              </div>
              <p className={PRODUCT_DESCRIPTION}>
                Ask a question, search the web with sources, draft writing, or
                generate images in one place.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <OpenChatLink />
                <a
                  href="/downloads/orlon.apk"
                  download="orlon.apk"
                  className="ease-standard inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-white/70 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Smartphone aria-hidden className="size-4" strokeWidth={1.8} />
                  Get the Android app
                </a>
              </div>
            </div>

            <div className="relative min-w-0 lg:col-span-7">
              <div className={PRODUCT_FRAME}>
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Chat screenshot */}
                <img
                  src="/landing/real-orlon-chat.png"
                  alt="Orlon Chat web workspace"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/9] w-full rounded-lg bg-black object-cover object-top"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Orlon Code — alternating layout: workspace left, copy right */}
        <section
          id="orlon-code"
          className="scroll-mt-20 py-10 sm:py-16"
        >
          <div className={PRODUCT_LAYOUT}>
            <div className="min-w-0 lg:order-2 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-3">
                <Image
                  src="/orlon-code-icon.png"
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="size-9 shrink-0 rounded-lg sm:size-10"
                />
                <h2 className={PRODUCT_HEADING}>
                  Orlon Code
                </h2>
                <span className="rounded-md border border-white/15 px-2 py-0.5 text-xs font-medium text-white/70">
                  Public Beta
                </span>
              </div>
              <p className={PRODUCT_DESCRIPTION}>
                A desktop app for your own codebases. Keep your files on your
                machine, review changes, and run builds and tests locally.
              </p>
              <div className="mt-7">
                <DownloadSplitButton
                  variant="secondary"
                  selectedPlatform={codePlatform}
                  onSelectPlatform={setCodePlatform}
                />
              </div>
              <CodeReleaseDetails
                selectedPlatform={codePlatform}
                onSelectPlatform={setCodePlatform}
              />
            </div>

            <div className="relative min-w-0 lg:order-1 lg:col-span-7">
              <div className={PRODUCT_FRAME}>
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                <img
                  src="/landing/real-orlon-code-auto.jpg"
                  alt="Orlon Code desktop application"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/9] w-full rounded-lg object-cover object-top"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Announcements */}
        <section
          id="announcements"
          className="scroll-mt-20 py-10 sm:py-16"
        >
          <div className={PAGE_WIDTH}>
            <h2 className={PRODUCT_HEADING}>Releases</h2>
            <div className="mt-5 grid gap-px overflow-hidden rounded-xl border border-white/15 bg-white/[0.08] sm:mt-6 sm:grid-cols-2">
              <a
                href="#orlon-code"
                className="ease-standard group flex flex-col justify-between bg-[#080809] p-5 transition-colors duration-(--duration-hover) outline-none hover:bg-[#111113] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset sm:p-7"
              >
                <div>
                  <p className="text-xs font-medium text-white/65">
                    Desktop · Windows &amp; Linux{codeVersion ? ` · v${codeVersion}` : ""}
                  </p>
                  <p className="mt-3 text-[20px] leading-snug font-medium tracking-[-0.02em] text-white sm:text-[22px]">
                    {codeVersion ? `Orlon Code ${codeVersion}` : "Orlon Code"}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    Local repository context, fast multi-file edits, clearer
                    inline diffs, and expanded coding model access.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm text-white/60 transition-colors group-hover:text-white">
                  Get installers
                  <ArrowUpRight
                    aria-hidden
                    className="ease-standard size-3.5 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                    strokeWidth={2}
                  />
                </span>
              </a>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
              <a
                href="/"
                className="ease-standard group flex flex-col justify-between bg-[#080809] p-5 transition-colors duration-(--duration-hover) outline-none hover:bg-[#111113] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset sm:p-7"
              >
                <div>
                  <p className="text-xs font-medium text-white/65">
                    Web &amp; Android · Chat, Research &amp; Create
                  </p>
                  <p className="mt-3 text-[20px] leading-snug font-medium tracking-[-0.02em] text-white sm:text-[22px]">
                    Orlon Platform
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    Grounded web research, writing canvases, native image and 3D
                    generation, and synchronized sessions across web and Android.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm text-white/60 transition-colors group-hover:text-white">
                  Open Orlon Chat
                  <ArrowUpRight
                    aria-hidden
                    className="ease-standard size-3.5 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                    strokeWidth={2}
                  />
                </span>
              </a>
            </div>
          </div>
        </section>

        <section id="mission" className="scroll-mt-20 py-10 sm:py-16">
          <div className={cn(PAGE_WIDTH, "grid items-start gap-4 sm:grid-cols-[1fr_1fr] sm:gap-8")}>
            <h2 className={PRODUCT_HEADING}>Our mission</h2>
            <p className="max-w-lg text-base leading-relaxed text-white/70">
              Build tools that help people turn questions into work they can use.
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
