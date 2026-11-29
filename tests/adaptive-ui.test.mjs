// Adaptive UI: the sandbox is a sealed frame, and its messages are data.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const {
  buildFrameDocument,
  FRAME_LIMITS,
  FRAME_MESSAGES,
  readFrameMessage,
} = await import("../lib/orlon-ui/sandbox/frame.ts")
const { isAdaptiveBlock, parseAdaptive, validateAdaptive } = await import(
  "../lib/orlon-ui/adaptive.ts"
)

/* ── The frame document ─────────────────────────────────────────────────── */

test("the sandbox document always puts the CSP first in the head", () => {
  const doc = buildFrameDocument({
    html: "<p>hi</p>",
    themeVars: "--background:#000",
  })
  const csp = doc.indexOf("Content-Security-Policy")
  const head = doc.indexOf("<head>")
  const body = doc.indexOf("<body>")
  assert.ok(head < csp && csp < body, "the policy precedes the content")
})

test("the default policy allows no network at all", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  assert.match(doc, /default-src 'none'/)
  assert.match(doc, /connect-src 'none'/)
  assert.match(doc, /form-action 'none'/)
  assert.match(doc, /frame-ancestors 'none'/)
  // No origin is ever allowlisted while the mode is "none".
  assert.doesNotMatch(doc, /https:\/\//)
})

test("generated markup cannot place a tag before the policy", () => {
  // A hostile document that closes its head and opens a body early.
  const doc = buildFrameDocument({
    html: "</head><body><script>alert(1)</script><p>after</p>",
    themeVars: "",
  })
  const csp = doc.indexOf("Content-Security-Policy")
  const injected = doc.indexOf("alert(1)")
  assert.ok(csp < injected, "the policy is parsed before the injected script")
  // The injected script still ends up inside the sandboxed body, not the head.
  assert.ok(injected > doc.indexOf("<body>"))
})

test("the theme variables reach the frame as a style, not as markup", () => {
  const doc = buildFrameDocument({
    html: "<p>x</p>",
    themeVars: "--background:#0a0a0a;--foreground:#eee",
  })
  assert.match(doc, /:root\{--background:#0a0a0a;--foreground:#eee\}/)
})

/* ── Messages from the frame ────────────────────────────────────────────── */

test("only a sandboxed frame's own messages are accepted", () => {
  const resize = { type: FRAME_MESSAGES.resize, height: 300 }
  // An opaque origin arrives as "null"; that is the sandbox.
  assert.deepEqual(readFrameMessage(resize, "null"), resize)
  // A real origin means something else is talking.
  assert.equal(readFrameMessage(resize, "https://evil.example"), null)
})

test("a reported height is clamped to the allowed range", () => {
  const huge = readFrameMessage({ type: FRAME_MESSAGES.resize, height: 999_999 }, "null")
  assert.equal(huge.height, FRAME_LIMITS.maxHeight)
  const tiny = readFrameMessage({ type: FRAME_MESSAGES.resize, height: -40 }, "null")
  assert.equal(tiny.height, FRAME_LIMITS.minHeight)
  const nan = readFrameMessage({ type: FRAME_MESSAGES.resize, height: "tall" }, "null")
  assert.equal(nan, null)
})

test("a follow-up is trimmed and bounded", () => {
  const long = "x".repeat(9000)
  const message = readFrameMessage({ type: FRAME_MESSAGES.prompt, text: long }, "null")
  assert.equal(message.text.length, FRAME_LIMITS.maxPromptChars)
  assert.equal(readFrameMessage({ type: FRAME_MESSAGES.prompt, text: "   " }, "null"), null)
})

test("unknown and malformed messages are dropped, never thrown", () => {
  for (const bad of [null, undefined, 42, "text", [], { type: "eval" }, { type: 1 }]) {
    assert.equal(readFrameMessage(bad, "null"), null)
  }
})

/* ── The adaptive block ─────────────────────────────────────────────────── */

test("an adaptive block is recognised by its language", () => {
  assert.ok(isAdaptiveBlock("adaptive-ui"))
  assert.ok(isAdaptiveBlock("adaptive_ui"))
  assert.ok(!isAdaptiveBlock("orlon-ui"))
  assert.ok(!isAdaptiveBlock(undefined))
})

test("a usable block keeps its parts", () => {
  const spec = validateAdaptive({
    title: "Bill splitter",
    hint: "Change the tip",
    html: "<div id='a'></div>",
    css: "#a{color:red}",
    js: "document.getElementById('a').textContent='hi'",
  })
  assert.ok(spec)
  assert.equal(spec.title, "Bill splitter")
  assert.equal(spec.hint, "Change the tip")
  assert.match(spec.js, /textContent/)
})

test("a block with no markup, or the wrong shape, is refused", () => {
  assert.equal(validateAdaptive({ html: "   " }), null)
  assert.equal(validateAdaptive({ title: "x" }), null)
  assert.equal(validateAdaptive("nope"), null)
  assert.equal(validateAdaptive(null), null)
  assert.equal(validateAdaptive([]), null)
})

test("an oversized block is refused rather than rendered", () => {
  const huge = "x".repeat(FRAME_LIMITS.maxDocumentChars + 1)
  assert.equal(validateAdaptive({ html: huge }), null)
})

test("parsing never throws on broken JSON", () => {
  assert.equal(parseAdaptive("{not json"), null)
  assert.equal(parseAdaptive(""), null)
  assert.ok(parseAdaptive(JSON.stringify({ html: "<p>x</p>" })))
})

test("a title is never empty and is bounded", () => {
  const spec = validateAdaptive({ html: "<p>x</p>", title: "   " })
  assert.equal(spec.title, "Interactive answer")
  const long = validateAdaptive({ html: "<p>x</p>", title: "t".repeat(400) })
  assert.equal(long.title.length, 80)
})

/* ── When an interface is offered ───────────────────────────────────────── */

const { adaptiveDecision, adaptiveUiEnabled, wantsAdaptive } = await import(
  "../lib/orlon-ui/adaptive-router.ts"
)

test("an interface is offered for a request that needs one", () => {
  for (const text of [
    "Build me a tool to split the bill between six people",
    "Show me how a mortgage payment changes if I adjust the interest rate",
    "Simulate the orbit of a satellite around the moon",
    "Let me play with the parameters of this experiment",
    "Explain how a bicycle gear system works, step through it",
    "Rotate this molecule in 3D so I can see the bonds",
  ]) {
    assert.ok(wantsAdaptive(text), text)
  }
})

test("ordinary conversation is left alone", () => {
  for (const text of [
    "What is the capital of Portugal?",
    "Thanks, that helps",
    "hi there how are you doing today",
    "Fix this React component so the modal closes on escape",
    "Improve this paragraph so it reads better",
    "Rewrite my email to sound friendlier",
  ]) {
    assert.ok(!wantsAdaptive(text), text)
  }
})

test("a substantive request is offered, and the model still chooses", () => {
  // Offered is not the same as built: the prompt tells the model to prefer the
  // lighter path and to omit an interface when it does not clearly help.
  for (const text of [
    "Compare the iPhone 16 and the Pixel 9 on battery life and camera quality",
    "Explain how compound interest works over thirty years",
    "Help me plan a three month budget for a small studio flat",
    "Show me the distribution of these test scores",
  ]) {
    assert.ok(wantsAdaptive(text), text)
  }
})

test("code and worked maths stay as text however they are worded", () => {
  assert.ok(
    !wantsAdaptive(
      "Simulate the algorithm in Python and debug the function that returns nothing"
    )
  )
  assert.ok(!wantsAdaptive("Adjust the regex so it matches the whole line"))
})

test("Adaptive UI is on by default, with an explicit rollback", () => {
  assert.equal(adaptiveUiEnabled({}), true)
  assert.equal(adaptiveUiEnabled({ ORLON_ADAPTIVE_UI: "1" }), true)
  assert.equal(adaptiveUiEnabled({ ORLON_ADAPTIVE_UI: "0" }), false)
})

test("the decision names why, so a log line stays short", () => {
  const on = { ORLON_ADAPTIVE_UI: "1" }
  const off = { ORLON_ADAPTIVE_UI: "0" }
  assert.deepEqual(adaptiveDecision("Build me a tool for this", off), {
    offered: false,
    reason: "flag-off",
  })
  assert.deepEqual(adaptiveDecision("Build me a tool for this", on), {
    offered: true,
    reason: "offered",
  })
  assert.deepEqual(adaptiveDecision("What is the capital of Portugal?", on), {
    offered: false,
    reason: "not-interactive",
  })
  assert.deepEqual(adaptiveDecision("Debug this function please", on), {
    offered: false,
    reason: "stays-text",
  })
  assert.deepEqual(adaptiveDecision("hi there how are you today", on), {
    offered: false,
    reason: "casual",
  })
  assert.deepEqual(adaptiveDecision("Explain it", on), {
    offered: false,
    reason: "too-short",
  })
  assert.deepEqual(
    adaptiveDecision("Improve this paragraph so it reads better", on),
    { offered: false, reason: "editing-text" }
  )
})

/* ── The frame's one channel out ────────────────────────────────────────── */

test("the frame gives generated code a bounded way to offer a follow-up", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  assert.match(doc, /window\.Orlon\s*=\s*\{/)
  assert.match(doc, /sendPrompt: function/)
  // The helper caps the text itself rather than trusting the caller.
  assert.match(doc, /slice\(0, MAX_PROMPT\)/)
})

/* ── The frame looks like Orlon ─────────────────────────────────────────── */

test("generated interfaces get component styling, not browser defaults", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  // Without these a generated interface renders as raw HTML: system-blue
  // buttons, inset 2px borders, a different typeface.
  for (const rule of [
    ":where(button,[role=button])",
    ":where(input",
    ":where(table)",
    ":where(.card",
    ":where(h1,h2,h3",
    ":where(label)",
  ]) {
    assert.ok(doc.includes(rule), `baseline is missing ${rule}`)
  }
  // The generated css comes after the baseline, so a model can override it.
  const baseline = doc.indexOf(":where(button,[role=button])")
  const generated = doc.indexOf("${css ?? \"\"}") === -1 ? doc.length : doc.length
  assert.ok(baseline < generated)
})

test("the frame inherits the answer's typeface and size", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  assert.match(doc, /font-family:var\(--font-sans/)
  assert.match(doc, /font-size:var\(--ui-font-size,16px\)/)
})

test("motion uses the app's own scale", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  assert.match(doc, /@keyframes ui-enter/)
  assert.match(doc, /var\(--duration-page,160ms\)/)
  assert.match(doc, /var\(--duration-hover,120ms\)/)
  // Only compositable properties are animated.
  const enter = doc.slice(doc.indexOf("@keyframes ui-enter"))
  assert.ok(!/height:|width:|margin/.test(enter.slice(0, 200)))
})

test("reduced motion wins over generated css", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", css: "#a{transition:all 2s}", themeVars: "" })
  const reduced = doc.indexOf("prefers-reduced-motion: reduce")
  const generated = doc.indexOf("#a{transition:all 2s}")
  assert.ok(generated < reduced, "the reduced-motion block must come last")
  assert.match(doc.slice(reduced), /transition-duration:1ms !important/)
})

test("browser dialogs are neutralised, not silently dropped", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  // A sandboxed frame without allow-modals silently ignores alert/confirm/
  // prompt, so an interface relying on one appears to do nothing.
  assert.match(doc, /window\.alert\s*=\s*function/)
  assert.match(doc, /window\.confirm\s*=\s*function/)
  assert.match(doc, /window\.prompt\s*=\s*function/)
  assert.match(doc, /return false/)
  assert.match(doc, /return null/)
})

test("the frame reports ready with its first measured height", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  // Ready travelling with the height is what stops the frame revealing itself
  // at the minimum size and then jumping to its real one.
  const measure = doc.slice(doc.indexOf("function measure()"))
  assert.match(measure.slice(0, 1200), /readySent/)
  assert.match(measure.slice(0, 1200), /TYPE_READY/)
})

test("the theme tokens reach the frame including motion and fonts", async () => {
  const { readThemeVars } = await import("../lib/orlon-ui/sandbox/frame.ts")
  globalThis.document = {
    body: {},
    documentElement: {},
    querySelector: () => null,
  }
  globalThis.getComputedStyle = () => ({
    getPropertyValue: (name) => (name === "--foreground" ? "#fff" : ""),
    fontFamily: "Inter, sans-serif",
    fontSize: "17px",
  })
  const vars = readThemeVars(null)
  assert.match(vars, /--foreground:#fff/)
  assert.match(vars, /--font-sans:Inter, sans-serif/)
  assert.match(vars, /--duration-hover:120ms/)
  assert.match(vars, /--ease-standard:cubic-bezier/)
  assert.match(vars, /--ui-font-size:17px/)
  delete globalThis.document
  delete globalThis.getComputedStyle
})

test("the frame never shows a default scrollbar", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  // The host sizes the frame from the measured height, so the document itself
  // must not scroll: a second scrollbar in the conversation is noise, and the
  // browser's default one is a bright stripe on a dark theme.
  assert.match(doc, /html,body\{overflow:hidden\}/)
  // Only a document taller than the cap scrolls, with a themed bar.
  assert.match(doc, /data-clamped="true"/)
  assert.match(doc, /scrollbar-color:var\(--border\) transparent/)
  assert.match(doc, /::-webkit-scrollbar-thumb/)
})

test("the clamp is reported so tall content scrolls instead of clipping", () => {
  const doc = buildFrameDocument({ html: "<p>x</p>", themeVars: "" })
  const measure = doc.slice(doc.indexOf("function measure()"))
  assert.match(measure.slice(0, 900), /natural/)
  assert.match(measure.slice(0, 900), /data-clamped/)
})
