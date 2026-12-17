// Uncensored models are adult-only everywhere: 3D Creator offers the same
// models as chat, so it asks the same 18+ question and sends the answer with
// every build (the first build and the automatic self-review).
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const view = readFileSync(new URL("../app/(app)/create/3d/create3d-view.tsx", import.meta.url), "utf8")

test("3D Creator asks for the 18+ confirmation when an uncensored model is chosen", () => {
  assert.match(view, /import \{ AdultConfirm \} from "@\/app\/components\/chat\/adult-confirm"/)
  assert.match(view, /\{chosenModel\?\.uncensored && \(\s*<AdultConfirm[\s\S]{0,120}onDecline=\{\(\) => setModelId\(AUTO\)\}/)
})

test("every 3D build sends the confirmation, as chat turns do", () => {
  // The flag follows the model each build actually uses, not only the one shown as selected.
  assert.match(view, /models\.find\(\(m\) => m\.id === id\)\?\.uncensored && isAdultConfirmed\(\) \? \{ adult: true \} : \{\}/)
  const builds = view.split("await streamBuild(").slice(1)
  assert.equal(builds.length, 2, "the build and the self-review")
  for (const call of builds) assert.match(call.slice(0, 700), /\.\.\.adultFlag\(\w+\)/)
})
