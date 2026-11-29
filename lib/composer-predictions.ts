const STARTERS = [
  "Help me write a concise email",
  "Can you help me make a step-by-step plan?",
  "Write a professional response",
  "Explain this in plain language with an example",
  "Summarize this into key takeaways",
  "Compare the pros and cons",
  "Give me three practical examples",
  "Create a checklist for",
  "Find reliable sources about",
  "Review this code for potential issues",
  "Turn this into an actionable plan",
  "Brainstorm a few ideas for",
]

const ENDINGS = [
  " in plain language",
  " with a practical example",
  " with links to primary sources",
  " into a step-by-step guide",
  " as a short checklist",
  " and explain the trade-offs",
  " and highlight the key takeaways",
]

/** An optional suffix for text the person is actively typing. */
export function composerPrediction(value: string) {
  if (value.length < 6 || value.length > 320 || /[\n`]|https?:\/\/|^\s/.test(value)) return null

  const query = value.toLowerCase()
  const starter = STARTERS.find((text) =>
    query.length < text.length && text.toLowerCase().startsWith(query)
  )
  if (starter) return starter.slice(value.length)

  for (const text of ENDINGS) {
    for (let length = text.length - 1; length >= 6; length--) {
      if (query.endsWith(text.slice(0, length))) return text.slice(length)
    }
  }
  return null
}
