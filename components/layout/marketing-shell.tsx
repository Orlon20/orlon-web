import { OrlonIcon } from "@/components/icons/orlon"
import { ArrowUpRight } from "lucide-react"

/**
 * The marketing shell: the header and footer of every page that is the site
 * rather than the app.
 *
 * It is deliberately not the app shell. A marketing page needs the full page
 * scroll, its own rhythm and no sidebar; the app keeps the chat pinned to the
 * viewport. The 404 uses this shell too, so a wrong address still looks like
 * Orlon rather than like a broken chat.
 *
 * Links into the app are plain anchors because the two are separate trees
 * under the root layout; a client-side transition between them cannot be
 * reconciled, so a normal document load is what makes them land correctly.
 */
export function MarketingShell({
  children,
  brand = false,
}: {
  children: React.ReactNode
  /** Force Orlon's own black regardless of the theme this device chose. */
  brand?: boolean
}) {
  return (
    <div
      className={[
        // `w-full` matters for the 404: it renders as a root page, which sits
        // inside the app's flex wrapper, and without it the shell shrinks to
        // its content instead of filling the window.
        "bg-background text-foreground flex min-h-dvh w-full flex-col",
        // `.amoled` sets the theme's variables on this element, so everything
        // inside it uses Orlon's black even if the visitor's app theme is
        // Porcelain. The variables cascade; nothing else is needed.
        brand ? "amoled" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <a
        href="#site-main"
        className="bg-foreground text-background focus-visible:ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-(--z-skip) focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to content
      </a>

      <header className="border-border/40 bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-(--z-nav) border-b backdrop-blur">
        {/* Three equal columns, so the middle sits on the true centre of the
            page: `justify-between` only centres it when both sides happen to
            be the same width, and a 26px mark against a 192px action group
            pushed it 83px off centre. */}
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:grid sm:grid-cols-[1fr_auto_1fr] md:px-8">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the site and the app are separate trees under the root layout, so this must be a full load */}
          <a
            href="/"
            aria-label="Orlon"
            className="focus-visible:ring-ring flex w-fit items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          >
            <OrlonIcon className="text-foreground size-4 shrink-0" />
          </a>
          <nav
            aria-label="Sections"
            className="text-muted-foreground hidden items-center justify-center gap-7 text-[13px] sm:flex"
          >
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- site and app are separate trees; this must be a full load */}
            <a className="hover:text-foreground focus-visible:ring-ring rounded-full px-2 py-1 -mx-1 outline-none transition-colors focus-visible:ring-[3px]" href="/">
              Chat
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- site and app are separate trees; this must be a full load */}
            <a className="hover:text-foreground focus-visible:ring-ring rounded-full px-2 py-1 -mx-1 outline-none transition-colors focus-visible:ring-[3px]" href="/?tool=image">
              Create
            </a>
            <a className="hover:text-foreground focus-visible:ring-ring rounded-full px-2 py-1 -mx-1 outline-none transition-colors focus-visible:ring-[3px]" href="/upgrade">
              Plans
            </a>
          </nav>
          <div className="flex items-center justify-end gap-2">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- site and app are separate trees; this must be a full load */}
            <a
              href="/?signin=login"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring hidden rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-[3px] sm:inline-flex"
            >
              Sign in
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- site and app are separate trees; this must be a full load */}
            <a
              href="/"
              className="bg-foreground text-background hover:bg-foreground/90 focus-visible:ring-ring group inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-[3px]"
            >
              Open Orlon Chat
              <ArrowUpRight
                aria-hidden
                className="ease-standard size-3.5 transition-transform duration-(--duration-hover) group-hover:-translate-y-px group-hover:translate-x-px"
                strokeWidth={1.8}
              />
            </a>
          </div>
        </div>
      </header>

      <main id="site-main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-border/40 border-t">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 md:px-8 md:py-12">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- site and app are separate trees; this must be a full load */}
              <a
                href="/"
                aria-label="Orlon"
                className="focus-visible:ring-ring flex w-fit items-center gap-2 rounded-md outline-none focus-visible:ring-[3px]"
              >
                <OrlonIcon className="text-foreground/80 h-4 w-auto" />
              </a>
              <p className="text-muted-foreground/60 mt-3 max-w-[24ch] text-[11px] leading-[1.7]">
                Software for research, writing, code, and creative work.
              </p>
            </div>

            <nav aria-label="Product" className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs font-medium">
                Product
              </p>
              {[
                ["Orlon Chat", "/"],
                ["Orlon Code", "/code"],
                ["3D Creator", "/create/3d"],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring w-fit rounded-sm px-1 py-0.5 -mx-1 text-[13px] transition-colors outline-none focus-visible:ring-[3px]"
                >
                  {label}
                </a>
              ))}
            </nav>

            <nav aria-label="Company" className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs font-medium">
                Company
              </p>
              {[
                ["Plans", "/upgrade"],
                ["Community gallery", "/create/community"],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -mx-1 w-fit rounded-sm px-1 py-0.5 text-[13px] transition-colors outline-none focus-visible:ring-[3px]"
                >
                  {label}
                </a>
              ))}
            </nav>

            <nav aria-label="Legal" className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs font-medium">
                Legal
              </p>
              {[
                ["Terms", "/terms"],
                ["Privacy", "/privacy"],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -mx-1 w-fit rounded-sm px-1 py-0.5 text-[13px] transition-colors outline-none focus-visible:ring-[3px]"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>

          <div className="border-border/30 mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t pt-5">
            <span className="text-muted-foreground/50 flex items-center gap-2 text-[11px]">
              <OrlonIcon className="text-muted-foreground/40 h-2.5 w-auto" />
              © 2026 Orlon
            </span>
            <span className="text-muted-foreground/40 text-[11px]">
              Made for the curious.
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
