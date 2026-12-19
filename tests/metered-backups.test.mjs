import assert from "node:assert/strict"
import { test } from "node:test"
import { meteredBackupCatalogIds } from "../lib/orlon/metered-backups.ts"

const row = (catalogId, extra = {}) => ({
  id: `martllm:${catalogId}`,
  catalogId,
  name: catalogId,
  tier: "free",
  unlimited: false,
  vision: true,
  reasoning: false,
  tools: true,
  inputUsd: 0.1,
  outputUsd: 0.4,
  ...extra,
})

const primary = row("deepseek/deepseek-v4.1-flash-1214", { inputUsd: 0.12, outputUsd: 0.6 })
const messages = [{ role: "user", content: "hi" }]

test("backups stay within the primary tier and never cost more than it", () => {
  const approved = [
    primary,
    row("qwen/qwen-3-8-27b", { inputUsd: 0.01, outputUsd: 0.02 }),
    row("openai/gpt-6.2-sol", { tier: "pro", inputUsd: 0.01, outputUsd: 0.02 }),
    row("z-ai/glm-4.6", { inputUsd: 0.2, outputUsd: 0.8 }),
    row("example/over-cap", { inputUsd: 0.01, outputUsd: 20 }),
  ]
  assert.deepEqual(
    meteredBackupCatalogIds(approved, ["martllm:example/over-cap"], primary, messages),
    ["qwen/qwen-3-8-27b"]
  )
})

test("image turns only fall back to vision models", () => {
  const image = [{ role: "user", content: [{ type: "text", text: "what is this?" }, { type: "image_url", image_url: { url: "data:image/png;base64,AA" } }] }]
  const approved = [
    primary,
    row("text/only", { vision: false, inputUsd: 0.001, outputUsd: 0.001 }),
    row("vision/cheap", { vision: true, inputUsd: 0.01, outputUsd: 0.02 }),
  ]
  assert.deepEqual(meteredBackupCatalogIds(approved, [], primary, image), ["vision/cheap"])
})

test("backups are capped at four", () => {
  const approved = [primary, ...["a", "b", "c", "d", "e"].map((name) => row(`${name}/m`, { inputUsd: 0.01, outputUsd: 0.01 }))]
  assert.equal(meteredBackupCatalogIds(approved, [], primary, messages).length, 4)
})
