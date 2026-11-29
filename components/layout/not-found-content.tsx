import { OrlonIcon } from "@/components/icons/orlon"
import { Compass, SquarePen } from "lucide-react"
import Link from "next/link"

export function NotFoundContent() {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Orlon home"
          className="text-foreground/85 hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-2 rounded-lg p-1.5 transition-colors outline-none focus-visible:ring-2"
        >
          <OrlonIcon className="h-[18px] w-auto" />
          <span className="text-sm font-medium tracking-tight">Orlon</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="border-border/65 bg-card/70 w-full max-w-md rounded-2xl border p-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-sm">
          <div className="mx-auto mb-5 flex items-center justify-center gap-2">
            <span className="bg-accent text-foreground border-border/50 grid size-10 place-items-center rounded-xl border">
              <OrlonIcon className="h-[15px] w-auto" />
            </span>
          </div>

          <span className="bg-muted text-muted-foreground inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wider uppercase tabular-nums">
            Error 404
          </span>

          <h1 className="text-foreground mt-3 text-2xl font-semibold tracking-tight">
            Page not found
          </h1>

          <p className="text-muted-foreground mx-auto mt-2 max-w-[34ch] text-sm leading-relaxed">
            This address doesn&apos;t exist or may have moved. Jump back into
            your workspace below.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/"
              className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-opacity outline-none hover:opacity-90 focus-visible:ring-[3px]"
            >
              <SquarePen className="size-4" strokeWidth={1.9} />
              New chat
            </Link>
            <Link
              href="/discover"
              className="border-border/70 bg-background text-foreground hover:bg-accent focus-visible:ring-ring inline-flex h-9 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]"
            >
              <Compass className="size-4" strokeWidth={1.8} />
              Discover
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
