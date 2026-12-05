import { OrlonIcon } from "@/components/icons/orlon"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

export function NotFoundContent() {
  return (
    <div className="bg-background text-foreground relative isolate flex min-h-dvh w-full flex-col overflow-hidden">
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 py-16">
        <div className="flex w-full max-w-sm flex-col items-center text-center">
          <Link
            href="/"
            aria-label="Orlon home"
            className="focus-visible:ring-ring relative block h-[min(34vh,260px)] w-[min(86vw,340px)] rounded-2xl outline-none focus-visible:ring-2"
          >
            <div className="grid h-full w-full place-items-center">
              <OrlonIcon className="text-foreground h-[72%] w-auto" />
            </div>
          </Link>

          <p className="text-muted-foreground mt-6 font-mono text-xs tracking-widest tabular-nums">
            404
          </p>

          <h1 className="mt-3 text-balance text-[26px] leading-tight font-semibold tracking-tight">
            This page isn&apos;t here
          </h1>

          <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">
            The address may be wrong, or the page moved. Start somewhere else.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/"
              className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex h-9 items-center gap-1.5 rounded-lg pr-3 pl-4 text-sm font-medium transition-opacity outline-none hover:opacity-90 focus-visible:ring-[3px]"
            >
              New chat
              <ArrowUpRight className="size-4" strokeWidth={1.9} />
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
