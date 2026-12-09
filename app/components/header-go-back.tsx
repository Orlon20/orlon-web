import { ArrowLeft } from "@phosphor-icons/react"
import Link from "next/link"

export function HeaderGoBack({ href = "/" }: { href?: string }) {
  return (
    <header className="p-4">
      <Link
        href={href}
        prefetch
        className="text-foreground hover:bg-muted focus-visible:ring-ring inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 py-1 outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
      >
        <ArrowLeft className="text-foreground size-5" />
        <span className="font-base ml-2 hidden text-sm sm:inline-block">
          Back to Chat
        </span>
      </Link>
    </header>
  )
}
