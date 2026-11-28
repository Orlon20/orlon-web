/**
 * Read-aloud text preparation. The visible answer is Markdown with citation
 * numbers, code and structured JSON; none of that should be spoken.
 */
export function speechText(markdown: string): string {
  return (
    markdown
      .replace(/```[\s\S]*?(?:```|$)/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      // Citation markers are navigation, not prose.
      .replace(/\[\d{1,2}\]/g, " ")
      .replace(/^ {0,3}#{1,6}\s+/gm, "")
      .replace(/^ {0,3}[-*+]\s+/gm, "")
      .replace(/^ {0,3}\d+\.\s+/gm, "")
      .replace(/^ {0,3}>\s?/gm, "")
      .replace(/[*_~|]/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  )
}

/**
 * Split at sentence boundaries so a long answer does not become one silent
 * utterance in Chromium and each server request stays under its limit.
 */
export function speechChunks(text: string, max = 1200): string[] {
  const clean = text.replace(/\s+/g, " ").trim()
  if (!clean) return []
  const sentences = clean.match(/[^.!?]+[.!?]+(?:["')\]]+)?|[^.!?]+$/g) ?? [
    clean,
  ]
  const chunks: string[] = []
  let current = ""
  const push = () => {
    if (current.trim()) chunks.push(current.trim())
    current = ""
  }
  for (const sentence of sentences) {
    const part = sentence.trim()
    if (!part) continue
    if (part.length > max) {
      // A very long sentence: split on commas/spaces rather than truncate.
      push()
      let rest = part
      while (rest.length > max) {
        let cut = rest.lastIndexOf(", ", max)
        if (cut < max / 2) cut = rest.lastIndexOf(" ", max)
        if (cut < max / 2) cut = max
        chunks.push(rest.slice(0, cut + 1).trim())
        rest = rest.slice(cut + 1).trim()
      }
      current = rest
      continue
    }
    if (`${current} ${part}`.trim().length > max) push()
    current = `${current} ${part}`.trim()
  }
  push()
  return chunks
}

export function browserSpeechAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  )
}
