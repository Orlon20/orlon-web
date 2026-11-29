"use client"

import { OrlonIcon, OrlonWordmark } from "@/components/icons/orlon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EASE_STANDARD } from "@/lib/motion"
import { SUPPORT_EMAIL } from "@/lib/legal"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  ChevronDown,
  Download,
  Menu,
  X,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState, type ReactNode } from "react"

const WINDOWS_EXE_URL = "/api/orlon/code-download/orlon-code-win-x64.exe"
const LINUX_APPIMAGE_URL =
  "/api/orlon/code-download/orlon-code-linux-x86_64.AppImage"

function Reveal({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0.92, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.45, ease: EASE_STANDARD }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

function DownloadCodeDropdown({
  variant = "secondary",
  align = "start",
  className,
}: {
  variant?: "primary" | "secondary"
  align?: "start" | "center" | "end"
  className?: string
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "ease-standard inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium transition-[background-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.98]",
            variant === "primary"
              ? "bg-white text-black hover:bg-white/90"
              : "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm hover:bg-white/[0.16]",
            className
          )}
        >
          <Download className="size-4" strokeWidth={1.8} />
          Download Orlon Code
          <ChevronDown className="size-3.5 opacity-75" strokeWidth={2} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        sideOffset={8}
        className="w-64 rounded-2xl border-white/14 bg-[#141416]/95 p-1.5 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      >
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-xl px-3.5 py-2.5 focus:bg-white/[0.09] focus:text-white"
        >
          <a
            href={WINDOWS_EXE_URL}
            download
            className="flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-[13px] font-medium text-white">Windows</p>
              <p className="text-[11px] text-white/60">
                64-bit installer (.exe · x64)
              </p>
            </div>
            <Download className="size-3.5 text-white/70" strokeWidth={1.8} />
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-xl px-3.5 py-2.5 focus:bg-white/[0.09] focus:text-white"
        >
          <a
            href={LINUX_APPIMAGE_URL}
            download
            className="flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-[13px] font-medium text-white">Linux</p>
              <p className="text-[11px] text-white/60">AppImage (x86_64)</p>
            </div>
            <Download className="size-3.5 text-white/70" strokeWidth={1.8} />
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const FOOTER_LINK =
  "text-sm text-white/70 transition-colors duration-(--duration-hover) hover:text-white"
const FOOTER_HEADING = "text-sm font-medium text-white"

/**
 * One product in the portfolio.
 *
 * Data rather than markup so another product is one entry here: the row layout,
 * the column grid and the alignment are written once. `mark` carries the
 * artwork because each product has its own: Orlon has a mark and a wordmark,
 * Orlon Code has a square icon and sets its name in type.
 */
type Product = {
  id: string
  name: string
  mark: ReactNode
  /** One sentence, short enough to stay on a single line at desktop width. */
  description: string
  /** The surfaces or platforms, set small. */
  detail: string
  action: ReactNode
}

const PRODUCTS: Product[] = [
  {
    id: "orlon",
    name: "Orlon",
    mark: (
      <>
        <OrlonIcon className="h-8 w-auto shrink-0 text-white" />
        <OrlonWordmark className="h-[14px] w-auto shrink-0 text-white" />
      </>
    ),
    description: "An AI workspace to think, search, and create.",
    detail: "Chat · Discover · Create",
    action: (
      // eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees
      <a
        href="/"
        className="ease-standard group inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
      >
        Open Orlon
        <ArrowUpRight className="size-4" strokeWidth={2} />
      </a>
    ),
  },
  {
    id: "orlon-code",
    name: "Orlon Code",
    mark: (
      <>
        <OrlonIcon className="h-8 w-auto shrink-0 text-white" />
        {/* The same wordmark as Orlon, so the two products read as one family.
            "Code" is set in the same face at the wordmark's cap height rather
            than drawn, because there is no Code wordmark artwork. */}
        <span className="flex items-baseline gap-1.5">
          <OrlonWordmark className="h-[14px] w-auto shrink-0 text-white" />
          <span
            aria-hidden
            className="text-[13px] leading-none font-medium tracking-[0.02em] text-white/70"
          >
            Code
          </span>
        </span>
      </>
    ),
    description: "A desktop coding client for your own projects.",
    detail: "Windows · Linux",
    action: <DownloadCodeDropdown />,
  },
]

/**
 * One row of the portfolio: name, what it is, and the way in.
 *
 * The three columns are aligned on the same grid for every product, and the
 * row has a fixed vertical rhythm, so adding a product adds a row that lines up
 * with the others instead of shifting them.
 */
function ProductRow({ product }: { product: Product }) {
  return (
    <div
      id={product.id}
      className="grid scroll-mt-20 gap-5 border-b border-white/[0.09] py-8 sm:py-10 lg:grid-cols-12 lg:items-center lg:gap-10"
    >
      <div className="flex items-center gap-3.5 lg:col-span-4">
        <h3 className="sr-only">{product.name}</h3>
        {product.mark}
      </div>
      <div className="lg:col-span-5">
        <p className="text-[17px] leading-snug text-white text-pretty sm:text-lg">
          {product.description}
        </p>
        <p className="mt-1.5 text-sm text-white/70">{product.detail}</p>
      </div>
      <div className="flex items-center lg:col-span-3 lg:justify-end">
        {product.action}
      </div>
    </div>
  )
}

export function LandingView() {
  const [mobileMenu, setMobileMenu] = useState(false)
  const reduce = useReducedMotion()

  return (
    <div className="min-h-dvh w-full bg-black text-white selection:bg-white selection:text-black">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
      >
        Skip to content
      </a>

      {/* Corporate Navigation */}
      <header className="sticky top-0 z-40 bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-6 px-5 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr]">
          <a
            href="/home"
            aria-label="Orlon Technologies"
            className="flex w-fit items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <OrlonIcon className="h-[18px] w-auto text-white" />
            <OrlonWordmark className="h-[11px] w-auto text-white" />
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center justify-center gap-8 text-[13.5px] text-white/70 md:flex"
          >
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ease-standard inline-flex items-center gap-1 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:text-white data-[state=open]:text-white"
                >
                  Products
                  <ChevronDown
                    className="size-3.5 opacity-75 transition-transform duration-(--duration-hover) in-data-[state=open]:rotate-180"
                    strokeWidth={2}
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="center"
                sideOffset={14}
                className="w-[300px] rounded-2xl border-white/12 bg-[#0c0c0e]/95 p-2 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl"
              >
                <DropdownMenuItem
                  asChild
                  className="cursor-pointer rounded-xl px-3 py-3 focus:bg-white/[0.08] focus:text-white"
                >
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                  <a href="/" className="flex items-start justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-white">
                        Orlon
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-white/65">
                        Chat, Discover, and Create
                      </span>
                    </span>
                    <ArrowUpRight
                      className="mt-0.5 size-4 shrink-0 text-white/50"
                      strokeWidth={1.8}
                    />
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="cursor-pointer rounded-xl px-3 py-3 focus:bg-white/[0.08] data-[state=open]:bg-white/[0.08] [&>svg:last-child]:text-white/50">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-white">
                        Orlon Code
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-white/65">
                        Desktop coding client
                      </span>
                    </span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    sideOffset={10}
                    className="w-60 rounded-2xl border-white/12 bg-[#0c0c0e]/95 p-2 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl"
                  >
                    <DropdownMenuItem
                      asChild
                      className="cursor-pointer rounded-xl px-3 py-3 focus:bg-white/[0.08] focus:text-white"
                    >
                      <a
                        href={WINDOWS_EXE_URL}
                        download
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-white">
                            Windows
                          </span>
                          <span className="mt-0.5 block text-xs text-white/65">
                            64-bit installer (.exe)
                          </span>
                        </span>
                        <Download
                          className="size-4 shrink-0 text-white/50"
                          strokeWidth={1.8}
                        />
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      asChild
                      className="cursor-pointer rounded-xl px-3 py-3 focus:bg-white/[0.08] focus:text-white"
                    >
                      <a
                        href={LINUX_APPIMAGE_URL}
                        download
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-white">
                            Linux
                          </span>
                          <span className="mt-0.5 block text-xs text-white/65">
                            AppImage (x86_64)
                          </span>
                        </span>
                        <Download
                          className="size-4 shrink-0 text-white/50"
                          strokeWidth={1.8}
                        />
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>

            <a
              href="#company"
              className="ease-standard transition-colors duration-(--duration-hover) hover:text-white"
            >
              Company
            </a>
            <a
              href="#mission"
              className="ease-standard transition-colors duration-(--duration-hover) hover:text-white"
            >
              Mission
            </a>
          </nav>

          <div className="flex items-center justify-end gap-2.5">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
            <a
              href="/"
              className="ease-standard group inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13.5px] font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
            >
              Open Orlon
              <ArrowUpRight
                aria-hidden
                className="ease-standard size-3.5 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                strokeWidth={2}
              />
            </a>
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label={mobileMenu ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenu}
              className="grid size-9 place-items-center rounded-full bg-white/[0.1] text-white/90 md:hidden"
            >
              {mobileMenu ? (
                <X className="size-4" strokeWidth={1.8} />
              ) : (
                <Menu className="size-4" strokeWidth={1.8} />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenu && (
            <motion.div
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={reduce ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: EASE_STANDARD }}
              className="overflow-hidden bg-black/95 backdrop-blur-xl md:hidden"
            >
              <nav
                aria-label="Mobile navigation"
                className="flex flex-col gap-1 px-5 py-4 text-sm"
              >
                <a
                  href="#company"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2.5 text-white/90 hover:bg-white/[0.06]"
                >
                  Company
                </a>
                <a
                  href="#mission"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2.5 text-white/90 hover:bg-white/[0.06]"
                >
                  Mission
                </a>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                <a
                  href="/"
                  className="mt-2 rounded-lg bg-white px-3 py-2.5 text-center font-medium text-black"
                >
                  Open Orlon
                </a>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="landing-main" className="overflow-x-clip">
        {/* Hero — Planetary horizon integrated into hero background right beneath the CTAs */}
        <section className="relative isolate overflow-hidden pt-14 pb-32 sm:pt-18 sm:pb-44 lg:pt-20 lg:pb-52">
          {/* Background planetary curvature */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-[-2%] left-1/2 -z-10 aspect-[16/8.5] w-[155vw] max-w-[1720px] -translate-x-1/2 select-none sm:bottom-[-6%] sm:w-[132vw] lg:bottom-[-12%] lg:w-[118vw]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- bespoke orbital horizon artwork */}
            <img
              src="/landing/hero-horizon.jpg"
              alt=""
              fetchPriority="high"
              className="size-full object-cover object-[center_40%] opacity-95"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black via-black/15 to-black" />
            <div className="absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-black to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-black via-black/70 to-transparent" />
            <div className="absolute inset-y-0 left-0 w-[16%] bg-gradient-to-r from-black to-transparent" />
            <div className="absolute inset-y-0 right-0 w-[16%] bg-gradient-to-l from-black to-transparent" />
          </div>

          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_STANDARD }}
              className="mx-auto max-w-4xl text-center"
            >
              <h1 className="text-[42px] leading-[1.02] font-semibold tracking-[-0.04em] text-white text-balance sm:text-[64px] lg:text-[80px]">
                One place. Every possibility.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-[17px] leading-[1.55] text-white/75 text-pretty sm:text-[19px]">
                Building technology that expands what people can accomplish.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
                <a
                  href="/"
                  className="ease-standard group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-black transition-[background-color,transform] duration-(--duration-hover) hover:bg-white/90 active:scale-[0.98]"
                >
                  Open Orlon
                  <ArrowUpRight className="size-4" strokeWidth={2} />
                </a>
                <DownloadCodeDropdown align="center" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Company — one statement, set large */}
        <section id="company" className="scroll-mt-20 pt-20 pb-16 sm:pt-28 sm:pb-24">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <Reveal>
              <p className="text-sm font-medium text-white/55">Company</p>
              {/* Two lines, left aligned, set large. The second line is a
                  neutral grey rather than a dimmed white, so it stays legible
                  against pure black (about 9:1) while still receding. */}
              <h2 className="mt-6 text-[40px] leading-[1.02] font-semibold tracking-[-0.04em] text-balance sm:text-6xl lg:text-[76px]">
                <span className="block text-white">Great tools.</span>
                <span className="block text-[#a8a8ad]">Built for humanity.</span>
              </h2>
            </Reveal>
          </div>
        </section>

        {/* Products — portfolio */}
        <section id="products" className="scroll-mt-20 pb-16 sm:pb-24">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <Reveal>
              <p className="pb-5 text-sm font-medium text-white/55">Products</p>
            </Reveal>

            <div className="border-t border-white/[0.09]">
              {PRODUCTS.map((product) => (
                <Reveal key={product.id}>
                  <ProductRow product={product} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Closing — ambition and exploration.
            The horizon is anchored to the bottom of this section and fades to
            black at both ends, so it meets the footer as a gradient rather than
            a cut edge. Its height is bounded so it can never extend past the
            section and sit under the footer. */}
        <section
          id="mission"
          className="relative isolate scroll-mt-20 overflow-hidden pt-16 pb-28 sm:pt-24 sm:pb-44 lg:pb-56"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 mx-auto h-[75%] max-h-[520px] w-[160vw] max-w-[1700px] select-none sm:h-[80%] sm:w-[130vw]"
            style={{
              maskImage:
                "linear-gradient(to bottom, transparent 0%, #000 45%, #000 62%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to bottom, transparent 0%, #000 45%, #000 62%, transparent 100%)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- shared horizon artwork */}
            <img
              src="/landing/hero-horizon.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover object-[center_35%] opacity-70"
            />
          </div>
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <Reveal>
              <h2 className="max-w-3xl text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-white text-balance sm:text-5xl lg:text-6xl">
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
            </Reveal>
          </div>
        </section>
      </main>

      {/* Corporate Footer */}
      <footer className="border-t border-white/[0.07] bg-black">
        <div className="mx-auto w-full max-w-[1200px] px-5 pt-12 pb-8 sm:px-8 sm:pt-16 sm:pb-10">
          {/* Two columns on a phone, so the four link groups sit as a block
              instead of a long single stack; the brand line spans the full
              width above them. At desktop it is one twelve-column grid, which
              is what keeps the headings on a shared baseline. */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-y-10 lg:grid-cols-12 lg:gap-x-10">
            <div className="col-span-2 lg:col-span-4">
              <a
                href="/home"
                aria-label="Orlon Technologies"
                className="inline-flex items-center gap-2.5"
              >
                <OrlonIcon className="h-5 w-auto text-white" />
                <OrlonWordmark className="h-3 w-auto text-white" />
              </a>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">
                Orlon Technologies. Great tools, built for humanity.
              </p>
              <p className="mt-4 text-sm">
                <a href={`mailto:${SUPPORT_EMAIL}`} className={FOOTER_LINK}>
                  {SUPPORT_EMAIL}
                </a>
              </p>
            </div>

            <nav aria-label="Products" className="lg:col-span-2">
              <p className={FOOTER_HEADING}>Products</p>
              <ul className="mt-4 space-y-3">
                <li>
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a href="/" className={FOOTER_LINK}>
                    Orlon
                  </a>
                </li>
                <li>
                  <a href="#orlon-code" className={FOOTER_LINK}>
                    Orlon Code
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Company" className="lg:col-span-2">
              <p className={FOOTER_HEADING}>Company</p>
              <ul className="mt-4 space-y-3">
                <li>
                  <a href="#company" className={FOOTER_LINK}>
                    About
                  </a>
                </li>
                <li>
                  <a href="#mission" className={FOOTER_LINK}>
                    Mission
                  </a>
                </li>
                <li>
                  <a href="/upgrade" className={FOOTER_LINK}>
                    Plans
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Resources" className="lg:col-span-2">
              <p className={FOOTER_HEADING}>Resources</p>
              <ul className="mt-4 space-y-3">
                <li>
                  <a href={WINDOWS_EXE_URL} download className={FOOTER_LINK}>
                    Windows
                  </a>
                </li>
                <li>
                  <a href={LINUX_APPIMAGE_URL} download className={FOOTER_LINK}>
                    Linux
                  </a>
                </li>
                <li>
                  <a href="/discover" className={FOOTER_LINK}>
                    Discover
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Legal" className="lg:col-span-2">
              <p className={FOOTER_HEADING}>Legal</p>
              <ul className="mt-4 space-y-3">
                <li>
                  <a href="/privacy" className={FOOTER_LINK}>
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="/terms" className={FOOTER_LINK}>
                    Terms of Service
                  </a>
                </li>
              </ul>
            </nav>
          </div>

          <div className="mt-10 border-t border-white/[0.07] pt-5 sm:mt-12 sm:pt-6">
            <p className="text-sm text-white/55">
              © 2026 Orlon Technologies. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
