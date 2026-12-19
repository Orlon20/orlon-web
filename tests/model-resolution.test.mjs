import assert from "node:assert/strict"
import { test } from "node:test"
import { resolveModel } from "../lib/models/resolve.ts"

const ids = ["martllm:z-ai/glm-5.3-flash", "cloudflare/@cf/google/gemma-4-26b-a4b-it"]

test("a model that is still in the catalog is kept", () => {
  assert.deepEqual(resolveModel(ids[1], ids), { id: ids[1], replaced: null })
})

test("a removed or plan-locked model falls back to the default", () => {
  assert.deepEqual(resolveModel("google/old-model", ids), {
    id: "martllm:z-ai/glm-5.3-flash",
    replaced: "google/old-model",
  })
})

test("an unloaded catalog never overrides the saved choice", () => {
  assert.deepEqual(resolveModel("google/old-model", []), {
    id: "google/old-model",
    replaced: null,
  })
})

test("a chat with no saved model uses the default model", () => {
  assert.deepEqual(resolveModel(null, ids), {
    id: "martllm:z-ai/glm-5.3-flash",
    replaced: null,
  })
})

test("the retired Orlon Auto id is replaced even before the catalog loads", () => {
  assert.deepEqual(resolveModel("orlon/auto", []), {
    id: "martllm:z-ai/glm-5.3-flash",
    replaced: "orlon/auto",
  })
  assert.deepEqual(resolveModel("orlon/auto", ids), {
    id: "martllm:z-ai/glm-5.3-flash",
    replaced: "orlon/auto",
  })
})

test("a retired model never becomes the first available catalog entry", () => {
  assert.deepEqual(resolveModel("orlon/auto", [ids[1]]), {
    id: ids[1],
    replaced: "orlon/auto",
  })
})
