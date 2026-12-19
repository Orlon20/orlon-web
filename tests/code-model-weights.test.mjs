import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import {
  normalizeUsageWeight,
  readUnlimitedModels,
  setChatUnlimitedModel,
  setModelWeight,
} from "../lib/admin/unlimited-store.ts"

test("normalizeUsageWeight accepts 0.01x to 500x decimals and rejects out-of-range values", () => {
  assert.equal(normalizeUsageWeight(0.01), 0.01)
  assert.equal(normalizeUsageWeight(0.1), 0.1)
  assert.equal(normalizeUsageWeight(1), 1)
  assert.equal(normalizeUsageWeight("2.75"), 2.75)
  assert.equal(normalizeUsageWeight(1.236), 1.24)
  assert.equal(normalizeUsageWeight(500), 500)

  assert.equal(normalizeUsageWeight(0), null)
  assert.equal(normalizeUsageWeight(0.09), 0.09)
  assert.equal(normalizeUsageWeight(0.009), null)
  assert.equal(normalizeUsageWeight(500.01), null)
  assert.equal(normalizeUsageWeight(-5), null)
  assert.equal(normalizeUsageWeight(""), null)
  assert.equal(normalizeUsageWeight(NaN), null)
})

test("shared model weights and unlimited lists apply to Chat and Code together and reset cleanly to 1x", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "orlon-code-weights-"))
  t.after(() => rm(folder, { force: true, recursive: true }))
  process.env.ORLON_ADMIN_DATA_DIR = folder

  await setModelWeight("model-alpha", 3.5)
  await setModelWeight("model-beta", 0.25)
  await setChatUnlimitedModel("model-beta", true)
  await setChatUnlimitedModel("model-alpha", true)

  const state = await readUnlimitedModels()
  assert.deepEqual(state.weights, {
    "model-alpha": 3.5,
    "model-beta": 0.25,
  })
  assert.deepEqual(state.chat, ["model-beta", "model-alpha"])

  await setModelWeight("model-alpha", 1)
  const resetState = await readUnlimitedModels()
  assert.deepEqual(resetState.weights, { "model-beta": 0.25 })
  assert.deepEqual(resetState.chat, ["model-beta", "model-alpha"])
})
