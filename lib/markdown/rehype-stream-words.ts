/**
 * While a reply streams, wrap each word of prose in `<span class="orlon-word">`
 * so newly arrived words can fade in. React keeps earlier spans by position,
 * so only the words that just arrived mount and animate. Code, math and
 * links' inner structure are left alone. Used only on the block that is
 * still streaming; finished blocks render plain text.
 */
type HastNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
}

const SKIP = new Set(["code", "pre", "kbd", "math", "svg", "script", "style"])

function isMath(node: HastNode) {
  const cls = node.properties?.className
  const list = Array.isArray(cls) ? cls : typeof cls === "string" ? [cls] : []
  return list.some((c) => String(c).startsWith("katex"))
}

// A chunk of the stream often lands many words at once. A short, repeating
// delay by position turns that into a left-to-right sweep instead of a blink.
const STAGGER_MS = 14
const STAGGER_SPAN = 32

export function splitWords(text: string, counter = { n: 0 }): HastNode[] {
  return text
    .split(/(\s+)/)
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\s+$/.test(part)
        ? { type: "text", value: part }
        : {
            type: "element",
            tagName: "span",
            properties: {
              className: ["orlon-word"],
              style: `animation-delay:${(counter.n++ % STAGGER_SPAN) * STAGGER_MS}ms`,
            },
            children: [{ type: "text", value: part }],
          }
    )
}

function walk(node: HastNode, counter: { n: number }) {
  if (!node.children) return
  const next: HastNode[] = []
  for (const child of node.children) {
    if (child.type === "text" && child.value && node.type !== "root") {
      next.push(...splitWords(child.value, counter))
      continue
    }
    if (child.type === "element" && (SKIP.has(child.tagName ?? "") || isMath(child))) {
      next.push(child)
      continue
    }
    walk(child, counter)
    next.push(child)
  }
  node.children = next
}

export function rehypeStreamWords() {
  return (tree: HastNode) => walk(tree, { n: 0 })
}
