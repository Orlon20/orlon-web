"use client"

import { CodeReleaseDetails } from "./code-release-details"
import { DownloadSplitButton } from "./download-split-button"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import type { CodePlatform } from "@/lib/code-platform"
import { EASE_STANDARD } from "@/lib/motion"
import { useCodeRelease } from "@/lib/use-code-release"
import { ArrowUpRight, Smartphone } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Image from "next/image"
import { useState } from "react"

export function LandingView() {
  const reduce = useReducedMotion()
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
        anchors={[
          { href: "#company", label: "Company" },
          { href: "#announcements", label: "Releases" },
          { href: "#mission", label: "Mission" },
        ]}
      />

      <main id="landing-main" className="overflow-x-clip">
        {/* Hero — the page's one claim, over the planet's limb. Locked to a
            single screen so the company statement starts on screen two. */}
        <section className="relative isolate flex min-h-[calc(100svh-3.5rem)] flex-col justify-center overflow-hidden pt-10 pb-[18svh] sm:min-h-svh sm:pt-12 sm:pb-[30svh] lg:pb-[28svh]">
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10"
          />
          <div
            aria-hidden
            className="orlon-landing-grid pointer-events-none absolute inset-0 -z-10"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-[-5%] left-1/2 -z-10 aspect-[16/8.4] w-[190vw] max-w-[1680px] -translate-x-1/2 select-none sm:bottom-[-12%] sm:aspect-[16/7.6] sm:w-[126vw] lg:bottom-[-19%] lg:w-[116vw]"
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
            className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-28 bg-gradient-to-t from-black via-black/75 to-transparent sm:h-40"
          />

          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_STANDARD }}
              className="mx-auto max-w-4xl text-center"
            >
              <h1 className="text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-white text-balance sm:text-[60px] sm:leading-[1.02] sm:tracking-[-0.045em] lg:text-[84px]">
                One place. Every possibility.
              </h1>
              <p className="mx-auto mt-4 max-w-[32rem] text-[15px] leading-[1.6] text-white/70 text-pretty sm:mt-6 sm:text-[18px]">
                Software that helps people learn, make things, and write code.
              </p>

              <div className="mx-auto mt-7 flex w-full max-w-[260px] flex-col items-stretch justify-center gap-3 sm:mt-9 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                <a
                  href="/"
                  className="ease-standard group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
                >
                  Open Orlon Chat
                  <ArrowUpRight
                    aria-hidden
                    className="ease-standard size-4 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                    strokeWidth={2}
                  />
                </a>
                <DownloadSplitButton
                  variant="secondary"
                  align="center"
                  showSublabel={false}
                  className="w-full sm:w-auto"
                />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Company — editorial statement */}
        <section
          id="company"
          className="scroll-mt-20 py-12 sm:py-20"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <p className="text-xs font-medium tracking-[0.16em] text-white/45 uppercase">
              Company
            </p>
            <h2 className="mt-3.5 max-w-4xl text-[30px] leading-[1.08] font-semibold tracking-[-0.04em] text-balance sm:mt-4 sm:text-[46px] sm:leading-[1.05] sm:tracking-[-0.045em] lg:text-[62px]">
              <span className="text-white">Great tools.</span>{" "}
              <span className="text-[#8e8e95]">Built for humanity.</span>
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/68 sm:mt-5 sm:text-[16px]">
              We build software for people who research, write, make things, and
              ship code. Simple tools that stay fast and out of your way.
            </p>
          </div>
        </section>

        {/* Orlon Chat — copy left, live workspace right */}
        <section
          id="orlon-chat"
          className="relative scroll-mt-20 py-12 sm:py-24"
        >
          <div className="mx-auto grid w-full max-w-[1200px] items-center gap-8 px-5 sm:gap-10 sm:px-8 lg:grid-cols-12 lg:gap-14">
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
                <h2 className="text-[26px] leading-[1.08] font-semibold tracking-[-0.025em] text-white sm:text-[32px] lg:text-[36px]">
                  Orlon Chat
                </h2>
              </div>
              <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-white/65">
                Ask a question, search the web with sources, draft writing, or
                generate images in one place.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                <a
                  href="/"
                  className="ease-standard group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
                >
                  Open Orlon Chat
                  <ArrowUpRight
                    aria-hidden
                    className="ease-standard size-4 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                    strokeWidth={2}
                  />
                </a>
                <a
                  href="/downloads/orlon.apk"
                  download="orlon.apk"
                  className="ease-standard inline-flex items-center gap-1.5 text-sm font-medium text-white/60 transition-colors duration-(--duration-hover) hover:text-white"
                >
                  <Smartphone aria-hidden className="size-4" strokeWidth={1.8} />
                  Get the Android app
                </a>
              </div>
            </div>

            <div className="relative min-w-0 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-white/[0.025] p-1.5 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.07)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Chat screenshot */}
                <img
                  src="/landing/real-orlon-chat.png"
                  alt="Orlon Chat web workspace"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/9] w-full rounded-xl bg-black object-cover object-top"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Orlon Code — alternating layout: workspace left, copy right */}
        <section
          id="orlon-code"
          className="relative scroll-mt-20 py-12 sm:py-24"
        >
          <div className="mx-auto grid w-full max-w-[1200px] items-center gap-8 px-5 sm:gap-10 sm:px-8 lg:grid-cols-12 lg:gap-14">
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
                <h2 className="text-[26px] leading-[1.08] font-semibold tracking-[-0.025em] text-white sm:text-[32px] lg:text-[36px]">
                  Orlon Code
                </h2>
                <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-white/60">
                  Public Beta
                </span>
              </div>
              <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-white/65">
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
              <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-white/[0.025] p-1.5 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.07)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- real Orlon Code screenshot */}
                <img
                  src="/landing/real-orlon-code-auto.jpg"
                  alt="Orlon Code desktop application"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/9] w-full rounded-xl object-cover object-top"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Announcements */}
        <section
          id="announcements"
          className="scroll-mt-20 py-12 sm:py-24"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <p className="text-xs font-medium tracking-[0.16em] text-white/45 uppercase">
              Releases
            </p>
            <div className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.08] sm:mt-6 sm:grid-cols-2">
              <a
                href="#orlon-code"
                className="ease-standard group flex flex-col justify-between bg-[#060607] p-5 transition-colors duration-(--duration-hover) hover:bg-[#0b0b0d] sm:p-9"
              >
                <div>
                  <p className="font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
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
                className="ease-standard group flex flex-col justify-between bg-[#060607] p-5 transition-colors duration-(--duration-hover) hover:bg-[#0b0b0d] sm:p-9"
              >
                <div>
                  <p className="font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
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

        {/* Closing */}
        <section
          id="mission"
          className="relative isolate scroll-mt-20 overflow-hidden py-14 sm:py-24"
        >
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10 opacity-70"
          />
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <h2 className="max-w-3xl text-[30px] leading-[1.08] font-semibold tracking-[-0.04em] text-white text-balance sm:text-5xl sm:leading-[1.06] sm:tracking-[-0.045em] lg:text-[64px]">
              Always exploring what we can build next.
            </h2>
            <div className="mt-8">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
              <a
                href="/"
                className="ease-standard group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
              >
                Open Orlon
                <ArrowUpRight className="size-4" strokeWidth={2} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
