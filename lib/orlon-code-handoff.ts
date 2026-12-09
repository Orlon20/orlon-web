import { toast } from "@/components/ui/toast"

// Windows passes deep links on the command line (32,767 chars); URL encoding
// can roughly triple code, so 8,000 source chars keeps every platform safe.
const MAX_HANDOFF_CHARS = 8000

export type OrlonCodeHandoffInput = {
  prompt?: string
  code?: string
  language?: string
  title?: string
}

/** Format code or an assistant reply into a bounded prompt for Orlon Code. */
export function buildOrlonCodePrompt(input: OrlonCodeHandoffInput): string {
  const code = input.code?.trim()
  if (code) {
    const lang = input.language?.trim() || ""
    const heading = input.title?.trim()
      ? `Use this ${input.title.trim()} snippet in the current project:`
      : "Use this snippet in the current project:"
    const fenced = `\`\`\`${lang}\n${code}\n\`\`\``
    const combined = `${heading}\n\n${fenced}`
    if (combined.length <= MAX_HANDOFF_CHARS) return combined
    const allowance = Math.max(200, MAX_HANDOFF_CHARS - heading.length - lang.length - 20)
    return `${heading}\n\n\`\`\`${lang}\n${code.slice(0, allowance)}\n\`\`\``
  }

  const text = input.prompt?.trim() || ""
  if (!text) return ""
  const prefix = "Continue this task in the current codebase:\n\n"
  const body =
    text.length > MAX_HANDOFF_CHARS - prefix.length
      ? `${text.slice(0, MAX_HANDOFF_CHARS - prefix.length - 1)}…`
      : text
  return `${prefix}${body}`
}

export function orlonCodeHandoffUrl(input: OrlonCodeHandoffInput): string {
  const prompt = buildOrlonCodePrompt(input)
  return `orlon-code://new-session?prompt=${encodeURIComponent(prompt)}`
}

export function openInOrlonCode(input: OrlonCodeHandoffInput) {
  const prompt = buildOrlonCodePrompt(input)
  if (!prompt || typeof window === "undefined") return

  const link = document.createElement("a")
  link.href = `orlon-code://new-session?prompt=${encodeURIComponent(prompt)}`
  link.rel = "noopener"
  document.body.appendChild(link)
  link.click()
  link.remove()

  toast({
    title: "Opening in Orlon Code",
    description: "Need the desktop app? Download it from the Orlon Code page.",
    button: {
      label: "Get Orlon Code",
      onClick: () => window.open("/download#orlon-code", "_blank", "noopener"),
    },
    status: "info",
  })
}
