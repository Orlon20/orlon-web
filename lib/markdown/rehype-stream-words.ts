/**
 * While a reply streams, wrap each word of prose in `<span class="orlon-word">`
 * so newly arrived words can fade in. React keeps earlier spans by position,
 * so only the words that just arrived mount and animate. Code, math and
 * links' inner structure are left alone. Used only on the block that is
 * still streaming; finished blocks render plain text. Words arrive in order
 * and at an even pace (lib/chat/steady-text.ts), so none needs a delay.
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

export function splitWords(text: string): HastNode[] {
  return text
    .split(/(\s+)/)
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\s+$/.test(part)
        ? { type: "text", value: part }
        : {
            type: "element",
            tagName: "span",
            properties: { className: ["orlon-word"] },
            children: [{ type: "text", value: part }],
          }
    )
}

/**
 * Only the newest words need a span. Older ones in the same block go back to
 * plain text, a group at a time, so a long paragraph stays cheap to redraw.
 */
const GROUP = 64

const wordsIn = (text: string) => text.match(/\S+/g)?.length ?? 0

function countWords(node: HastNode): number {
  if (node.type === "text") return wordsIn(node.value ?? "")
  if (SKIP.has(node.tagName ?? "") || isMath(node)) return 0
  return (node.children ?? []).reduce((n, child) => n + countWords(child), 0)
}

/** Splits text where its `count`-th word ends. */
function afterWords(text: string, count: number): [string, string] {
  const words = /\S+/g
  let end = 0
  for (let n = 0; n < count && words.exec(text); n++) end = words.lastIndex
  return [text.slice(0, end), text.slice(end)]
}

function walk(node: HastNode, settled: { left: number }) {
  if (!node.children) return
  const next: HastNode[] = []
  for (const child of node.children) {
    if (child.type === "text" && child.value && node.type !== "root") {
      const here = Math.min(settled.left, wordsIn(child.value))
      settled.left -= here
      const [old, fresh] = afterWords(child.value, here)
      if (old) next.push({ type: "text", value: old })
      next.push(...splitWords(fresh))
      continue
    }
    if (child.type === "element" && (SKIP.has(child.tagName ?? "") || isMath(child))) {
      next.push(child)
      continue
    }
    walk(child, settled)
    next.push(child)
  }
  node.children = next
}

export function rehypeStreamWords() {
  return (tree: HastNode) => {
    const groups = Math.floor(countWords(tree) / GROUP) - 1
    walk(tree, { left: Math.max(0, groups) * GROUP })
  }
}
