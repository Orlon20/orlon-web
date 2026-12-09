import assert from "node:assert/strict"
import { test } from "node:test"

const { modelDisplayName } = await import("../lib/chat/model-name.ts")

test("model ids read as names", () => {
  const catalog = [{ id: "anthropic/claude-3.5-haiku", name: "Claude 3.5 Haiku" }]
  assert.equal(modelDisplayName("anthropic/claude-3.5-haiku", catalog), "Claude 3.5 Haiku")
  assert.equal(modelDisplayName("meta/llama-3.3-70b", catalog), "Llama 3.3 70b")
  assert.equal(modelDisplayName("orlon/auto", catalog), "Orlon")
  assert.equal(modelDisplayName(undefined, catalog), null)
})
