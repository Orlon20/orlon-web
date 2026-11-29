/**
 * Orlon Code's builds and the platform the visitor is reading on.
 *
 * One source for the release page, the split download button and the
 * "Download Orlon Code" dialog, so all three name the same files.
 */
export type CodePlatform = "windows" | "linux"

export type CodeBuild = {
  id: CodePlatform
  label: string
  format: string
  filename: string
  href: string
  installHint: string
}

export const CODE_BUILDS: CodeBuild[] = [
  {
    id: "windows",
    label: "Windows",
    format: "64-bit installer (.exe)",
    filename: "orlon-code-win-x64.exe",
    href:
      process.env.NEXT_PUBLIC_ORLON_CODE_WINDOWS_URL ||
      "/api/orlon/code-download/orlon-code-win-x64.exe",
    installHint: "Run the downloaded .exe installer to set up Orlon Code.",
  },
  {
    id: "linux",
    label: "Linux",
    format: "AppImage (x86_64)",
    filename: "orlon-code-linux-x86_64.AppImage",
    href:
      process.env.NEXT_PUBLIC_ORLON_CODE_LINUX_URL ||
      "/api/orlon/code-download/orlon-code-linux-x86_64.AppImage",
    installHint:
      "chmod +x ./orlon-code-linux-x86_64.AppImage && ./orlon-code-linux-x86_64.AppImage",
  },
]

export type CodeReleaseMetadata = {
  version: string | null
  releaseNotes?: string
  publishedAt?: string
  windows?: { filename: string; size: number }
  linux?: { filename: string; size: number }
}

export function formatReleaseSize(bytes: number | undefined): string | null {
  if (!bytes || bytes <= 0) return null
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function formatReleaseDate(iso: string | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

/**
 * The desktop platform whose build fits, or null for a phone, a tablet, a Mac
 * or anything we cannot tell apart. Runs in the browser only.
 */
export function desktopPlatform(): CodePlatform | null {
  const identity = `${navigator.platform} ${navigator.userAgent}`
  if (
    /android|iphone|ipad|ipod/i.test(identity) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return null
  if (/windows|win32|win64/i.test(identity)) return "windows"
  if (/linux/i.test(identity) && !/aarch64|arm64|armv\d|cros/i.test(identity))
    return "linux"
  return null
}
