export type MessageSource = {
  id?: string
  url: string
  title?: string
}

/** Only http(s) links become clickable. Relative and unsafe model URLs stay text. */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value)
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password
    ) {
      return null
    }
    return url.href
  } catch {
    return null
  }
}

/**
 * A dollar followed by a complete amount and punctuation/whitespace is currency,
 * not inline math: "$5 and $10", "$1,299.99", "about $20 million". Expressions
 * such as "$2+2$" and "$x+1$" remain math. Code spans and fences are untouched.
 */
export function protectCurrency(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part
      return part.replace(
        /(^|[^\\$])\$(?=\d(?:[\d,]*\d)?(?:\.\d+)?(?=$|[\s,.!?;:]))/g,
        "$1\\$"
      )
    })
    .join("")
}

/**
 * Models write display math several ways. remark-math only treats "$$" on its
 * own lines as a display block, so "$$x$$" on one line, "\[x\]" and "\(x\)"
 * are rewritten to the forms it renders properly. Code is untouched.
 */
export function normalizeMath(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part
      return part
        .replace(
          /\\\[([\s\S]+?)\\\]/g,
          (_, tex: string) => `\n$$\n${tex.trim()}\n$$\n`
        )
        .replace(/\\\((.+?)\\\)/g, (_, tex: string) => `$${tex.trim()}$`)
        .replace(
          /^([ \t]*)\$\$(?!\s*$)(.+?)\$\$[ \t]*$/gm,
          (_, indent: string, tex: string) =>
            `${indent}$$\n${indent}${tex.trim()}\n${indent}$$`
        )
    })
    .join("")
}

/** Citation numbers can only point at sources the backend actually supplied. */
export function linkCitations(
  markdown: string,
  sources: readonly MessageSource[]
): string {
  if (!sources.length) return markdown
  const links = sources.map((source) => safeExternalUrl(source.url))
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part
      return part.replace(
        // Straight after a word ("revenue[1]") and in adjacent groups
        // ("[1][2]"), which models write often. A number that continues an
        // ordinary link label ("[a][1]") is left alone, as are existing
        // links and footnote definitions ("(", ":").
        /(?<![\\])\[(\d{1,2})\](?![(:])/g,
        (whole, number: string, offset: number, text: string) => {
          const before = text.slice(0, offset)
          if (before.endsWith("]") && !/\[\d{1,2}\]$/.test(before)) {
            return whole
          }
          const sourceIndex = Number(number) - 1
          const url = links[sourceIndex]
          if (!url) return whole
          const title = sources[sourceIndex].title
            ?.replace(/["\\\r\n]+/g, " ")
            .slice(0, 160)
          return `[${number}](${url}${title ? ` \"${title}\"` : ""})`
        }
      )
    })
    .join("")
}

function lastUnclosedMath(markdown: string): number {
  const withoutCode = markdown.replace(
    /```[\s\S]*?(?:```|$)|`[^`\n]*`/g,
    (code) => " ".repeat(code.length)
  )
  const display = /(^|[^\\])\$\$/g
  let displayMatch: RegExpExecArray | null
  let displayStart = -1
  while ((displayMatch = display.exec(withoutCode))) {
    const at = displayMatch.index + displayMatch[1].length
    displayStart = displayStart < 0 ? at : -1
  }
  if (displayStart >= 0) return displayStart

  const bracketAt = withoutCode.lastIndexOf("\\[")
  if (bracketAt >= 0 && withoutCode.indexOf("\\]", bracketAt + 2) < 0)
    return bracketAt

  const parenAt = withoutCode.lastIndexOf("\\(")
  if (parenAt >= 0 && withoutCode.indexOf("\\)", parenAt + 2) < 0)
    return parenAt

  // Single-dollar inline math is hidden only after its opening delimiter.
  // Currency was escaped above, and display math has already been handled.
  let open = -1
  for (let i = 0; i < withoutCode.length; i++) {
    if (withoutCode[i] !== "$" || withoutCode[i - 1] === "\\") continue
    if (withoutCode[i - 1] === "$" || withoutCode[i + 1] === "$") continue
    open = open < 0 ? i : -1
  }
  return open
}

/**
 * During streaming, completed content renders immediately. Only an unfinished
 * math expression is held back, so raw TeX never flashes and settles into a
 * different layout when its closing delimiter arrives.
 */
/**
 * Models write citations in several house styles: 【1】, 【source 1】,
 * 【1†L3-L5】, [source 1], [Source 2]. They all become [n], which the
 * sources list then links. Code is never touched.
 */
export function normalizeCitations(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part
      return part
        .replace(/【\s*(?:sources?\s*)?(\d{1,2})(?:†[^】]*)?\s*】/gi, "[$1]")
        .replace(/\[\s*sources?\s+(\d{1,2})\s*\]/gi, "[$1]")
    })
    .join("")
}

export function prepareMarkdown(
  markdown: string,
  sources: readonly MessageSource[] = [],
  streaming = false
): string {
  const prepared = linkCitations(
    protectCurrency(normalizeMath(normalizeCitations(markdown))),
    sources
  )
  if (!streaming) return prepared
  const incompleteMath = lastUnclosedMath(prepared)
  return stabilizeStreamingTail(
    incompleteMath >= 0 ? prepared.slice(0, incompleteMath) : prepared
  )
}

/**
 * While a reply streams, its last line is often half-written markdown. This
 * makes that tail render the way it will look once finished, instead of
 * flashing raw syntax: unfinished emphasis is closed early ("**bo" shows as
 * bold), markers with nothing after them are held back, and structures that
 * would briefly render as something else (a heading's "##", a setext "-",
 * a table before its divider, a link before its URL) wait a moment. Only the
 * tail changes; finished content and code are never touched, and nothing is
 * delayed once complete.
 */
export function stabilizeStreamingTail(markdown: string): string {
  // Inside an open code fence: only tidy the fence itself.
  const fences = [...markdown.matchAll(/^ {0,3}(`{3,}|~{3,})/gm)]
  if (fences.length % 2 === 1) {
    const open = fences[fences.length - 1]
    const lineEnd = markdown.indexOf("\n", open.index)
    // "```ty" while the language is still arriving: hold the whole fence.
    if (lineEnd < 0) return markdown.slice(0, open.index).trimEnd()
    // A closing fence that has only partly arrived ("`" or "``").
    return markdown.replace(/\n {0,3}`{1,2}$/, "\n")
  }

  const cut = markdown.lastIndexOf("\n") + 1
  const head = markdown.slice(0, cut)
  let line = markdown.slice(cut)

  // A heading's hashes before its space, a lone list marker, or "-"/"="
  // under a paragraph (which would flash it into a setext heading).
  if (/^ {0,3}(#{1,6}\s*|[-*+]|\d{1,9}[.)]|[-=_*\s]{1,2})$/.test(line))
    return head.replace(/\n$/, "")

  // Tables appear once their divider row is complete, then row by row.
  const paragraph = markdown.slice(markdown.lastIndexOf("\n\n") + 2)
  const rows = paragraph.split("\n")
  if (rows.length && rows.every((r) => r.trimStart().startsWith("|"))) {
    const divider = rows.findIndex((r) =>
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(r)
    )
    const before = markdown.slice(0, markdown.length - paragraph.length)
    if (divider < 0 || divider === rows.length - 1)
      return divider < 0 ? before.trimEnd() : markdown
    if (!line.trimEnd().endsWith("|")) return head.replace(/\n$/, "")
    return markdown
  }

  // Links and images: show nothing of "[text" or "[text](ur" until done.
  const link = line.search(/!?\[[^\]\n]*(\]\([^)\s]*)?$/)
  if (link >= 0 && !/^\[\d{1,2}\]$/.test(line.slice(link)))
    line = line.slice(0, link)

  // Emphasis and inline code. Markers at the very end mean nothing until
  // the next character arrives, so they wait; then whatever is still open
  // is closed, so the text already shows the way it will finish.
  line = line.replace(/[*~`]+$/, "")
  if ((line.match(/`/g) || []).length % 2 === 1) return `${head}${line}\``
  const plain = line.replace(/`[^`]*`/g, "")
  const singles = plain.replace(/\*\*/g, "").replace(/^\s*\*\s/, "")
  if ((singles.match(/\*/g) || []).length % 2 === 1) line += "*"
  if ((plain.match(/\*\*/g) || []).length % 2 === 1) line += "**"
  if ((plain.match(/~~/g) || []).length % 2 === 1) line += "~~"
  return head + line
}
