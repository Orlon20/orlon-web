"use client"

import { DownloadSplitButton } from "@/app/home/download-split-button"
import { CodeWindow } from "@/components/marketing/code-window"
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome"
import { EASE_STANDARD } from "@/lib/motion"
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Cpu,
  HardDrive,
  Layers,
  Plug,
  Puzzle,
  ShieldCheck,
  SquareSlash,
  Undo2,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Image from "next/image"

/**
 * The Orlon Code page: the desktop coding client on its own, with the feature
 * set laid out plainly — a card per capability, the app window above it.
 */
const FEATURES = [
  {
    icon: Cpu,
    title: "Any model",
    body: "Connect 200+ providers or a local model. Orlon Auto picks the one that fits the request.",
  },
  {
    icon: Layers,
    title: "Parallel sessions",
    body: "Run more than one agent on the same project. Each session keeps its own context and its own diff.",
  },
  {
    icon: Plug,
    title: "MCP servers",
    body: "Plug in local and remote MCP servers so sessions can reach GitHub, Linear, Figma, Sentry, Notion, Supabase and more.",
  },
  {
    icon: Puzzle,
    title: "Plugins",
    body: "Hook into session events and add your own behaviour without forking the client.",
  },
  {
    icon: Bot,
    title: "Custom agents",
    body: "Define agents with their own prompt, model and tool set, then switch when the task changes.",
  },
  {
    icon: BookOpen,
    title: "Agent skills",
    body: "Teach repeatable workflows with SKILL.md files the agent loads when the work calls for them.",
  },
  {
    icon: SquareSlash,
    title: "Custom commands",
    body: "Turn the paragraphs you type every day into slash commands you run in one keystroke.",
  },
  {
    icon: ShieldCheck,
    title: "Permissions",
    body: "Decide which actions run on their own and which wait for your approval.",
  },
  {
    icon: Undo2,
    title: "Undo and redo",
    body: "Roll the conversation and your files back to a snapshot, then forward again.",
  },
  {
    icon: HardDrive,
    title: "Local by default",
    body: "Projects open from disk and stay there. Nothing leaves the machine until a model call needs it.",
  },
]

export function CodeView() {
  const reduce = useReducedMotion()

  return (
    <div className="min-h-dvh w-full bg-black text-white selection:bg-white selection:text-black">
      <a
        href="#code-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
      >
        Skip to content
      </a>

      <SiteHeader
        anchors={[
          { href: "#features", label: "Features" },
          { href: "#download", label: "Download" },
        ]}
      />

      <main id="code-main" className="overflow-x-clip">
        {/* Hero — the client's own window, kept plain. */}
        <section className="relative isolate flex min-h-svh flex-col justify-center overflow-hidden pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10 opacity-50"
          />
          <div
            aria-hidden
            className="orlon-landing-grid pointer-events-none absolute inset-0 -z-10 opacity-60"
          />

          <div className="relative z-10 mx-auto grid w-full max-w-[1200px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_STANDARD }}
              className="min-w-0 lg:col-span-5"
            >
              <p className="flex items-center gap-3.5">
                <Image
                  src="/orlon-code-icon.png"
                  alt=""
                  width={64}
                  height={64}
                  unoptimized
                  className="size-11 shrink-0 sm:size-12"
                />
                <span className="text-[16px] font-medium tracking-[0.14em] text-white uppercase sm:text-[18px]">
                  Orlon Code
                </span>
              </p>

              <h1 className="mt-5 text-[38px] leading-[1.04] font-semibold tracking-[-0.045em] text-white text-balance sm:text-[50px] lg:text-[56px]">
                A coding client for your own machine.
              </h1>
              <p className="mt-5 max-w-[30rem] text-[16px] leading-[1.6] text-white/70 text-pretty sm:text-[17px]">
                A desktop coding client for your own projects: open a repo, keep
                the files local, and work the code next to the models.
              </p>
              <div className="mt-7">
                <DownloadSplitButton />
              </div>
            </motion.div>

            <motion.div
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.15, ease: EASE_STANDARD }}
              className="min-w-0 lg:col-span-7"
            >
              <CodeWindow />
            </motion.div>
          </div>
        </section>

        {/* Features — one card per capability, plain and legible. */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-24"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <p className="text-sm font-medium text-white/55">Features</p>
            <h2 className="mt-4 max-w-3xl text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-white text-balance sm:text-[40px] lg:text-[48px]">
              Everything a session needs, in one window.
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/65">
              Models, tools, agents, and permissions. Set them once, then work
              without wiring editors together or hosting anything.
            </p>

            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <li
                  key={title}
                  className="rounded-xl border border-white/[0.09] bg-white/[0.025] p-5 sm:p-6"
                >
                  <Icon
                    aria-hidden
                    className="size-5 text-white/75"
                    strokeWidth={1.7}
                  />
                  <h3 className="mt-4 text-[15px] font-medium text-white">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    {body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Download — the release's one action, repeated on its own screen. */}
        <section
          id="download"
          className="scroll-mt-20 border-t border-white/[0.07] py-20 sm:py-24"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
              <div className="min-w-0 lg:col-span-5">
                <p className="text-sm font-medium text-white/55">Download</p>
                <h2 className="mt-4 text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-white text-balance sm:text-[40px]">
                  Run it on your desktop.
                </h2>
                <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">
                  A 64-bit Windows installer and a Linux AppImage, both the same
                  release. Point it at a repo and start a session.
                </p>
                <div className="mt-7">
                  <DownloadSplitButton />
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="rounded-xl border border-white/[0.09] bg-white/[0.025] p-5 sm:p-6">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-white/55 uppercase">
                    Before you start
                  </p>
                  <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/65">
                    <li className="flex gap-3">
                      <span aria-hidden className="text-white/35">
                        ·
                      </span>
                      A project folder you can read and write, or a fresh one.
                    </li>
                    <li className="flex gap-3">
                      <span aria-hidden className="text-white/35">
                        ·
                      </span>
                      A model provider key, or Orlon Auto with a signed-in
                      account.
                    </li>
                    <li className="flex gap-3">
                      <span aria-hidden className="text-white/35">
                        ·
                      </span>
                      Git installed if you want diffs and snapshots to line up
                      with your branches.
                    </li>
                  </ul>
                  <p className="mt-5 border-t border-white/[0.07] pt-4 text-sm text-white/55">
                    Windows 64-bit and Linux x86_64. No macOS build yet.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Close — back to the workspace. */}
        <section className="relative isolate overflow-hidden border-t border-white/[0.07] py-20 sm:py-28">
          <div
            aria-hidden
            className="orlon-starfield pointer-events-none absolute inset-0 -z-10 opacity-70"
          />
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <h2 className="max-w-3xl text-[30px] leading-[1.06] font-semibold tracking-[-0.04em] text-white text-balance sm:text-[44px] lg:text-[56px]">
              Orlon Code, and the rest of Orlon.
            </h2>
            <div className="mt-8 flex flex-wrap gap-3">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
              <a
                href="/"
                className="ease-standard group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
              >
                Open Orlon
                <ArrowUpRight className="size-4" strokeWidth={2} />
              </a>
              <a
                href="/home"
                className="ease-standard inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-white/85 transition-[background-color,border-color,color] duration-(--duration-hover) hover:border-white/25 hover:bg-white/[0.1] hover:text-white active:scale-[0.98]"
              >
                About Orlon
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
