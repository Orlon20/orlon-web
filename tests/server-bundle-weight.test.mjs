// The worker must start within Cloudflare's startup limit, and it loads its
// whole server bundle first. Shiki (~9 MB of grammars) and jsdom (~3.5 MB)
// are kept out of it; these tests stop them creeping back in.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("Shiki is only reached through a browser-only dynamic import", () => {
  const block = read("components/prompt-kit/code-block.tsx")
  assert.doesNotMatch(block, /import\(\s*["']shiki["']\s*\)/)
  assert.match(
    block,
    /dynamic\(\(\) => import\("\.\/code-tokenizer"\), \{ ssr: false \}\)/
  )
})

test("server code does not load jsdom", () => {
  assert.doesNotMatch(read("lib/sanitize.ts"), /from ["']jsdom["']/)
})

test("Three.js 3D engine stays behind dynamic client-only Stage boundaries", () => {
  assert.doesNotMatch(read("app/(app)/create/3d/part-panel.tsx"), /create3d\/engine/)
  for (const file of [
    "app/(app)/create/3d/create3d-view.tsx",
    "app/components/chat/inline-model3d.tsx",
  ]) {
    const src = read(file)
    assert.doesNotMatch(src, /from ["'][^"']*\/stage["']/)
    assert.match(src, /dynamic\([\s\S]*?\/stage["'][\s\S]*?ssr:\s*false/)
  }
})

test("stored messages keep their text and lose only control characters", async () => {
  const { sanitizeUserInput } = await import("../lib/sanitize.ts")
  assert.equal(
    sanitizeUserInput("How do I use <script> tags?\n\tok\u0000\u0007"),
    "How do I use <script> tags?\n\tok"
  )
})
