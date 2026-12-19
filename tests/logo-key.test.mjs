import assert from "node:assert/strict"
import { test } from "node:test"
import { resolveLogoKey } from "../lib/orlon/logo-key.ts"

test("maker slugs map to their logo source organisations", () => {
  assert.equal(resolveLogoKey("z-ai"), "zai-org")
  assert.equal(resolveLogoKey("deepseek"), "deepseek-ai")
  assert.equal(resolveLogoKey("minimax"), "minimaxai")
  assert.equal(resolveLogoKey("meta-llama"), "meta")
})

test("known logo keys pass through unchanged", () => {
  assert.equal(resolveLogoKey("zai-org"), "zai-org")
  assert.equal(resolveLogoKey("qwen"), "qwen")
  assert.equal(resolveLogoKey("moonshotai"), "moonshotai")
})
