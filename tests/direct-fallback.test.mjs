import assert from "node:assert/strict"
import { test } from "node:test"
import { pickAutoFallbackModel, shouldUseDirectChat } from "../app/api/chat/direct-fallback.ts"

test("a missing or unreachable private pipeline uses the public chat API", () => {
  assert.equal(shouldUseDirectChat({ type: "error", status: 404 }), true)
  assert.equal(shouldUseDirectChat({ type: "error", status: 503 }), true)
  assert.equal(
    shouldUseDirectChat({ type: "error", status: 503, code: "unreachable" }),
    true
  )
  assert.equal(
    shouldUseDirectChat({ type: "error", status: 503, code: "fetch_failed" }),
    true
  )
})

test("plan, limit and provider failures never bypass the private pipeline", () => {
  for (const code of [
    "guest_limit",
    "usage_limit",
    "plan_required",
    "signed_out",
    "platform_busy",
    "upstream",
    "stalled",
  ]) {
    assert.equal(
      shouldUseDirectChat({ type: "error", status: 503, code }),
      false
    )
  }
  for (const status of [502, 504]) {
    assert.equal(
      shouldUseDirectChat({ type: "error", status }),
      true,
      `status ${status} should fall back`
    )
  }
  for (const code of ["plan_required", "permission_required", "DAILY_LIMIT_REACHED"]) {
    for (const status of [502, 504]) {
      assert.equal(
        shouldUseDirectChat({ type: "error", status, code }),
        false,
        `status ${status} code ${code} must not fall back`
      )
    }
  }
  assert.equal(shouldUseDirectChat({ type: "error", status: 403 }), false)
  assert.equal(shouldUseDirectChat({ type: "error", status: 500 }), false)
  assert.equal(shouldUseDirectChat({ type: "response" }), false)
})

test("pickAutoFallbackModel selects the cheapest compatible free MartLLM model", () => {
  const catalog = [
    { id: "martllm:openai/gpt-6-luna", free: true, vision: true, inputCost: 0.4, outputCost: 1.2 },
    { id: "martllm:deepseek/deepseek-v4.1-flash-1017", free: true, vision: false, inputCost: 0.1, outputCost: 0.3 },
    { id: "martllm:z-ai/glm-5.3-flash", free: true, vision: false, inputCost: 0.05, outputCost: 0.2 },
    { id: "martllm:openai/gpt-6.2-sol", free: false, vision: true, inputCost: 0.01, outputCost: 0.01 },
    { id: "gpurouter:cheap-free", free: true, vision: true, inputCost: 0, outputCost: 0 },
    { id: "tokenrouter:openai/gpt-6-luna", free: true, vision: true, inputCost: 0.5, outputCost: 2 },
  ]
  assert.equal(pickAutoFallbackModel(catalog)?.id, "martllm:z-ai/glm-5.3-flash")
  assert.equal(
    pickAutoFallbackModel(catalog, { hasImageAttachment: true })?.id,
    "martllm:openai/gpt-6-luna"
  )
  assert.equal(
    pickAutoFallbackModel([
      { id: "tokenrouter:openai/gpt-6.2-sol", free: true, vision: true, inputCost: 1, outputCost: 4 },
    ])?.id,
    "tokenrouter:openai/gpt-6.2-sol"
  )
  assert.equal(
    pickAutoFallbackModel([{ id: "martllm:paid", free: false, vision: true }]),
    null
  )
})
