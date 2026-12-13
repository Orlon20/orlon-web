"use client"

import { OrlonIcon, OrlonWordmark } from "@/components/icons/orlon"
import { cn } from "@/lib/utils"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

const FOOTER_LINK =
  "ease-standard inline-flex min-h-11 items-center py-1.5 text-[13.5px] text-white/64 transition-colors duration-(--duration-hover) outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 max-sm:py-2 [@media(hover:hover)_and_(pointer:fine)]:min-h-6"
const FOOTER_HEADING = "text-xs font-medium text-white/80"

export type SiteAnchor = { href: string; label: string }

/** The corporate header shared by the marketing pages (/landing). `anchors` are the page's own. */
export function SiteHeader({
  anchors,
  hideMobileChatAction = false,
}: {
  anchors: SiteAnchor[]
  hideMobileChatAction?: boolean
}) {
  const [mobileMenu, setMobileMenu] = useState(false)
  const header = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!mobileMenu) return
    const desktop = window.matchMedia("(min-width: 48rem)")
    const onResize = () => { if (desktop.matches) setMobileMenu(false) }
    const onOutsidePress = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setMobileMenu(false)
    }
    desktop.addEventListener("change", onResize)
    document.addEventListener("pointerdown", onOutsidePress)
    return () => {
      desktop.removeEventListener("change", onResize)
      document.removeEventListener("pointerdown", onOutsidePress)
    }
  }, [mobileMenu])

  return (
    <>
      {/* The marketing pages are long reads with a tabbed header; a keyboard
          reader should not have to tab through the nav to reach the page.
          Every other shell (app, reading, marketing) carries this link. */}
      <a
        href="#main-content"
        className="sr-only z-(--z-skip) rounded-md bg-white px-3 py-2 text-sm font-medium text-black focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        Skip to content
      </a>
      <header
        ref={header}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMobileMenu(false)
        }}
        onKeyDown={(event) => {
          if (mobileMenu && event.key === "Escape") {
            event.preventDefault()
            setMobileMenu(false)
            toggle.current?.focus()
          }
        }}
        className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#08080a]/95 backdrop-blur-sm"
      >
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-3 px-4 sm:h-[60px] sm:gap-6 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr]">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
        <a
          href="/"
          aria-label="Orlon Technologies"
          className="flex w-fit shrink-0 items-center gap-2 rounded-lg py-1 outline-none transition-opacity duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-white/50 sm:gap-2.5"
        >
          <OrlonIcon className="h-[15px] w-auto text-white sm:h-[17px]" />
          <OrlonWordmark className="h-[9.5px] w-auto text-white/95 sm:h-[10.5px]" />
        </a>

        <nav
          aria-label="Primary"
          className="hidden items-center justify-center gap-1 text-sm md:flex"
        >
          {anchors.map((anchor) => (
            <a
              key={anchor.href}
              href={anchor.href}
              className="ease-standard rounded-full px-3.5 py-1 font-medium text-white/68 transition-[background-color,color] duration-150 outline-none hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {anchor.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-2.5">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
          <a
            href="/"
            className={cn(
              "ease-standard group h-8 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.07] px-3.5 text-[13px] font-medium whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[background-color,border-color,transform] duration-150 outline-none hover:border-white/[0.24] hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.97] pointer-coarse:min-h-11",
              hideMobileChatAction ? "hidden md:inline-flex" : "inline-flex"
            )}
          >
            Open Orlon
            <ArrowUpRight
              aria-hidden
              className="ease-standard size-3.5 text-white/75 transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-white"
              strokeWidth={2}
            />
          </a>
          <button
            type="button"
            ref={toggle}
            onClick={() => setMobileMenu((v) => !v)}
            aria-label={mobileMenu ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenu}
            aria-controls={menuId}
            className="grid size-11 place-items-center rounded-lg text-white/90 outline-none hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/60 md:hidden"
          >
            {mobileMenu ? (
              <X className="size-4" strokeWidth={1.8} />
            ) : (
              <Menu className="size-4" strokeWidth={1.8} />
            )}
          </button>
        </div>
      </div>

          <div
            id={menuId}
            hidden={!mobileMenu}
            className="absolute inset-x-0 top-full border-b border-white/[0.08] bg-black/95 backdrop-blur-xl md:hidden"
          >
            <nav
              aria-label="Mobile navigation"
              className="mx-auto flex w-full max-w-[1200px] flex-col gap-1 px-5 py-3 text-sm"
            >
              {anchors.map((anchor) => (
                <a
                  key={anchor.href}
                  href={anchor.href}
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2.5 text-white/90 outline-none hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  {anchor.label}
                </a>
              ))}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
              <a
                href="/"
                className="mt-2 rounded-lg bg-white px-3 py-2.5 text-center font-medium text-black outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                Open Orlon Chat
              </a>
            </nav>
          </div>
      </header>
    </>
  )
}

/** The corporate footer, with every path absolute so both pages can share it. */
export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-[#08080a]">
      <div className="mx-auto w-full max-w-[1200px] px-5 pt-12 pb-8 sm:px-8 sm:pt-16 sm:pb-10">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-y-10 lg:grid-cols-12 lg:gap-x-10">
          <div className="col-span-2 lg:col-span-6">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- separate shell trees */}
            <a
              href="/"
              aria-label="Orlon Technologies"
              className="inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <OrlonIcon className="h-5 w-auto text-white" />
              <OrlonWordmark className="h-3 w-auto text-white" />
            </a>
          </div>

          <nav aria-label="Products" className="lg:col-span-2">
            <p className={FOOTER_HEADING}>Products</p>
            <ul className="mt-2 space-y-1">
              <li>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" className={FOOTER_LINK}>
                  Orlon Chat
                </a>
              </li>
              <li>
                <a href="/landing#orlon-code" className={FOOTER_LINK}>
                  Orlon Code
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label="Resources" className="lg:col-span-2">
            <p className={FOOTER_HEADING}>Resources</p>
            <ul className="mt-2 space-y-1">
              <li>
                <a href="/landing" className={FOOTER_LINK}>
                  Downloads
                </a>
              </li>
              <li>
                <a href="/upgrade" className={FOOTER_LINK}>
                  Plans
                </a>
              </li>
              <li>
                <a href="/landing#orlon-chat" className={FOOTER_LINK}>
                  Android app
                </a>
              </li>
              <li>
                <a href="/landing#orlon-code" className={FOOTER_LINK}>
                  Releases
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
