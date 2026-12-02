# Orlon master overhaul — progress

Working document for context compaction. Branch `backend-optimization`.
Not deployed. Production deploys need explicit authorisation.

Preserve: 23 files of uncommitted UI work from the session
"Orlon frontend integration and audit" (chat-input/*, globals.css, header,
sidebar, landing, etc.). Never stage those hunks.

## 1. Reply persistence (highest priority) — FIXED, committed `3436d15`

**Root cause (verified):** `useChat` (`@ai-sdk/react` 1.2.12) batches message
updates with `experimental_throttle: 32` via `throttleit`. The final update is
deferred by a timer, but `mutateStatus("ready")` runs synchronously when the
stream closes. `use-chat-core.ts` saved the conversation on that status change,
so IndexedDB received the last *rendered* snapshot: missing the end of the
text and the `orlon-done` annotation that holds Orlon's final copy (the
renderer prefers `done.content`). The deferred update then completed the
screen, and nothing saved again. Reproduced in `tests/reply-persistence.test.mjs`
with the same throttle package.

Not causes (checked): WEB worker stores the full `finalReply` in its Durable
Object (no cap); server Supabase path is disabled in prod; retries truncate the
remote copy before re-asking, so no overwrite of a completed reply.

**Fix:**
- `lib/chat-store/messages/settle.ts` `withFinishedReply`: the save merges in
  the message `onFinish` received.
- Save again after `SETTLE_FLUSH_MS` (250ms) and on cleanup, covering
  stop/error (no onFinish, late text).
- Cross-device restore (`lib/orlon/legacy-chats.ts`): reply cap 50k → 200k
  (same as the stream's final copy), sources kept as `orlon-sources`.
- Repair (`lib/orlon/reply-repair.ts`): on account sync, a local reply shorter
  than Orlon's copy of the same message gets Orlon's text. Only lengthens.

**Verified:** 414/414 tests; tsc clean; live guest turn at localhost:3111 —
2,568 chars rendered while streaming, same 2,568 after refresh, IndexedDB has
`orlon-done`.

## Status of other sections
(see below as they progress)

## 4. Understanding people — committed `3046c5b`

Probe of 20 informal messages through `classifyIntent`/`needsWebSearch`:
- "is 7/11 going out of business" → classified **math** (7/11 as a fraction).
- "is chatgpt down" → no search (short-fragment rule).
- "whats the capital of australia", "how many ozs in a cup" → searched
  (spelling missed the stable-fact and unit rules).
- `sum → some` normalisation changed meaning.
- Follow-up "is it going out of business?" blocked by the anaphora gate.
Fixed with a shared `normalizeInformal`, a `DEVELOPMENTS` signal, unit list,
and a slash rule. 416/416 tests, eval 118/118.

WEB worker (`~/orlon-web-cf`) had the same 7/11 misreading in
`src/intent-engine.js`. **That file is untracked work from another session**,
so the fix is applied there but left uncommitted (plus a test in
`test/intelligence.test.js`). Worker suite 306/306.

## Checked, no change needed
- §6 follow-ups: already an in-answer `followups` block (no extra model call),
  in the person's voice, skipped for short answers (`lib/prompt/modules.ts`).
- §15 first-tap send: `composer-send-button.tsx` already acts on touch
  pointer-up and keeps keyboard focus.
- Mobile 375px chat (live): no horizontal overflow; header/composer clear of
  content; restored reply identical after refresh.

## Not done yet (honest)
Sections 3, 5, 7–14, 16–28 of the brief were not worked in this pass beyond
the above. Known open items carried from Phase 3: guest/free Auto routes write
formulaic answers ("In summary…") and can fabricate attributions — a routing
and price-ceiling decision in `quark-proxy`, not an app fix. No live paid
evaluation was run in this pass ($0 of the $0.50 budget used; one guest turn).
`next build` not run: a `next dev` is live in this folder (see memory note).
Nothing deployed.
