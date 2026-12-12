import { OrlonIcon, OrlonWordmark } from "@/components/icons/orlon"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

/**
 * The reading shell for pages that are not the app: legal documents and other
 * public text. It carries Orlon's mark and wordmark, and the theme and accent
 * this device chose (applied before the first paint by the root layout).
 *
 * Links that leave this group are plain anchors on purpose. The app shell and
 * this reading shell are different trees under the root layout, so a
 * client-side transition between them has nothing to reconcile and the router
 * shows an error page. A normal document load is what makes "Open Orlon" land
 * on the chat. Terms and Privacy stay `Link`s because they share this shell.
 */
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <a
        href="#public-main"
        className="bg-foreground text-background focus-visible:ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-(--z-skip) focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to content
      </a>

      <header className="border-border/60 bg-background/80 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-(--z-nav) border-b backdrop-blur print:hidden">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-6 px-5 py-3.5 md:px-8">
            {/* A plain anchor on purpose: the app shell is a different tree
                under the root layout, so a client-side transition between them
                cannot reconcile and the router shows an error page. A full
                page load is what makes this land on the chat. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            aria-label="Orlon home"
            className="focus-visible:ring-ring flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          >
            <OrlonIcon className="text-foreground size-4 shrink-0" />
            <OrlonWordmark className="text-foreground h-[12px] w-auto shrink-0" />
          </a>
            {/* A plain anchor on purpose: the app shell is a different tree
                under the root layout, so a client-side transition between them
                cannot reconcile and the router shows an error page. A full
                page load is what makes this land on the chat. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground focus-visible:ring-ring group inline-flex items-center gap-1 rounded-full border border-border/60 px-3 py-1.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-[3px]"
          >
            Open Orlon Chat
            <ArrowUpRight
              aria-hidden
              className="ease-standard size-3.5 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
              strokeWidth={1.8}
            />
          </a>
        </div>
      </header>

      <main
        id="public-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-5 pt-10 pb-24 outline-none md:px-8 md:pt-14 print:max-w-none print:px-0 print:pt-0 print:pb-0"
      >
        {children}
      </main>

      <footer className="border-border/50 border-t print:hidden">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 md:px-8">
          <span className="text-muted-foreground flex items-center gap-2 text-[11px]">
            <OrlonIcon className="text-muted-foreground/70 h-3 w-auto" />
            © 2026 Orlon
          </span>
          <nav
            aria-label="Legal and site links"
            className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px]"
          >
            <Link
              className="focus-visible:ring-ring rounded-sm px-1 py-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-[3px]"
              href="/terms"
            >
              Terms
            </Link>
            <Link
              className="focus-visible:ring-ring rounded-sm px-1 py-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-[3px]"
              href="/privacy"
            >
              Privacy
            </Link>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full load into the app shell */}
            <a className="focus-visible:ring-ring rounded-sm px-1 py-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-[3px]" href="/">
              Open Orlon Chat
            </a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
