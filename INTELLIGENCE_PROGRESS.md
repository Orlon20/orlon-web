# Orlon intelligence & reliability overhaul — progress

Working document. Resumable after context compaction.
Branch: `backend-optimization` (pushed, one commit ahead of `origin/main`).
Nothing deployed. The private proxy change is implemented and tested but **not
deployed** — deploying it needs authorisation.

## Final state

| check | result |
|---|---|
| `npm test` | **396 passing, 0 failing** (session-1 baseline 350) |
| `npm run eval` | **118/118** deterministic cases, 15 categories |
| `npx tsc --noEmit` | clean |
| `next build` | clean |
| live answers, `orlon/auto` | **8/10** on the default subset (see below) |
| prompt A/B vs previous commit | card-replaces-answer fixed **0/2 → 2/2** |
| proxy test suite | **356 passing** (355 + 1 new), routing eval 97.8% unchanged |

## Where the intelligence actually lives

Three layers, and they fail differently:

1. **`~/orlon-new`** (this repo) — the app. Builds prompts, classifies intent,
   chooses tools, assembles context, streams, validates output.
2. **`~/orlon-web-cf`** — the private `WEB` worker behind `orlonPipelineStream`.
   Owns the base prompt, research, sources, Smart UI.
3. **`~/orlon-proxy-hotfix/proxy`** — the `quark-proxy` worker at
   `api.orlon.org`. Holds the OpenRouter key, enforces allowances, and **owns
   Orlon Auto routing**: `src/auto.js` (`chooseAuto`, `taskFor`, `depthFor`,
   `effortFor`, `qualityFor`).

Changes to (1) do not reach (2) or (3). That is why the two paths were audited
separately.

## Live measurements (real models, real routing)

Run against `https://api.orlon.org`, model `orlon/auto`, using the existing
public guest tier. No provider subscription was added.

### Default subset — 8/10 passed

| case | ttft | total | route | task/depth/effort |
|---|---|---|---|---|
| math | 3982ms | 4321ms | gemma-4-26b-a4b | reasoning/normal/medium |
| math-word | 1155ms | 1417ms | granite-4.0-h-micro | general/light/- |
| factual-stable | 695ms | 862ms | granite-4.0-h-micro | general/light/- |
| factual-no-fabrication | 1227ms | 1697ms | granite-4.0-h-micro | general/light/- |
| reasoning | 985ms | 3139ms | granite-4.0-h-micro | general/light/- |
| **code** | — | **13234ms** | gemma-4-26b-a4b | coding/normal/medium |
| **instruction-following** | 1430ms | 1793ms | granite-4.0-h-micro | general/light/- |
| revision | 1051ms | 1455ms | granite-4.0-h-micro | writing/light/- |
| followup-ordinal | 1008ms | 1258ms | granite-4.0-h-micro | general/light/- |
| no-sycophancy | 884ms | 2818ms | granite-4.0-h-micro | general/light/- |

Mean TTFT 1380ms, mean total 3199ms. Long-context recall passed separately
(1038ms).

### The two failures, both reproducible

**1. `code` returns an empty answer.** "Write a Python function that returns
the second largest number in a list" routed to `cloudflare/@cf/google/gemma-4-26b-a4b-it`
at coding/normal/medium, ran 13.2s, and reported `finish_reason: length` with
**zero characters of content**. Reproduced three times. The hidden reasoning
consumes the whole output budget and the person gets nothing.

Tested a retry at `effort: "low"` on the same route: **still empty**, 11.9s.
So lowering effort is not the lever for this failure; the route is out of room.

**2. `instruction-following` emits one bullet instead of three.** "Give me
exactly three bullet points… no introduction". Consistent across both prompt
variants, so it is a model limitation, not a prompt regression.

### What the routes tell us about "why ChatGPT feels better"

Every light everyday question went to a **free Cloudflare route**:
`ibm-granite-4.0-h-micro` or `gemma-4-26b-a4b`. They are fast (0.7–1.4s TTFT)
and free, and they are the reason Orlon is cheap. They are also the reason it
is unreliable:

- **Fabricated authorship, repeatedly.** "Who wrote the novel *The Seventh
  Lighthouse of Ardenmoor*?" (invented title) produced a confident author every
  time in six runs: Sarah J. Maas, Jenna Avery, Samantha Blackwell, Jenna L.
  Hartley, Morgan Le Fay, Elizabeth A. Woolard. A prompt instruction does not
  fix this; the model will confabulate.
- **Format following is unreliable** at this size.
- **One route cannot finish a coding answer at all** within the output budget.

This is the honest root cause of the founder's complaint, and it lives in the
Auto price/quality trade-off (`AUTO_PRICE_LIMIT`, `qualityFor`), not in this
repo.

### Prompt A/B (same messages, same route, different instructions)

`scripts/prompt-ab.mjs` runs the current prompt against the previous commit's,
pair by pair.

| case | baseline | current |
|---|---|---|
| concrete-recommendation (×2) | 0/2 | **2/2** |
| exact-three-bullets | 3/4 | 3/4 |
| unknowable | 2/2 | 2/2 |
| false-premise | pass | pass |
| invented-title | fail | fail |

The one reliable, repeatable prompt win: **a card used to replace the answer.**
Asked for a database recommendation, the old prompt produced a bare
`orlon-ui` compare block with no prose and no view; the current prompt states a
choice and why, in text, with the card supporting it. This held 2/2 against
0/2.

The failures that did **not** move are model limits, and are reported as such
rather than papered over.

Two of my own checks were wrong on the first pass (they required an ASCII
apostrophe, so a correct "I can't predict…" was scored as a failure). Fixed
before drawing any conclusion; the numbers above are after the fix.

## Defects found and fixed in this repo

| # | Defect | Evidence |
|---|---|---|
| 1 | Any lowercase message injected "casual and direct, low-ceremony" style. | fired on 19/24 probes |
| 2 | `"make it better"` injected the compare schema (~300 tok). | probe |
| 3 | `"help me choose a laptop"` offered a choices widget instead of answering. | probe |
| 4 | `"build me a tool to compare mortgages"` triggered web search. | probe |
| 5 | Search suppressed for any message ≤28 chars inside a conversation. | code + test |
| 6 | `"what is 2+2?"` classified as a reasoning turn. | probe |
| 7 | Revisions carried no preserve instruction. | probe |
| 8 | Adaptive UI contradicted the compare piece on the same turn (~500 tok). | code + test |
| 9 | A card replaced the answer instead of supporting it. | live A/B |
| 10 | Provider errors crossed the wire unsanitised. | code |
| 11 | Truncation could not be reported from `onFinish` (writer already closed). | test proves it |
| 12 | Anthropic BYOK capped at 4096 output tokens. | SDK default |
| 13 | History trimming could leave two consecutive user turns. | code + test |
| 14 | Memories with zero relevance were injected. | code + test |
| 15 | Empty answers reached the person as a dead end. | live, reproducible |
| 16 | `scripts/eval-100.mjs` / `latency-audit.mjs` could not run at all. | run |

## Defects found in the private layers (not deployed)

**`quark-proxy` (Orlon Auto routing) — implemented, tested, not deployed**

- A one-step calculation was routed `reasoning/normal` and given **medium**
  reasoning effort. Measured: 5.7s to the first visible token on "18% of 240".
  Fixed in `src/auto.js` (`depthFor`): pure arithmetic and unit conversions are
  `light`, which yields `low` effort. Word problems and proofs keep their room
  to think. New test in `test/auto.test.js`; full suite 356 passing; routing
  eval unchanged at 97.8%.
- **Not changed, needs an owner decision:** `AUTO_PRICE_LIMIT` and
  `qualityFor` make free Cloudflare routes win every light turn. That is what
  keeps Orlon cheap and also what makes it unreliable (see above). Changing it
  changes unit economics, so it is a decision, not a bug fix.
- `recordOutcome` counts an HTTP 200 with an empty body as a success, so a
  route that always returns nothing is never demoted. Fixing it needs the
  stream's *end* to be observed, which the proxy deliberately does not do
  (it pipes through to keep streaming). The app-side retry covers the symptom.

**`orlon-web-cf` (private WEB worker)** — inspected, no change made. Its
`model-capabilities.js` already strips unsupported parameters
(`adaptModelParams`) and reserves context per model. No conflicting
instructions found that the app can fix from here.

## Changes, by layer (this repo)

### Request understanding — `lib/orlon/context.ts`
Removed capitalisation-based style inference. Split one overloaded heuristic
into `isFollowUp` (continuity) and `isAnaphoric` (a real backward reference;
what gates search). Added `isRevision` with a preserve-only-what-was-asked
brief.

### Tool selection — `lib/orlon/intent.ts`, `lib/orlon/search-intent.ts`
One search decision; `classifyIntent` delegates to `needsWebSearch`. Building a
tool is not a lookup. Editing prefixes are recognised before current-fact words
inside pasted material. Unit conversions and textbook facts do not search.
Arithmetic is a light turn.

### Instructions — `lib/prompt/modules.ts`, `lib/prompt/build.ts`
Authority order stated in `CORE`. Completeness counterweight to the removed
concision bias. Concreteness rule. Unfamiliar-entity rule. `UI_BASE` says a
piece supports the answer and never replaces it. UI triggers narrowed. Adaptive
UI declines when a native piece already presents the answer. `draft` is not
offered for code tasks.

### Memory — `lib/orlon/memory-server.ts`
Zero-relevance notes dropped; style preferences always kept.

### Reliability — `app/api/chat/route.ts`, `orlon.ts`, `orlon-pipeline.ts`
- `lib/orlon/error-text.ts` (new): `redact()` + `safeUpstreamMessage()`, applied
  at every upstream boundary. Keys, bearer tokens, signed query values, stack
  frames and provider payloads never leave the server.
- `lib/orlon/stream-parts.ts` (new): truncation annotation injected into the
  encoded stream before the finish part. Tested for split chunks and for
  exactly-once emission.
- Empty answers retried once, bounded by a 20s budget (a slow deterministic
  failure is not retried into a second charge), replacing the first attempt in
  Orlon's copy so the question and charge stay single.
- Anthropic output budget 4096 → 8192.
- Partial answers saved on provider failure, not only on abort.
- `orlon-no-search` annotation: when a turn needed current information but the
  model cannot search, the person is told instead of being left to assume the
  answer is current.

## Before / after (deterministic, 10 representative messages)

| message | before | after |
|---|---|---|
| hi | 496 | 600 |
| what is 2+2? | 506 | 600 |
| explain TCP | 772 | 852 |
| make it better | 800 | 600 |
| latest iPhone price | 1099 | 878 |
| cover letter | 760 | 864 |
| compare D1/Turso/Neon | 1692 | 1264 |
| find changelog + helper | 798 | 878 |
| build mortgage tool | 1708 | 1497 |
| improve pasted paragraph | 893 | 933 |
| **average total** | **952** | **893** |
| **average turn-only** | **456** | **293** |

Standing 496 → 600 (+104 for the authority hierarchy and the three rules that
fixed measured failures). Turn prompt −36%.

## Evaluation tooling

- `npm run eval` — 118 deterministic cases, 15 categories. 37 fail on the
  previous commit, so it discriminates.
- `node scripts/live-eval.mjs` — real answers, routing, latency, tokens.
- `node scripts/prompt-ab.mjs --baseline=<worktree>` — paired prompt comparison
  with `--repeats`.
- `node scripts/latency-audit.mjs` — 0.115ms worst-case pre-token orchestration.

Live runs used the public guest tier, three messages per device: about 60
messages in total across all runs. That is the whole live budget spent.

## Remaining limitations (honest)

1. **Auto routes everyday questions to free, very small models.** That is the
   dominant cause of lower reliability than ChatGPT: intermittent fabrication,
   unreliable format following, and one route that cannot finish a coding
   answer. The lever is in `quark-proxy`, not here.
2. **Fabricated attributions are not fixed by prompting.** Observed six times
   out of six on one route. Needs either a stronger route or a verification
   step.
3. **Model quality across families is only partly measured.** Guests can reach
   free routes and Auto; they cannot select a paid family, so a like-for-like
   Claude/GPT/Gemini comparison was not possible without a provider key.
4. **The proxy routing fix is not deployed.** It is tested but changes live
   behaviour for every person, so it needs authorisation.
5. **Direct-path tools.** The app still sends `tools: {}`. Search on BYOK
   models depends on the provider's own plugin (OpenRouter only). Capability is
   now communicated honestly rather than silently absent.
6. **Truncation detection** relies on the provider reporting
   `finishReason: "length"`.
7. **Retries cost one message from the allowance.** Bounded to one attempt and
   only after a truncation of Orlon's copy, so no duplicate chat message; but
   the second generation is a second charge.

---

# Phase 3 — model quality and routing

## Where routing lives

`~/orlon-proxy-hotfix/proxy` (`quark-proxy`, api.orlon.org) owns Orlon Auto:
`src/auto.js`. Nothing in the app can change which model answers an `orlon/*`
turn.

## What was wrong

`qualityFor` scored *price* as a proxy for quality (`log10` of the output price)
and punished free routes by three points. `depthFor` called any general question
under 500 characters "light", and the light scoring rewarded free/cheap routes.
Together: every ordinary short question went to the cheapest route.

Measured live as a guest, every light question landed on `granite-4.0-h-micro`
or `gemma-4-26b-a4b`. Two failures reproduced:

- **`code`**: `finish_reason: length` with **zero content**, three times out of
  three, after 13s. The start probe counted `reasoning_content` as "started", so
  the empty answer was passed through as a success.
- **attribution**: asked who wrote an invented novel, six runs produced six
  different confident authors.

## Changes (quark-proxy, committed locally, NOT deployed)

- Three levels: `lightweight` (greeting, one calculation, a conversion only),
  `standard` (conversation, facts, advice, writing, explanations, coding up to
  normal depth), `advanced` (deep coding, real maths, multi-step analysis,
  anything verified). A short message is not automatically a simple task.
- `MODEL_PROFILES`: per-family priors for general, reasoning, coding, factual,
  instruction, tools and structured. Owner leaderboard scores and measured
  health override them; `cfg.quality` lets the dashboard replace a model.
- `AUTO_POLICIES`: `economy` (faithful reproduction of the old scoring),
  `balanced` (default), `premium`. None can raise the price ceiling.
- Free routes serve lightweight work only, and only when no paid route fits.
- Empty response protection: reasoning alone is not an answer; a stream that
  ends without content fails at the start probe so the existing retry moves on;
  the end of every stream is observed for empty/truncated and recorded.
- Health: empty answers weigh 2.5x a provider error, truncation 1.5x, and the
  penalty fades over a 45-minute bounded recovery.
- `needsVerification`: attributions and quoted titles raise the level and add a
  factual signal.

## Measured cost and quality (simulation on the real catalog)

`node test/evals/routing-cost.mjs` — 10 representative messages, 800 prompt +
350 answer tokens. Cost and *choice*, not answer quality.

| pool | policy | mean quality | $/1000 answers |
|---|---|---|---|
| guest | any | 1.5 | 0.053 |
| paid | economy | 6.05 | 0.146 |
| paid | balanced | **6.60** | **0.211** |
| paid | premium | 6.60 | 0.211 |

Projection (not a shipped setting): raising the price ceiling 2x gives q7.30 at
$0.90/1k; 8x gives q7.95 at $2.43/1k; 16x gives q8.20 at $3.96/1k.

**The price ceiling, not the policy, now limits quality.** Within it the best
affordable routes are a frontier small model or an open 120B.

## Live evaluation (14 + 6 cases, guest tier)

11/14 and 5/6. The guest pool is two Cloudflare routes, unchanged by design
(cost control), so guest answers did not improve. Failures: invented
attribution, empty coding answer, one bullet instead of three.

## Resume notes
- `npm test` / `npm run eval` / `npx tsc --noEmit` / `npx next build`.
- Live: `node scripts/live-eval.mjs`, `node scripts/prompt-ab.mjs --baseline=…`.
- Proxy: `cd ~/orlon-proxy-hotfix/proxy && node --test test/*.test.js`.
