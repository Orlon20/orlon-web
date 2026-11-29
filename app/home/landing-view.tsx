"use client"

import { DownloadSplitButton } from "./download-split-button"
import { DownloadCodeDropdown } from "@/components/marketing/download-code-dropdown"
import { ChatWindow } from "@/components/marketing/chat-window"
import { CodeWindow } from "@/components/marketing/code-window"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import { EASE_STANDARD } from "@/lib/motion"
import { ArrowUpRight } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Image from "next/image"

export function LandingView() {
  const reduce = useReducedMotion()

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
          { href: "#mission", label: "Mission" },
        ]}
      />

      <main id="landing-main" className="overflow-x-clip">
        {/* Hero — the page's one claim, over the planet's limb. Locked to a
            single screen so the company statement starts on screen two. */}
        <section className="relative isolate flex min-h-svh flex-col justify-center overflow-hidden pt-14 pb-[26svh] sm:pt-12 sm:pb-[36svh] lg:pt-14 lg:pb-[34svh]">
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
            <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-black via-black/50 to-transparent sm:h-[42%] sm:via-black/75" />
            <div className="absolute inset-y-0 left-0 w-[18%] bg-gradient-to-r from-black to-transparent" />
            <div className="absolute inset-y-0 right-0 w-[18%] bg-gradient-to-l from-black to-transparent" />
          </div>

          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_STANDARD }}
              className="mx-auto max-w-4xl text-center"
            >
              <p className="text-[11px] font-medium tracking-[0.16em] text-white/60 uppercase">
                Orlon Technologies
              </p>
              <h1 className="mt-6 text-[42px] leading-[1.02] font-semibold tracking-[-0.045em] text-white text-balance sm:text-[64px] lg:text-[84px]">
                One place. Every possibility.
              </h1>
              <p className="mx-auto mt-6 max-w-[34rem] text-[16px] leading-[1.6] text-white/70 text-pretty sm:text-[18px]">
                An AI workspace to think, search, and create — and a desktop
                coding client for your own projects.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                <a
                  href="/"
                  className="ease-standard group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
                >
                  Open Orlon
                  <ArrowUpRight className="size-4" strokeWidth={2} />
                </a>
                <DownloadCodeDropdown />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Company — the statement across the measure, then the product at
            full width, so the section shows what the words claim. */}
        <section
          id="company"
          className="scroll-mt-20 border-t border-white/[0.07] pt-14 pb-20 sm:pt-16"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <p className="text-sm font-medium text-white/55">Company</p>
            {/* Two sentences, the second in a neutral grey rather than a
                dimmed white, so it stays legible against pure black (about
                9:1) while still receding. */}
            <h2 className="mt-4 max-w-4xl text-[34px] leading-[1.06] font-semibold tracking-[-0.045em] text-balance sm:text-[44px] lg:text-[58px]">
              <span className="text-white">Great tools.</span>{" "}
              <span className="text-[#a8a8ad]">Built for humanity.</span>
            </h2>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-white/65">
              An AI workspace for research, writing, images and code, and a
              desktop client that runs your own projects.
            </p>
          </div>
        </section>

        {/* Orlon Chat — the workspace itself, split like the Orlon Code band:
            the words on the left, the running product on the right. */}
        <section
          id="orlon-chat"
          className="relative scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-24"
        >
          <div className="mx-auto grid w-full max-w-[1200px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14">
            <div className="min-w-0 lg:col-span-5">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <Image
                  src="/icon-192.png"
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="size-9 shrink-0 sm:size-10"
                />
                <h2 className="text-[24px] leading-[1.05] font-medium tracking-[0.01em] text-white uppercase sm:text-[30px] lg:text-[34px]">
                  Orlon Chat
                </h2>
              </div>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
                One thread for thinking, searching, writing and building. Ask in
                plain language, work with the answer, and keep the whole session
                next to the models that made it.
              </p>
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

            <div className="min-w-0 lg:col-span-7">
              <div className="group overflow-hidden rounded-xl border border-white/[0.12] bg-white/[0.04] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_60px_140px_-70px_rgba(255,255,255,0.35)]">
                <ChatWindow />
              </div>
            </div>
          </div>
        </section>

        {/* Orlon Code — the new release. The download table is the action;
            the code card is one real file from the app it ships with. */}
        <section
          id="orlon-code"
          className="relative scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-24"
        >
          <div className="mx-auto grid w-full max-w-[1200px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14">
            <div className="min-w-0 lg:col-span-5">
              <p className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-teal-300 uppercase">
                <span aria-hidden className="size-1.5 rounded-full bg-teal-400" />
                New
              </p>
              <div className="mt-5 flex items-center gap-3.5 sm:gap-4">
                <Image
                  src="/orlon-code-icon.png"
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="size-9 shrink-0 sm:size-10"
                />
                <h2 className="text-[24px] leading-[1.05] font-medium tracking-[0.01em] text-white uppercase sm:text-[30px] lg:text-[34px]">
                  Orlon Code
                </h2>
              </div>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
                A desktop coding client for your own projects. Open a repo, keep
                the files local, and work the code next to the models.
              </p>
              <div className="mt-8">
                <DownloadSplitButton />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <CodeWindow />
            </div>
          </div>
        </section>

        {/* Announcements — dated notes, so the page shows the work moving. */}
        <section
          id="announcements"
          className="scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-24"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <p className="text-sm font-medium text-white/55">Announcements</p>
            <ul className="mt-8 grid gap-10 sm:grid-cols-2 lg:gap-14">
              <li>
                <p className="font-mono text-[11px] tracking-[0.14em] text-white/55 uppercase">
                  November 2026
                </p>
                <a href="#orlon-code" className="group mt-3 block">
                  <span className="text-[19px] leading-snug font-medium text-white underline-offset-4 group-hover:underline sm:text-[21px]">
                    Orlon Code ships for Windows and Linux
                  </span>
                  <span className="mt-2 block max-w-md text-sm leading-relaxed text-white/60">
                    A desktop coding client for your own projects: open a repo,
                    keep the files local, and work the code next to the models.
                  </span>
                </a>
              </li>
              <li>
                <p className="font-mono text-[11px] tracking-[0.14em] text-white/55 uppercase">
                  November 2026
                </p>
                <a href="#orlon-chat" className="group mt-3 block">
                  <span className="text-[19px] leading-snug font-medium text-white underline-offset-4 group-hover:underline sm:text-[21px]">
                    Orlon Chat, one thread for thinking and building
                  </span>
                  <span className="mt-2 block max-w-md text-sm leading-relaxed text-white/60">
                    Ask in plain language, work with the answer, and keep the
                    whole session next to the models that made it.
                  </span>
                </a>
              </li>
            </ul>
          </div>
        </section>

        {/* Closing — the ambition, set over the field, with no second copy
            of the hero artwork under the footer. */}
        <section
          id="mission"
          className="relative isolate scroll-mt-20 overflow-hidden border-t border-white/[0.07] py-24 sm:py-32"
        >
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10 opacity-70"
          />
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <h2 className="max-w-3xl text-[34px] leading-[1.06] font-semibold tracking-[-0.045em] text-white text-balance sm:text-5xl lg:text-[64px]">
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
