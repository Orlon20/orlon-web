import assert from "node:assert/strict"
import { test } from "node:test"
import {
  MODEL_LABEL_STORAGE_KEY,
  modelLabelKey,
  modelSelectorLabel,
  parseRememberedModelLabel,
} from "../lib/model-store/labels.ts"

const retired = new Set(["orlon/auto"])
const glm = { id: "martllm:z-ai/glm-5.3-flash", name: "GLM 5.3 Flash", icon: "z-ai" }
const kimi = { id: "martllm:moonshotai/kimi-k3.1-pro", name: "Kimi K3.1 Pro", icon: "moonshotai" }

test("remembered picker labels parse only saved, non-retired models", () => {
  assert.deepEqual(parseRememberedModelLabel(JSON.stringify(kimi), retired), kimi)
  assert.equal(parseRememberedModelLabel(JSON.stringify({ ...kimi, id: "orlon/auto" }), retired), null)
  assert.equal(parseRememberedModelLabel("{broken", retired), null)
  assert.equal(parseRememberedModelLabel(null, retired), null)
})

test("each chat keeps its own remembered label key", () => {
  assert.equal(modelLabelKey(null), MODEL_LABEL_STORAGE_KEY)
  assert.notEqual(modelLabelKey("chat-1"), MODEL_LABEL_STORAGE_KEY)
  assert.notEqual(modelLabelKey("chat-1"), modelLabelKey("chat-2"))
})

test("a loading chat never paints the transient default model", () => {
  // Before the chat loads, the catalog may already resolve selectedModelId to
  // the default GLM. The trigger must keep the chat's own remembered label (or
  // the loading placeholder when there is none), never the fallback live model.
  assert.deepEqual(
    modelSelectorLabel({
      pending: true,
      liveModel: glm,
      rememberedForSelection: null,
      chatRemembered: kimi,
    }),
    kimi
  )
  assert.equal(
    modelSelectorLabel({
      pending: true,
      liveModel: glm,
      rememberedForSelection: glm,
      chatRemembered: null,
    }),
    null
  )
  // Once loaded, the live model wins.
  assert.deepEqual(
    modelSelectorLabel({
      pending: false,
      liveModel: kimi,
      rememberedForSelection: glm,
      chatRemembered: null,
    }),
    kimi
  )
})
