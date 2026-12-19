/**
 * Helpers for one-shot model calls made by the server (prompt improver,
 * Discover's AI exposure estimate): pick a quick model from the catalog and
 * read the reply text out of an AI SDK data stream.
 */
import type { ModelConfig } from "@/lib/models/types"

/** A fast, free, non-reasoning model; falls back to another accessible non-reasoning model. */
export function pickQuickModel(models: ModelConfig[]): string | null {
  const usable = models.filter((m) => m.accessible !== false)
  const free = usable
    .filter((m) => m.free && !m.reasoning)
    .sort((a, b) => Number(a.speed !== "Fast") - Number(b.speed !== "Fast"))
  if (free[0]) return free[0].id
  return usable.find((m) => !m.reasoning)?.id ?? usable[0]?.id ?? null
}

/** Collects the text parts of an AI SDK data stream. */
export async function readStreamText(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ""
  const decoder = new TextDecoder()
  let buffer = ""
  let text = ""
  let failed = false

  const handleLine = (line: string) => {
    if (line.startsWith("0:")) {
      try {
        text += JSON.parse(line.slice(2))
      } catch {
        // Ignore malformed parts.
      }
    } else if (line.startsWith("3:")) {
      failed = true
    }
  }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    lines.forEach(handleLine)
  }
  handleLine(buffer)

  return failed ? "" : text
}

