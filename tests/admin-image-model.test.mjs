import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import {
  defaultImageModelConfig,
  readImageModelConfig,
  saveImageModelConfig,
} from "../lib/admin/image-model-store.ts"
import { parseMartLLMImageCatalog } from "../lib/martllm.ts"
import { safeUpstreamMessage } from "../lib/orlon/error-text.ts"

const tempDir = mkdtempSync(path.join(tmpdir(), "orlon-image-model-test-"))
process.env.ORLON_ADMIN_DATA_DIR = tempDir

test.after(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

test("parseMartLLMImageCatalog parses generation and edit models with USD pricing", () => {
  const models = parseMartLLMImageCatalog({
    data: [
      {
        id: "black-forest-labs/flux-3-1-image-fast",
        display_name: "FLUX 3.1 Fast",
        type: "image",
        available: true,
        owned_by: "Black Forest Labs",
        endpoints: ["/v1/images/generations"],
        pricing: { list_usd: 0.0192, usd: 0.012, unit: "image" },
      },
      {
        id: "black-forest-labs/flux-2-klein-base-4b-edit",
        display_name: "FLUX 2 Klein Edit",
        type: "image",
        available: true,
        owned_by: "Black Forest Labs",
        endpoints: ["/v1/images/edits"],
        pricing: { list_usd: 0.0144, unit: "image" },
      },
      {
        id: "unavailable/model",
        type: "image",
        available: false,
        endpoints: ["/v1/images/generations"],
      },
      {
        id: "openai/gpt-5",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
      },
    ],
  })

  assert.equal(models.length, 2)
  const fast = models.find((m) => m.catalogId === "black-forest-labs/flux-3-1-image-fast")
  const edit = models.find((m) => m.catalogId === "black-forest-labs/flux-2-klein-base-4b-edit")
  assert.ok(fast)
  assert.equal(fast.supportsGenerate, true)
  assert.equal(fast.supportsEdit, false)
  assert.equal(fast.offerUsd, 0.012)
  assert.ok(edit)
  assert.equal(edit.supportsGenerate, false)
  assert.equal(edit.supportsEdit, true)
})

test("image model config defaults cleanly and persists MartLLM selection", async () => {
  const initial = await readImageModelConfig({ fresh: true })
  assert.deepEqual(initial, defaultImageModelConfig())

  const saved = await saveImageModelConfig({
    provider: "martllm",
    generateModel: "black-forest-labs/flux-3-1-image-fast",
    generateModelName: "FLUX 3.1 Fast",
    editModel: "black-forest-labs/flux-2-klein-base-4b-edit",
    editModelName: "FLUX 2 Klein Edit",
    fallbackToDefault: true,
  })
  assert.equal(saved.provider, "martllm")
  assert.equal(saved.generateModel, "black-forest-labs/flux-3-1-image-fast")

  const reread = await readImageModelConfig({ fresh: true })
  assert.equal(reread.provider, "martllm")
  assert.equal(reread.editModel, "black-forest-labs/flux-2-klein-base-4b-edit")
})

test("safeUpstreamMessage scrubs TokenHarbor, wallet, API key, and request ID leaks", () => {
  const leaked =
    "No active plan was found on this account (API key thk_live_...iByB) and the wallet balance can't cover this model; if you hold a Pass, make sure your app uses a key from the account that holds it (https://tokenharbor.ai/dashboard/api-keys) or contact support (request id chatcmpl-83bd915f48734100b32c26c9aedd3306), otherwise top up at https://tokenharbor.ai/dashboard."
  const cleaned = safeUpstreamMessage(leaked, { status: 402 })
  assert.ok(!/tokenharbor|thk_live|wallet|chatcmpl-|https?:\/\//i.test(cleaned))
})
