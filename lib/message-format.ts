import { parseSpec } from "./orlon-ui/schema"

export type MessageSource = {
  id?: string
  url: string
  title?: string
}

export const WRITING_FENCE_LANGS = new Set(["text", "txt", "markdown", "md", "writing"])

/** Fence languages Orlon renders as native UI pieces instead of code. */
const UI_FENCE_LANGS =
  "orlon-ui|orlon_ui|orlonui|orlon-images|orlon_images|orlon-3d|orlon_3d|adaptive-ui|adaptive_ui|intelligent-ui|intelligent_ui|smart-ui|smart_ui|interactive-ui|interactive_ui|adaptive"

const fenceMarkers = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)/gm
const closesFence = (marker: RegExpMatchArray, fence: RegExpMatchArray) =>
  marker[1].startsWith(fence[1]) && !marker[2].trim()

const inlineUiFence = new RegExp(
  "^(.*?)[ \\t]*(`{3,}[ \\t]*(?:" + UI_FENCE_LANGS + ")(?![\\w-]))[ \\t]*(.*)$",
  "i"
)

/**
 * A fence only counts when it starts its own line. Models often write one
 * mid-sentence ("here is the flow: ```orlon-ui"), and markdown then treats the
 * fence as plain text: the payload leaks as a paragraph, and the closing fence
 * opens a language-less block that swallows the rest of the reply into code.
 * Move such a fence onto its own line, and any payload sharing its line below
 * it, so the block parses as the piece it was meant to be.
 */
export function normalizeInlineUiFences(markdown: string): string {
  if (!markdown.includes("```")) return markdown
  const out: string[] = []
  let fence: string | undefined
  for (const line of markdown.split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (fence) {
      // Inside a fence nothing is rewritten; only its closing marker counts.
      if (marker && marker[1].startsWith(fence) && !line.slice(marker[0].length).trim())
        fence = undefined
      out.push(line)
      continue
    }
    if (marker) {
      fence = marker[1]
      out.push(line)
      continue
    }
    const found = inlineUiFence.exec(line)
    // A code span that merely mentions the language ("` ```orlon-ui `") keeps
    // its inline meaning: it starts or ends with a backtick.
    if (!found || !found[1].trim() || found[1].trimEnd().endsWith("`")) {
      out.push(line)
      continue
    }
    const [, before, opener, payload] = found
    const close = /(`{3,})\s*$/.exec(payload)
    const body = close ? payload.slice(0, close.index).trim() : payload.trim()
    out.push(before.trimEnd(), opener.trimEnd())
    if (body) out.push(body)
    // A fence that also closed on this line leaves nothing open.
    if (close) out.push(close[1])
    else fence = /^(`{3,})/.exec(opener)?.[1] ?? "```"
  }
  return out.join("\n")
}

/** Give a Writing card a longer outer fence when its example reuses the same delimiter. */
function normalizeWritingFences(markdown: string): string {
  let outer: RegExpMatchArray | undefined
  let inner: RegExpMatchArray | undefined
  let writing = false
  let width = 0
  const edits: { at: number; from: string; to: string }[] = []
  const widen = (marker: RegExpMatchArray) => {
    if (marker[1].length >= width) return
    edits.push({
      at: marker.index! + marker[0].indexOf(marker[1]),
      from: marker[1],
      to: marker[1][0].repeat(width),
    })
  }

  for (const marker of markdown.matchAll(fenceMarkers)) {
    if (!outer) {
      outer = marker
      width = marker[1].length
      writing = WRITING_FENCE_LANGS.has(marker[2].trim().split(/\s+/, 1)[0].toLowerCase())
    } else if (inner) {
      if (closesFence(marker, inner)) {
        if (marker[1][0] === outer[1][0]) width = Math.max(width, marker[1].length + 1)
        inner = undefined
      }
    } else if (closesFence(marker, outer)) {
      if (width > outer[1].length) {
        widen(outer)
        widen(marker)
      }
      outer = undefined
    } else if (writing && marker[2].trim()) {
      inner = marker
      if (marker[1][0] === outer[1][0]) width = Math.max(width, marker[1].length + 1)
    }
  }
  if (outer && width > outer[1].length) widen(outer)
  if (!edits.length) return markdown
  const parts: string[] = []
  let start = 0
  for (const { at, from, to } of edits) {
    parts.push(markdown.slice(start, at), to)
    start = at + from.length
  }
  return parts.join("") + markdown.slice(start)
}

/** Keep text formatting and streaming math detection out of literal code. */
function mapOutsideCode(
  markdown: string,
  text: (value: string) => string,
  code = (value: string) => value
): string {
  // Preserve the existing treatment of code spans and fences inside containers.
  const inline = (value: string) => value
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, index) => index % 2 ? code(part) : text(part)).join("")
  let start = 0
  let open: RegExpMatchArray | undefined
  const parts: string[] = []
  for (const marker of markdown.matchAll(fenceMarkers)) {
    if (!open) {
      parts.push(inline(markdown.slice(start, marker.index)))
      start = marker.index!
      open = marker
    } else if (closesFence(marker, open)) {
      const end = marker.index! + marker[0].length
      parts.push(code(markdown.slice(start, end)))
      start = end
      open = undefined
    }
  }
  parts.push(open ? code(markdown.slice(start)) : inline(markdown.slice(start)))
  return parts.join("")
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
  return mapOutsideCode(markdown, (part) => {
    return part.replace(
      /(^|[^\\$])\$(?=\d(?:[\d,]*\d)?(?:\.\d+)?(?:[kKmMbBtT](?=$|[\s,.!?;:/\-–—)\]"'*_]))?(?=$|[\s,.!?;:)–—\]"'*_]|\/(?=[$A-Za-z\s])|-(?=[$\s])|\+(?=$|[\s,.!?;:)–—\]"'*_])))/g,
      "$1\\$"
    )
  })
}

/**
 * Models write display math several ways. remark-math only treats "$$" on its
 * own lines as a display block, so "$$x$$" on one line, "\[x\]" and "\(x\)"
 * are rewritten to the forms it renders properly. Code is untouched.
 */
export function normalizeMath(markdown: string): string {
  return mapOutsideCode(markdown, (part) => {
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
}

/** Citation numbers can only point at sources the backend actually supplied. */
export function linkCitations(
  markdown: string,
  sources: readonly MessageSource[]
): string {
  if (!sources.length) return markdown
  const links = sources.map((source) => safeExternalUrl(source.url))
  return mapOutsideCode(markdown, (part) => {
    // Tidy the marker before linking it, so the chip sits properly in the
    // sentence whatever the model wrote. Two shapes are common and both look
    // wrong rendered: a marker glued to the word ("revenue[1]"), and a marker
    // pushed after the full stop ("revenue grew.[1]"). Only a word character
    // before the marker is touched, so "[1][2]" and a markdown reference like
    // "[a][1]" keep their meaning.
    const tidy = part
      .replace(/([A-Za-z0-9)])\.\s*\[(\d{1,2})\]/g, "$1 [$2].")
      .replace(/([A-Za-z0-9)])[ \t]*\[(\d{1,2})\]/g, "$1 [$2]")
    return tidy.replace(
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
}

function lastUnclosedMath(markdown: string): number {
  const withoutCode = mapOutsideCode(
    markdown,
    (value) => value,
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
  return mapOutsideCode(markdown, (part) => {
    return part
      .replace(/【\s*(?:sources?\s*)?(\d{1,2})(?:†[^】]*)?\s*】/gi, "[$1]")
      .replace(/\[\s*sources?\s+(\d{1,2})\s*\]/gi, "[$1]")
      .replace(
        /\(\s*sources?\s*((?:\[\d{1,2}\](?:\s*(?:,|and|&)\s*(?:sources?\s*)?)*)+)\)/gi,
        (_, group: string) =>
          (group.match(/\[\d{1,2}\]/g) ?? []).join("")
      )
      .replace(/\(\s*sources?\s*\)/gi, "")
      .replace(/\bsources?\s+(\[\d{1,2}\])/gi, "$1")
  })
}

/** Convert valid, loose key/value specs while preserving surrounding Markdown. */
export function normalizeLooseUiBlocks(markdown: string): string {
  if (!/^ {0,3}v[ \t]*:[ \t]*1[ \t]*$/m.test(markdown)) return markdown

  const lines = markdown.split("\n")
  const out: string[] = []
  let fence: string | undefined
  const fenceOf = (line: string) => /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
  const field = (line: string) => /^ {0,3}([A-Za-z_][\w-]*)[ \t]*:[ \t]*(.*)$/.exec(line)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const marker = fenceOf(line)
    if (marker) {
      if (!fence) fence = marker[1]
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = undefined
    }
    const version = field(line)
    if (fence || version?.[1] !== "v" || version[2].trim() !== "1" ||
        field(lines[i + 1] ?? "")?.[1] !== "type") {
      out.push(line)
      continue
    }

    const fields: [string, unknown][] = [["v", 1]]
    let j = i + 1
    for (; j < lines.length; j++) {
      const pair = field(lines[j])
      if (!pair || pair[1] === "v") break
      const [, key, raw] = pair
      const text = raw.trim()
      let value: unknown = text
      if (/^[\[{"-]|^\d|^(?:true|false)$/.test(text)) {
        try {
          const parsed = JSON.parse(text)
          if (!["type", "title", "kind", "subject", "body", "note", "question"].includes(key) ||
              typeof parsed === "string") value = parsed
        } catch {
          // Unquoted text is allowed in the loose form.
        }
      }
      fields.push([key, value])
    }

    const source = JSON.stringify(Object.fromEntries(fields)).replaceAll("`", "\\u0060")
    if (!parseSpec(source)) {
      out.push(line)
      continue
    }
    if (out.at(-1)?.trim()) out.push("")
    out.push("```orlon-ui", source, "```")
    if (lines[j]?.trim()) out.push("")
    i = j - 1
  }

  return out.join("\n")
}

export function prepareMarkdown(
  markdown: string,
  sources: readonly MessageSource[] = [],
  streaming = false
): string {
  const structured = normalizeLooseUiBlocks(
    normalizeWritingFences(normalizeInlineUiFences(markdown))
  )
  const prepared = linkCitations(
    protectCurrency(normalizeMath(normalizeCitations(structured))),
    sources
  )
  if (!streaming) return prepared
  const incompleteMath = lastUnclosedMath(prepared)
  return stabilizeStreamingTail(
    incompleteMath >= 0 ? prepared.slice(0, incompleteMath) : prepared
  )
}

function openCodeFence(markdown: string) {
  let open: RegExpMatchArray | undefined
  for (const marker of markdown.matchAll(fenceMarkers)) {
    if (!open) open = marker
    else if (closesFence(marker, open)) open = undefined
  }
  return open
}

export function hasOpenCodeFence(markdown: string) {
  return Boolean(openCodeFence(markdown))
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
  const open = openCodeFence(markdown)
  if (open) {
    const lineEnd = markdown.indexOf("\n", open.index)
    // "```ty" while the language is still arriving: hold the whole fence.
    if (lineEnd < 0) return markdown.slice(0, open.index).trimEnd()
    // A closing fence that has only partly arrived ("`" or "``").
    return markdown.replace(/\n {0,3}(?:`{1,2}|~{1,2})$/, "\n")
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
