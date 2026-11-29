"use client"

import type { CodeReleaseMetadata } from "@/lib/code-platform"
import { useEffect, useState } from "react"

let cachedRelease: CodeReleaseMetadata | null = null
let inflight: Promise<CodeReleaseMetadata | null> | null = null

function fetchCodeRelease(): Promise<CodeReleaseMetadata | null> {
  if (cachedRelease) return Promise.resolve(cachedRelease)
  if (inflight) return inflight
  inflight = fetch("/api/orlon/code-release", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((data: CodeReleaseMetadata | null) => {
      if (data) cachedRelease = data
      return data
    })
    .catch(() => null)
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** Shares one `/api/orlon/code-release` request across all landing page entry points. */
export function useCodeRelease(enabled = true): CodeReleaseMetadata | null {
  const [release, setRelease] = useState<CodeReleaseMetadata | null>(
    () => cachedRelease
  )

  useEffect(() => {
    if (!enabled || cachedRelease) return
    let active = true
    fetchCodeRelease().then((data) => {
      if (active && data) setRelease(data)
    })
    return () => {
      active = false
    }
  }, [enabled])

  return release
}
