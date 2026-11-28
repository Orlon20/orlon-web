/** Reject path segments that could escape the fixed console API. */
export function adminPath(segments: string[]): string | null {
  if (segments.length === 0 || segments.length > 8) return null
  if (
    segments.some(
      (part) =>
        part === "." || part === ".." || !/^[A-Za-z0-9_.-]{1,128}$/.test(part)
    )
  ) {
    return null
  }
  return `/${segments.join("/")}`
}
