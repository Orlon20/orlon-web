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
import { ArrowUpRight, ChevronDown, Download, Menu, X } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState } from "react"

const WINDOWS_EXE_URL = "/api/orlon/code-download/orlon-code-win-x64.exe"
const LINUX_APPIMAGE_URL =
  "/api/orlon/code-download/orlon-code-linux-x86_64.AppImage"

const FOOTER_LINK =
  "inline-flex min-h-11 items-center text-sm text-white/70 transition-colors duration-(--duration-hover) hover:text-white"
const FOOTER_HEADING = "text-sm font-medium text-white"

export type SiteAnchor = { href: string; label: string }

/** The corporate header shared by /home and /code. `anchors` are the page's own. */
export function SiteHeader({ anchors }: { anchors: SiteAnchor[] }) {
  const [mobileMenu, setMobileMenu] = useState(false)
  const reduce = useReducedMotion()

  return (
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

          {anchors.map((anchor) => (
            <a
              key={anchor.href}
              href={anchor.href}
              className="ease-standard transition-colors duration-(--duration-hover) hover:text-white"
            >
              {anchor.label}
            </a>
          ))}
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
              {anchors.map((anchor) => (
                <a
                  key={anchor.href}
                  href={anchor.href}
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2.5 text-white/90 hover:bg-white/[0.06]"
                >
                  {anchor.label}
                </a>
              ))}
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
  )
}

/** The corporate footer, with every path absolute so both pages can share it. */
export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-black">
      <div className="mx-auto w-full max-w-[1200px] px-5 pt-12 pb-8 sm:px-8 sm:pt-16 sm:pb-10">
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
            <ul className="mt-2 space-y-1">
              <li>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" className={FOOTER_LINK}>
                  Orlon
                </a>
              </li>
              <li>
                <a href="/home#orlon-chat" className={FOOTER_LINK}>
                  Orlon Chat
                </a>
              </li>
              <li>
                <a href="/code" className={FOOTER_LINK}>
                  Orlon Code
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label="Company" className="lg:col-span-2">
            <p className={FOOTER_HEADING}>Company</p>
            <ul className="mt-2 space-y-1">
              <li>
                <a href="/home#company" className={FOOTER_LINK}>
                  About
                </a>
              </li>
              <li>
                <a href="/home#mission" className={FOOTER_LINK}>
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
            <ul className="mt-2 space-y-1">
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
              <li>
                <a href="/home#announcements" className={FOOTER_LINK}>
                  Announcements
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label="Legal" className="lg:col-span-2">
            <p className={FOOTER_HEADING}>Legal</p>
            <ul className="mt-2 space-y-1">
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
  )
}
