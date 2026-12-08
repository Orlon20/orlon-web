"use client"

import { cn } from "@/lib/utils"
import { useState } from "react"

export function AppLogo({
  name,
  logo,
  size = "md",
}: {
  name: string
  logo: string | null
  size?: "sm" | "md" | "lg"
}) {
  const [broken, setBroken] = useState(false)
  const dims =
    size === "sm"
      ? "size-5 rounded-md text-[10px]"
      : size === "lg"
        ? "size-10 rounded-xl text-sm"
        : "size-8 rounded-lg text-xs"

  if (!logo || broken) {
    return (
      <span
        aria-hidden
        className={cn(
          "bg-accent text-foreground/85 grid shrink-0 place-items-center font-semibold uppercase ring-1 ring-inset ring-white/10",
          dims
        )}
      >
        {name.slice(0, 1) || "A"}
      </span>
    )
  }

  return (
    <span
      className={cn(
        "bg-background/80 grid shrink-0 place-items-center overflow-hidden border border-(--edge) p-1.5",
        size === "sm" && "p-0.5",
        dims
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- external Composio app icon */}
      <img
        src={logo}
        alt=""
        className="size-full object-contain"
        onError={() => setBroken(true)}
      />
    </span>
  )
}
