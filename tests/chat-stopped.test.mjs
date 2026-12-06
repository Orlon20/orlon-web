import assert from "node:assert/strict"
import { test } from "node:test"
import { ORLON_ANNOTATION, orlonTurnOf } from "../lib/orlon/chat-annotations.ts"

test("orlonTurnOf recognizes user-stopped replies", () => {
  const turn = orlonTurnOf([
    { type: ORLON_ANNOTATION.stopped, stopped: true },
  ])
  assert.equal(turn?.stopped, true)

  const normal = orlonTurnOf([
    { type: ORLON_ANNOTATION.turn, research: false },
  ])
  assert.equal(normal?.stopped, undefined)
})
