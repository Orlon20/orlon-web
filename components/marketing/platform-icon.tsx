"use client"

import type { CodePlatform } from "@/lib/code-platform"
import { WindowsLogo } from "@phosphor-icons/react"

function LinuxTuxOutline({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Head & body */}
      <path d="M12 2.75c-2.3 0-3.75 1.55-3.75 4.05 0 1.25-.45 2.3-1.25 3.45-1.15 1.65-1.75 3.4-1.75 5.25 0 2.05 1.25 3.65 3.15 4.25" />
      <path d="M12 2.75c2.3 0 3.75 1.55 3.75 4.05 0 1.25.45 2.3 1.25 3.45 1.15 1.65 1.75 3.4 1.75 5.25 0 2.05-1.25 3.65-3.15 4.25" />
      {/* Belly */}
      <path d="M9.1 11.4c-.7 1.25-1.05 2.6-.95 4.05.12 1.8 1.55 3.2 3.85 3.2s3.73-1.4 3.85-3.2c.1-1.45-.25-2.8-.95-4.05" />
      {/* Eyes */}
      <circle cx="10.45" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="13.55" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
      {/* Beak */}
      <path d="M10.45 8.35c.95.65 2.15.65 3.1 0-.4.95-.95 1.35-1.55 1.35s-1.15-.4-1.55-1.35Z" />
      {/* Feet */}
      <path d="M7.2 20.5c1.15.55 2.6.55 3.75 0" />
      <path d="M13.05 20.5c1.15.55 2.6.55 3.75 0" />
    </svg>
  )
}

export function PlatformIcon({
  platform,
  className = "size-4",
}: {
  platform: CodePlatform
  className?: string
}) {
  if (platform === "windows") {
    return <WindowsLogo aria-hidden className={className} weight="regular" />
  }
  return <LinuxTuxOutline className={className} />
}
