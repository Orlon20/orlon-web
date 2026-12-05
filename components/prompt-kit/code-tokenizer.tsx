"use client"

/**
 * Syntax highlighting, loaded only in the browser.
 *
 * Shiki and its grammars are about 9 MB. code-block.tsx loads this file with
 * `next/dynamic(..., { ssr: false })`, which keeps Shiki out of the server
 * bundle: the worker has to load its whole bundle before it can start, and
 * Cloudflare rejects a worker whose startup takes too long. Code blocks render
 * as plain text on the server and are highlighted after they arrive.
 */
import { useEffect } from "react"
import type { ThemedToken } from "shiki"

export type Highlighted = { code: string; lines: ThemedToken[][] }

const tokenCache = new Map<string, Highlighted>()

/**
 * Tokens with both themes' colours (as CSS variables), so switching Light,
 * Dark or AMOLED never re-highlights. Unknown languages are plain text.
 */
async function tokenize(code: string, language: string): Promise<Highlighted> {
  const cacheKey = `${language}\0${code}`
  const cached = tokenCache.get(cacheKey)
  if (cached) return cached

  const { codeToTokens, bundledLanguages } = await import("shiki")
  const lang = language in bundledLanguages ? language : "text"
  const result = await codeToTokens(code, {
    lang: lang as never,
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  })
  const highlighted: Highlighted = { code, lines: result.tokens }
  if (tokenCache.size >= 100) {
    const oldest = tokenCache.keys().next().value
    if (oldest) tokenCache.delete(oldest)
  }
  tokenCache.set(cacheKey, highlighted)
  return highlighted
}

/** Renders nothing; reports the highlighted lines for `code` once ready. */
export default function CodeTokenizer({
  code,
  language,
  onTokens,
}: {
  code: string
  language: string
  onTokens: (highlighted: Highlighted) => void
}) {
  useEffect(() => {
    let cancelled = false
    void tokenize(code, language)
      .then((highlighted) => {
        if (!cancelled) onTokens(highlighted)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [code, language, onTokens])

  return null
}
