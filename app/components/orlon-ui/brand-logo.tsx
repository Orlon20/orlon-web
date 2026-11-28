"use client"

import { cn } from "@/lib/utils"
import { useState } from "react"

function hostOf(url: string | null): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null
    return parsed.hostname.toLowerCase().replace(/^www\./, "") || null
  } catch {
    return null
  }
}

function markOf(name: string) {
  const parts = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  const letters =
    parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : (parts[0]?.[0] ?? "?")
  return letters.toUpperCase()
}

/**
 * A real site icon when its domain has one; a quiet monogram otherwise.
 * A failed fetch removes the image before it can render as a broken box.
 */
export function BrandLogo({
  name,
  url,
  className,
}: {
  name: string
  url?: string | null
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const host = hostOf(url ?? null)
  return (
    <span
      aria-hidden
      className={cn(
        "bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg text-[11px] font-medium",
        className
      )}
    >
      {host && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- same-origin proxy, sized by the box
        <img
          src={`/api/orlon/site-logo?domain=${encodeURIComponent(host)}`}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-contain p-1"
          onError={() => setFailed(true)}
        />
      ) : (
        markOf(name)
      )}
    </span>
  )
}
