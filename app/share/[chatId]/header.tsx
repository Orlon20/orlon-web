import { OrlonIcon } from "@/components/icons/orlon"
import { APP_NAME } from "@/lib/config"
import Link from "next/link"
import React from "react"

export function Header() {
  return (
    <header className="h-app-header fixed top-0 right-0 left-0 z-(--z-nav)">
      {/* A fade, not a blurred-and-masked panel. A backdrop filter under a
          mask on a fixed element is the same combination that corrupts tiles on
          Android Chromium, and the background here was opaque anyway, so the
          blur never showed. A plain gradient paints once. */}
      <div className="h-app-header top-app-header pointer-events-none absolute left-0 z-(--z-nav) mx-auto w-full bg-linear-to-b from-background to-transparent lg:hidden"></div>
      <div className="bg-background relative mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:bg-transparent lg:px-8">
        <Link
          href="/"
          className="focus-visible:ring-ring inline-flex items-center gap-1 rounded-md px-1 py-0.5 -mx-1 text-xl font-medium tracking-tight outline-none focus-visible:ring-[3px]"
        >
          <OrlonIcon className="h-4 w-auto" />
          {APP_NAME}
        </Link>
      </div>
    </header>
  )
}
