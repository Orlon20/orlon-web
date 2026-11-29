import type { Attachment } from "@/lib/file-handling"

// Orlon accepts at most four attachments per turn. Images must be JPEG, PNG
// or WebP data URLs and text files are capped at 200k characters.
export const ORLON_ATTACHMENT_LIMIT = 4
export const ORLON_MAX_TEXT_CHARS = 200_000
export const ORLON_MAX_IMAGE_BYTES = 2_900_000
const PASTED_TEXT_MIN = 1_800
const pasteFiles = new WeakSet<File>()

export function isPastedTextFile(file: File) {
  return pasteFiles.has(file)
}

const EDITOR_MODES: Record<string, string> = {
  javascript: "js", javascriptreact: "jsx", typescript: "ts",
  typescriptreact: "tsx", markdown: "md", python: "py",
  shellscript: "sh", plaintext: "txt",
}

export function pastedTextFile(text: string, editorMode?: string): File | null {
  const trimmed = text.trim()
  if (!trimmed || text.length > ORLON_MAX_TEXT_CHARS) return null
  if (text.length < PASTED_TEXT_MIN && text.split("\n", 24).length < 24) return null

  const mode = editorMode?.toLowerCase()
  const fence = /^ {0,3}(?:```|~~~)([\w-]+)/.exec(trimmed)?.[1]?.toLowerCase()
  const hint = mode && mode !== "plaintext" ? mode : fence
  const hintExt = hint ? EDITOR_MODES[hint] ?? hint : ""
  let extension = TEXT_EXTENSIONS.has(hintExt) ? hintExt : "txt"

  if (extension === "txt") {
    if (/^#{1,6}\s+\S/.test(trimmed)) {
      extension = "md"
    } else if (/^(?:<!doctype html\b|<html\b)/i.test(trimmed)) {
      extension = "html"
    } else if (/^[{[]/.test(trimmed)) {
      try {
        JSON.parse(trimmed)
        extension = "json"
      } catch {
        // Keep unrecognized content as text.
      }
    }
    if (extension === "txt") {
      if (/^\s*(?:import\b.+\bfrom\b|export\s+(?:default|const|function|class|type|interface)\b|(?:const|let|var)\s+\w+\s*=)/m.test(trimmed)) {
        const typed = /^\s*(?:export\s+)?(?:interface|type)\s+\w+/m.test(trimmed) ||
          /\b(?:const|let|var)\s+\w+\s*:\s*[\w<{[]/.test(trimmed)
        const jsx = /<\w+(?:\s[^<>]*|)>[\s\S]*<\/\w+>|<\w+[^<>]*\/>/.test(trimmed)
        extension = jsx ? (typed ? "tsx" : "jsx") : (typed ? "ts" : "js")
      } else if (/^\s*(?:def \w+\([^\n]*\):|from \w+(?:\.\w+)* import )/m.test(trimmed)) {
        extension = "py"
      } else if (/^(?:#{1,6}\s+\S|\[[^\]]+\]\([^)]+\)|```\w+|>\s+)/m.test(trimmed)) {
        extension = "md"
      }
    }
  }

  const file = new File([text], `pasted-content.${extension}`, {
    type: extension === "md" || extension === "markdown" ? "text/markdown" : "text/plain",
  })
  pasteFiles.add(file)
  return file
}

export const ORLON_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp"
export const ORLON_DOCUMENT_BYTES = 9_500_000
export const ORLON_FILE_ACCEPT = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".zip",
  ".txt",
  ".md",
  ".markdown",
  ".json",
  ".csv",
  ".tsv",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".py",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".yaml",
  ".yml",
  ".sql",
  ".sh",
  ".bash",
  ".toml",
  ".xml",
  ".log",
  ".go",
  ".rs",
  ".java",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".rb",
  ".php",
  ".swift",
  ".kt",
  ".kts",
  ".dockerfile",
].join(",")

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const TEXT_TYPES = new Set([
  "application/json",
  "application/xml",
  "application/javascript",
  "application/typescript",
])
const DOCUMENT_EXTENSIONS = new Set(["pdf", "docx", "xlsx", "pptx", "zip"])
const DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
])
const TEXT_EXTENSIONS = new Set(
  ORLON_FILE_ACCEPT.split(",")
    .map((extension) => extension.slice(1))
    .filter((ext) => !DOCUMENT_EXTENSIONS.has(ext))
)

function extensionOf(name: string) {
  if (/^dockerfile$/i.test(name)) return "dockerfile"
  return name.split(".").pop()?.toLowerCase() || ""
}

export function isOrlonImage(file: File) {
  return IMAGE_TYPES.has(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name)
}

export function isOrlonDocument(file: File) {
  return (
    DOCUMENT_TYPES.has(file.type) ||
    DOCUMENT_EXTENSIONS.has(extensionOf(file.name))
  )
}

export function isOrlonText(file: File) {
  return (
    !isOrlonDocument(file) &&
    (file.type.startsWith("text/") ||
      TEXT_TYPES.has(file.type) ||
      TEXT_EXTENSIONS.has(extensionOf(file.name)))
  )
}

export function attachmentValidationError(file: File): string | null {
  if (isOrlonImage(file)) {
    if (
      !IMAGE_TYPES.has(file.type) &&
      !/\.(jpe?g|png|webp)$/i.test(file.name)
    ) {
      return "Only JPEG, PNG or WebP images can be attached."
    }
    if (file.size > ORLON_MAX_IMAGE_BYTES) {
      return "Images must be smaller than 2.9 MB."
    }
    return null
  }

  if (isOrlonDocument(file)) {
    if (file.size > ORLON_DOCUMENT_BYTES) {
      return "Documents must be smaller than 9.5 MB."
    }
    return null
  }

  if (isOrlonText(file)) {
    if (file.size > ORLON_MAX_TEXT_CHARS * 4) {
      return `Text files must be smaller than ${ORLON_MAX_TEXT_CHARS.toLocaleString()} characters.`
    }
    return null
  }

  return "Attach an image, PDF, Word/Excel/PowerPoint document, ZIP, or text/code file."
}

export function validateOrlonFiles(files: File[]): string[] {
  const errors: string[] = []

  for (const file of files) {
    const error = attachmentValidationError(file)
    if (error) errors.push(`${file.name}: ${error}`)
  }

  return errors
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read that file."))
    reader.onerror = () => reject(new Error("Could not read that file."))
    reader.readAsDataURL(file)
  })
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read that file."))
    reader.onerror = () => reject(new Error("Could not read that file."))
    reader.readAsText(file)
  })
}

function utf8ToBase64(value: string) {
  const bytes = new TextEncoder().encode(value)
  let binary = ""
  const chunk = 0x8000

  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }

  return btoa(binary)
}

/**
 * Convert browser files into the attachment shape AI SDK sends to our chat
 * route. Images travel as data URLs (under Orlon's 4 MB encoded limit) and text
 * files travel as base64 text data URLs so the server can decode them.
 */
export async function prepareOrlonAttachments(
  files: File[]
): Promise<{ attachments: Attachment[]; errors: string[] }> {
  const attachments: Attachment[] = []
  const errors: string[] = []

  if (files.length > ORLON_ATTACHMENT_LIMIT) {
    return {
      attachments: [],
      errors: [`Attach up to ${ORLON_ATTACHMENT_LIMIT} files per message.`],
    }
  }

  for (const file of files) {
    const validationError = attachmentValidationError(file)
    if (validationError) {
      errors.push(`${file.name}: ${validationError}`)
      continue
    }

    try {
      if (isOrlonImage(file)) {
        const url = await readAsDataUrl(file)
        if (url.length > 4_000_000) {
          errors.push(`${file.name}: Images must be smaller than 2.9 MB.`)
          continue
        }
        attachments.push({
          name: file.name,
          contentType: file.type || "image/jpeg",
          url,
        })
        continue
      }

      if (isOrlonDocument(file)) {
        const dataUrl = await readAsDataUrl(file)
        const comma = dataUrl.indexOf(",")
        const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
        const response = await fetch("/api/orlon/attachments/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, data: base64 }),
        })
        const parsed = (await response.json().catch(() => null)) as {
          text?: string
          error?: string
        } | null
        if (!response.ok || !parsed?.text?.trim()) {
          errors.push(
            `${file.name}: ${parsed?.error || "That document couldn't be read."}`
          )
          continue
        }
        attachments.push({
          name: file.name,
          contentType: "text/plain",
          url: `data:text/plain;base64,${utf8ToBase64(parsed.text.slice(0, ORLON_MAX_TEXT_CHARS))}`,
        })
        continue
      }

      const text = await readAsText(file)
      if (text.length > ORLON_MAX_TEXT_CHARS) {
        errors.push(
          `${file.name}: Text files must be smaller than ${ORLON_MAX_TEXT_CHARS.toLocaleString()} characters.`
        )
        continue
      }
      if (!text.trim()) {
        errors.push(`${file.name}: That file is empty.`)
        continue
      }

      attachments.push({
        name: file.name,
        contentType: "text/plain",
        url: `data:text/plain;base64,${utf8ToBase64(text)}`,
      })
    } catch {
      errors.push(`${file.name}: That file couldn't be read.`)
    }
  }

  return { attachments, errors }
}

export function textFromAttachmentUrl(url: string): string {
  const comma = url.indexOf(",")
  if (comma === -1) return ""

  const metadata = url.slice(0, comma)
  const payload = url.slice(comma + 1)

  try {
    if (metadata.includes(";base64")) {
      const binary = atob(payload)
      const bytes = Uint8Array.from(binary, (character) =>
        character.charCodeAt(0)
      )
      return new TextDecoder().decode(bytes)
    }

    return decodeURIComponent(payload)
  } catch {
    return ""
  }
}
