import assert from "node:assert/strict"
import { test } from "node:test"

const { normalizeError } = await import("../lib/errors.ts")

test("Chat provider failures keep the model language", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "chat-1",
    code: "provider_unavailable",
    status: 503,
  })
  assert.equal(error.title, "This model is temporarily unavailable")
  assert.match(error.message, /choose another model/i)
})

test("an exhausted picture allowance is shown as image usage, not rate limiting", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "image-usage-1",
    code: "image_limit",
    status: 429,
    raw: "You've used today's pictures. They come back tomorrow.",
  })
  assert.equal(error.category, "usage")
  assert.match(error.title, /image usage limit/i)
  assert.match(error.message, /picture allowance/i)
  assert.equal(error.action, "plans")
  assert.equal(error.retry, false)
})

test("image capacity names the real problem instead of a generic failure", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "image-capacity-1",
    code: "image_capacity",
    status: 503,
    raw: "Pictures are temporarily at capacity.",
  })
  assert.equal(error.category, "image")
  assert.match(error.title, /capacity/i)
  assert.match(error.message, /few minutes/i)
  assert.equal(error.retry, true)
})

test("a model missing from the plan is not offered as a retry", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "plan-model-1",
    code: "invalid_request",
    status: 400,
    raw: "That model isn’t available on your plan.",
  })
  assert.equal(error.category, "model")
  assert.match(error.title, /model/i)
  assert.match(error.message, /choose another model/i)
  assert.equal(error.retry, false)
})

test("a per-model message limit is not reported as rate limiting", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "model-limit-1",
    code: "model_limit",
    status: 429,
    raw: "You’ve used your 10 messages today on this model.",
  })
  assert.equal(error.category, "model")
  assert.match(error.title, /model is at its limit/i)
  assert.equal(error.retry, false)
  assert.equal(error.retryAfterMs, 0)
})

test("a stalled stream is a retryable connection problem", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stalled-1",
    code: "stalled",
    status: 504,
  })
  assert.equal(error.category, "connection")
  assert.match(error.title, /answer stopped/i)
  assert.equal(error.retry, true)
})

test("a backend stream failure is named instead of falling to unknown", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stream-failed-1",
    raw: "Something went wrong. Try again.",
    code: "",
    status: 0,
  })
  assert.equal(error.category, "provider")
  assert.match(error.title, /couldn.t finish/i)
  assert.equal(error.retry, true)
})

test("the pipeline's own stream failure uses the same specific message", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stream-failed-2",
    code: "stream_failed",
  })
  assert.equal(error.category, "provider")
  assert.match(error.message, /choose another model/i)
})

test("the image worker's signed-out response prompts sign-in without offering a retry", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "guest-image",
    code: "signed_out",
  })
  assert.equal(error.title, "Sign in to create images")
  assert.equal(error.action, "signin")
  assert.equal(error.retry, false)
})

// A limit that is not "your allowance is used" must not say it is: people
// checked their usage, saw plenty left, and thought Orlon was broken.
test("3D Creator's daily build limit says so, instead of 'too many requests'", () => {
  const error = normalizeError({
    surface: "3d",
    requestId: "3d-limit",
    code: "model3d_limit",
    status: 429,
    raw: "You’ve used today’s 3 high quality models. Drafts still work, and more come tomorrow, or upgrade for a higher limit.",
  })
  assert.equal(error.category, "usage")
  assert.equal(error.title, "You've used today's high quality 3D models")
  assert.match(error.message, /Drafts still work/)
  assert.equal(error.action, "plans")
  assert.equal(error.retry, false)
  assert.equal(normalizeError({ surface: "3d", requestId: "d", code: "draft3d_limit", status: 429 }).title, "You've used today's 3D drafts")
})

test("each kind of limit gets its own honest message", () => {
  const of = (code, status) => normalizeError({ surface: "chat", requestId: code, code, status })
  assert.equal(of("free_today_limit", 429).title, "Today's free messages with this model are used")
  assert.equal(of("free_today", 429).category, "model")
  assert.equal(of("request_cost", 402).title, "That request is bigger than what's left")
  assert.equal(of("allowance_too_low", 402).title, "That request is bigger than what's left")
  assert.equal(of("paid_locked", 403).title, "That model needs a paid plan")
  assert.equal(of("guest_limit", 403).action, "signin")
  for (const code of ["free_today_limit", "request_cost", "paid_locked", "guest_limit"]) {
    assert.doesNotMatch(of(code, 429).message, /allowance is used/, code)
  }
  // A real used-up allowance keeps its message, including the server's curly apostrophe.
  assert.equal(of("daily_limit_reached", 429).title, "You've reached your usage limit")
  assert.equal(
    normalizeError({ surface: "chat", requestId: "t", raw: "You’ve used your daily allowance.", status: 400 }).title,
    "You've reached your usage limit"
  )
})

test("a 3D build that comes back empty says what to try", () => {
  const error = normalizeError({ surface: "3d", requestId: "3d-empty", code: "empty_response" })
  assert.equal(error.title, "The model didn't build anything")
  assert.match(error.message, /switch the model to Auto/)
  assert.equal(normalizeError({ surface: "chat", requestId: "c", code: "empty_response" }).title, "The model didn't return a response")
})

test("Auto with no model that fits the request says to pick one, not 'something went wrong'", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "chat-auto-1",
    raw: "No compatible low-cost model is available for Auto. Choose a model manually.",
    code: "model_not_allowed",
    status: 400,
  })
  assert.equal(error.category, "model")
  assert.notEqual(error.title, "Something went wrong")
  assert.match(error.message, /choose|pick/i)
  assert.equal(error.retry, false)
})

test("extra reference images explain the one-image limit instead of failing generically", () => {
  const coded = normalizeError({
    surface: "chat",
    requestId: "image-ref-1",
    code: "image_reference_limit",
    status: 400,
  })
  assert.equal(coded.category, "attachment")
  assert.equal(coded.title, "Use one reference image at a time")
  assert.match(coded.message, /remove the extra image/i)
  assert.equal(coded.action, "edit")
  assert.equal(coded.retry, false)

  const legacyRaw = normalizeError({
    surface: "chat",
    requestId: "image-ref-2",
    raw: "Attach a single JPEG, PNG or WebP image.",
    status: 400,
  })
  assert.equal(legacyRaw.category, "attachment")
  assert.equal(legacyRaw.title, "Use one reference image at a time")

  const composerRaw = normalizeError({
    surface: "chat",
    requestId: "image-ref-3",
    raw: "Describe your image and attach at most one JPEG, PNG or WebP.",
  })
  assert.equal(composerRaw.category, "attachment")
  assert.equal(composerRaw.action, "edit")
})

test("a non-image reference for image generation says which files to remove", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "image-ref-invalid",
    code: "image_reference_invalid",
    status: 400,
  })
  assert.equal(error.category, "attachment")
  assert.equal(error.title, "Attach one image as the reference")
  assert.match(error.message, /jpeg, png or webp/i)
  assert.equal(error.action, "edit")
  assert.equal(error.retry, false)
})

test("3D model availability and build validation errors explain what to fix", () => {
  const unavailable = normalizeError({
    surface: "3d",
    requestId: "3d-model-plan",
    status: 403,
    raw: "That AI model isn’t available for 3D on your plan.",
  })
  assert.equal(unavailable.category, "model")
  assert.equal(unavailable.title, "That model isn't available for 3D")
  assert.match(unavailable.message, /available for 3D/i)
  assert.equal(unavailable.retry, false)
  assert.notEqual(unavailable.title, "Something went wrong")

  assert.equal(
    normalizeError({ surface: "3d", requestId: "m", code: "model_unavailable", status: 400 }).category,
    "model"
  )
  assert.equal(
    normalizeError({ surface: "3d", requestId: "moderated", code: "moderated", status: 400 }).title,
    "That description can't be built"
  )
  assert.equal(
    normalizeError({ surface: "3d", requestId: "no-prompt", status: 400, raw: "Describe what to build." }).title,
    "Describe what to build"
  )
  const noVision = normalizeError({
    surface: "3d",
    requestId: "no-vision",
    status: 422,
    raw: "Choose an AI model that can read pictures.",
  })
  assert.equal(noVision.category, "model")
  assert.equal(noVision.title, "That model can't read pictures")
  const unreadable = normalizeError({
    surface: "3d",
    requestId: "bad-picture",
    status: 422,
    raw: "That picture couldn't be read. Try another one.",
  })
  assert.equal(unreadable.category, "attachment")
  assert.equal(unreadable.action, "edit")
  assert.equal(
    normalizeError({ surface: "3d", requestId: "large", code: "too_large", status: 413 }).category,
    "too_long"
  )
  assert.equal(
    normalizeError({ surface: "3d", requestId: "gone", code: "not_found", status: 404 }).title,
    "That model is gone"
  )
  assert.equal(
    normalizeError({ surface: "3d", requestId: "guest", code: "guest_limited", status: 403 }).action,
    "signin"
  )
})

test("3D capacity and service failures are named instead of falling to unknown", () => {
  const capacity = normalizeError({
    surface: "3d",
    requestId: "3d-free",
    code: "free_capacity",
    status: 429,
    raw: "Free build access is at capacity right now. It resets at midnight UTC.",
  })
  assert.equal(capacity.category, "rate_limit")
  assert.equal(capacity.title, "Free 3D builds are at capacity")
  assert.equal(capacity.retry, true)

  const ip = normalizeError({
    surface: "3d",
    requestId: "3d-ip",
    code: "ip_limit",
    status: 429,
    raw: "There has been a lot of use from this network. Drafts still work, or try high quality again later.",
  })
  assert.equal(ip.category, "rate_limit")
  assert.equal(ip.title, "Too much use from this network")
  assert.equal(ip.retry, false)

  const global = normalizeError({ surface: "3d", requestId: "3d-global", code: "global_limit", status: 503 })
  assert.equal(global.category, "provider")
  assert.equal(global.title, "3D builds are unavailable right now")
  assert.equal(global.retry, true)

  const usage = normalizeError({ surface: "3d", requestId: "3d-usage", code: "usage_unavailable", status: 503 })
  assert.equal(usage.category, "usage")
  assert.equal(usage.title, "Your build allowance is unavailable")

  const upstream = normalizeError({ surface: "3d", requestId: "3d-upstream", code: "upstream", status: 502 })
  assert.equal(upstream.category, "provider")
  assert.equal(upstream.title, "The 3D build couldn't finish")
  assert.equal(upstream.retry, true)
})

test("an empty image prompt is an editable image error, not unknown", () => {
  const byCode = normalizeError({
    surface: "image",
    requestId: "image-prompt-1",
    code: "image_prompt_required",
  })
  assert.equal(byCode.category, "image")
  assert.match(byCode.title, /describe the image/i)
  assert.equal(byCode.action, "edit")
  assert.equal(byCode.retry, false)

  const byText = normalizeError({
    surface: "chat",
    requestId: "image-prompt-2",
    raw: "Describe the image you want to make.",
    status: 400,
  })
  assert.equal(byText.category, "image")
  assert.equal(byText.action, "edit")
})
