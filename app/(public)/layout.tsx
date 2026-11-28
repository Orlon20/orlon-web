import Link from "next/link"

const NAV = [
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
] as const

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <a
        href="#public-main"
        className="bg-foreground text-background focus-visible:ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to content
      </a>

      <header className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5 md:px-6">
        <Link
          href="/"
          className="focus-visible:ring-ring rounded-md text-[15px] font-semibold tracking-tight outline-none focus-visible:ring-[3px]"
          aria-label="Orlon home"
        >
          Orlon
        </Link>
        <nav
          aria-label="Public pages"
          className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hover:text-foreground focus-visible:ring-ring rounded-md transition-colors outline-none focus-visible:ring-[3px]"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/"
            className="text-foreground hover:bg-accent focus-visible:ring-ring border-border/60 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]"
          >
            Open Orlon
          </Link>
        </nav>
      </header>

      <main
        id="public-main"
        className="mx-auto w-full max-w-3xl flex-1 px-5 pt-8 pb-20 md:px-6 md:pt-12"
      >
        {children}
      </main>

      <footer className="border-border/50 border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 text-xs md:px-6">
          <span>© 2026 Orlon</span>
          <nav
            aria-label="Legal and site links"
            className="flex flex-wrap gap-4"
          >
            <Link
              className="hover:text-foreground transition-colors"
              href="/terms"
            >
              Terms
            </Link>
            <Link
              className="hover:text-foreground transition-colors"
              href="/privacy"
            >
              Privacy
            </Link>
            <Link
              className="hover:text-foreground transition-colors"
              href="/contact"
            >
              Contact
            </Link>
            <Link className="hover:text-foreground transition-colors" href="/">
              Open Orlon
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
