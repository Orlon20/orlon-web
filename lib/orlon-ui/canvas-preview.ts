export type PreviewKind = "html" | "svg" | "markdown"

export function previewKindFor(
  language: string | undefined,
  code: string
): PreviewKind | null {
  const lang = language?.trim().toLowerCase() ?? ""
  if (lang === "html" || lang === "htm") return "html"
  if (lang === "svg") return "svg"
  if (lang === "xml" && /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i.test(code)) {
    return "svg"
  }
  if (lang === "markdown" || lang === "md") return "markdown"
  return null
}

/**
 * AdaptiveFrame rebuilds its document from `extractBody(html)`, which discards
 * `<head>` styles when someone writes a complete `<!doctype html>` page.
 * Extract `<style>` blocks outside `<body>` and forward them via `css` so full
 * HTML documents keep their styling while the CSP stays first in `<head>`.
 */
export function prepareHtmlPreview(
  rawHtml: string,
  extraCss?: string
): { html: string; css?: string } {
  const styles: string[] = []
  if (extraCss?.trim()) styles.push(extraCss.trim())

  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(rawHtml)
  const outsideBody = bodyMatch
    ? rawHtml.slice(0, bodyMatch.index) +
      rawHtml.slice(bodyMatch.index + bodyMatch[0].length)
    : ""

  if (outsideBody) {
    const styleTag = /<style\b[^>]*>([\s\S]*?)<\/style>/gi
    let match: RegExpExecArray | null
    while ((match = styleTag.exec(outsideBody)) !== null) {
      if (match[1]?.trim()) styles.push(match[1].trim())
    }
  }

  return {
    html: rawHtml,
    ...(styles.length ? { css: styles.join("\n\n") } : {}),
  }
}

function slugifyTitle(title: string, fallback = "canvas"): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return slug || fallback
}

const CODE_EXTENSIONS: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  tsx: "tsx",
  jsx: "jsx",
  python: "py",
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  svg: "svg",
  xml: "xml",
  json: "json",
  yaml: "yaml",
  markdown: "md",
  md: "md",
  bash: "sh",
  sql: "sql",
  rust: "rs",
  go: "go",
}

export function buildStandaloneDownload(input: {
  kind: "adaptive" | "code" | "draft"
  title: string
  language?: string
  code?: string
  html?: string
  css?: string
  js?: string
  subject?: string
  body?: string
}): { filename: string; content: string; mime: string } {
  const base = slugifyTitle(input.title)
  if (input.kind === "draft") {
    const body = input.body ?? ""
    const content = input.subject ? `Subject: ${input.subject}\n\n${body}` : body
    return {
      filename: `${base}.txt`,
      content,
      mime: "text/plain;charset=utf-8",
    }
  }

  if (input.kind === "adaptive") {
    const html = input.html ?? ""
    const hasDoc = /<!doctype\s+html|<html[\s>]/i.test(html)
    const content = hasDoc
      ? html
      : `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${input.title.replace(/[<>&]/g, "") || "Orlon Preview"}</title>
${input.css ? `<style>\n${input.css}\n</style>` : ""}
</head>
<body>
${html}
${input.js ? `<script>\n${input.js}\n</script>` : ""}
</body>
</html>`
    return {
      filename: `${base}.html`,
      content,
      mime: "text/html;charset=utf-8",
    }
  }

  const lang = input.language?.trim().toLowerCase() ?? "txt"
  const previewKind = previewKindFor(lang, input.code ?? "")
  const ext =
    previewKind === "svg"
      ? "svg"
      : previewKind === "html"
        ? "html"
        : CODE_EXTENSIONS[lang] ?? "txt"
  const mime =
    ext === "html"
      ? "text/html;charset=utf-8"
      : ext === "svg"
        ? "image/svg+xml;charset=utf-8"
        : ext === "md"
          ? "text/markdown;charset=utf-8"
          : "text/plain;charset=utf-8"

  return {
    filename: `${base}.${ext}`,
    content: input.code ?? "",
    mime,
  }
}
