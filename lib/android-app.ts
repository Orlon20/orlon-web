/**
 * The Orlon Chat Android app, served from public/downloads.
 *
 * Built from ~/orlon-android (package org.orlon.chat). When a new APK is
 * copied into public/downloads, update the version and size here; a test
 * checks the size against the file so the page never shows a stale number.
 */
export const ANDROID_APP = {
  name: "Orlon for Android",
  packageId: "org.orlon.chat",
  version: "1.0.5",
  href: "/downloads/orlon.apk",
  filename: "orlon.apk",
  sizeBytes: 47043,
} as const

export function formatSmallSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export type VisitorDevice =
  | "android"
  | "ios"
  | "windows"
  | "linux"
  | "mac"
  | "other"

/** The visitor's device family, for picking a recommended download. Browser only. */
export function visitorDevice(): VisitorDevice {
  const identity = `${navigator.platform} ${navigator.userAgent}`
  if (/android/i.test(identity)) return "android"
  if (
    /iphone|ipad|ipod/i.test(identity) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return "ios"
  if (/windows|win32|win64/i.test(identity)) return "windows"
  if (/mac/i.test(identity)) return "mac"
  if (/linux/i.test(identity) && !/aarch64|arm64|armv\d|cros/i.test(identity))
    return "linux"
  return "other"
}
