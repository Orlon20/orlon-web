# Deploy — 2026-12-19: 3D Creator default model fix, TokenRouter Code gateway fixes

| Worker | Active version | Source | Previous version |
|---|---|---|---|
| `orlon-v3-prod` | `80709354-08d3-4ccb-a7c3-5bc4a63af2dd` | clean worktree `~/.cache/orlon-deploy-polish` @ `5d9dc62` | `5d859d60-2767-4cee-9178-23a854947596` |

- 3D Creator omits the default picker model (not present in the legacy 3D catalog) and normalizes 3D availability, validation, capacity, and provider errors.
- Orlon Code gateway resolves the dashboard TokenRouter key for catalog fetches, strips unsupported `prompt_cache_*` request fields for TokenRouter, and maps upstream failures to desktop-safe codes without provider text.
- Fixed unhandled rejected promises in gateway catalog and metadata fetchers.
- Checks: web `npm test` 760 pass / 3 skipped / 0 fail; `npx tsc --noEmit` clean; ESLint clean for changed code; production build + deploy; `scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 5d859d60-2767-4cee-9178-23a854947596 --name orlon-v3-prod
```

---

# Latest deploy — 2026-12-19: memory and preference state hardening

`orlon-v3-prod` is now `d479c8fd-a7ac-4cb5-bc68-1974fea658b3`, built from `main` @ `039dc45` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `bd877186-4868-49a7-b7fb-7a56c2250b5e`.

- Chat and Settings now share one account memory scope (`user-<username>` / `guest`); name/fact extraction and
  forget parsing no longer capture ordinary facts or oversized filler, and delete/clear/forget only remove the
  intended notes.
- Memory PATCH/DELETE return 503 when the cloud store is unreachable (GET can still fall back to on-device),
  Settings mirrors local changes only after the server succeeds, and browser local notes are ignored when the
  server explicitly reports memory off.
- Preferences fall back to an account-scoped, validated local key; authenticated writes are serialized per
  account with per-key version guards, and guest layout/cookie mirrors never leak into account-scoped copies.
- About-you handles non-JSON 422 responses; MartLLM catalog tests fail if the static catalog is empty and check
  namespaced id collisions directly.

Checks: clean-worktree tests 764 pass (3 skipped), tsc, deploy isolation 3/3, production build + deploy,
`node scripts/smoke-prod.mjs` passed. The working tree's in-progress usage-reservation/API-spend changes were
kept out of this commit; only the audit fixes were staged. Visual check not run (Chrome DevTools unavailable).

```bash
cd /home/john/orlon-new && npx wrangler rollback bd877186-4868-49a7-b7fb-7a56c2250b5e --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: suggestion pill hover tint is instant

`orlon-v3-prod` is now `bd877186-4868-49a7-b7fb-7a56c2250b5e`, built from `main` @ `8d7f84c` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `b2019748-da3d-4fea-94d1-67e15b328b26`.

- Suggestion pill glyphs (3D Studio cube and the other category icons) now switch to their hover tint instantly
  instead of easing in over 120ms. The pill background still transitions smoothly.

Checks: tests 758 pass (3 skipped), tsc, production build + deploy, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback b2019748-da3d-4fea-94d1-67e15b328b26 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: settings, usage and selector UI polish

`orlon-v3-prod` is `b2019748-da3d-4fea-94d1-67e15b328b26`, built from `main` @ `21640cc` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `201c720e-2c0d-4fd0-82eb-b5e13e618a3c`.

- Usage settings: every allowance shares one card shell with a larger remaining-share figure, a calmer promo grid,
  icon tiles for streak and banked resets, a tidier reset confirmation and a clearer Compare plans link.
- Settings panels: shared add form and error banner across Memory, About you and Adaptive replies; hoverable list
  rows, consistent danger-action styling, icons for empty states.
- Selector: model-row-shaped loading skeleton in the menu; usage dialog gets a plan pill, 1.5px meters and calmer
  skeleton rows.

Checks: clean-worktree tests 758 pass (3 skipped), tsc, production build + deploy, `node scripts/smoke-prod.mjs`
passed. Visual check not run (Chrome DevTools still unavailable). The working tree's in-progress API spend view
changes were kept out of this commit; the usage/selector polish was committed against `main` without them.

```bash
cd /home/john/orlon-new && npx wrangler rollback 201c720e-2c0d-4fd0-82eb-b5e13e618a3c --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: model selector loading placeholder shaped like the label

`orlon-v3-prod` is `201c720e-2c0d-4fd0-82eb-b5e13e618a3c`, built from `main` @ `f2ccdaf` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `5d016f01-1c57-43d9-ae23-61c787d7639d`.

- Selector loading placeholder now mirrors the real label footprint (small rounded icon block + text bar) instead
  of a single flat pill, so the trigger keeps its shape when the chat's model resolves.

Checks: clean-worktree tests 758 pass (3 skipped), tsc, production build + deploy, `node scripts/smoke-prod.mjs`
passed. Visual check not run (Chrome DevTools still unavailable).

```bash
cd /home/john/orlon-new && npx wrangler rollback 5d016f01-1c57-43d9-ae23-61c787d7639d --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: model selector no longer flashes the default model on chat reload

`orlon-v3-prod` is `5d016f01-1c57-43d9-ae23-61c787d7639d`, built from `main` @ `8434f09` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `c914f9fc-3e94-4b0f-84fe-6a54a4810977`.

- While a saved chat is loading, `selectedModel` is only the default fallback (GLM 5.3 Flash). The picker now
  stays in a neutral loading skeleton until the chat's real model arrives, instead of briefly painting the live
  default entry (label + Z.ai logo).
- The picker remembers its label per chat (`orlon:model-label:<chatId>`) as well as globally, so reloads show that
  chat's last label from the first frame.

Checks: clean-worktree tests 758 pass (3 skipped), tsc, production build + deploy, `node scripts/smoke-prod.mjs`
passed. Live `/api/models` unchanged: 10 rows, no `orlon/auto`, GLM 5.3 Flash present, every row has `iconUrl`.
Visual check of the reload transition was not run (no Chrome DevTools connection this session).
Note: D1 `martllm_models` still has `martllm:deepseek/deepseek-v4.1-flash-1214` and
`martllm:z-ai/glm-5.3-flash` at tier `off`; re-enable in Admin → Models to serve them.

```bash
cd /home/john/orlon-new && npx wrangler rollback c914f9fc-3e94-4b0f-84fe-6a54a4810977 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: retired Auto label, maker logos, metered backups, settings polish

`orlon-v3-prod` is now `c914f9fc-3e94-4b0f-84fe-6a54a4810977`, built from `main` @ `e3932c2` in a clean worktree
(`~/.cache/orlon-deploy-polish`). Previous: `b661e285-fe37-43ef-b9ed-da8ac4927ec6`.

- Retired `orlon/auto` never appears from a remembered picker label or saved chat, even before the catalog loads.
- Maker logos map short slugs (`z-ai`→`zai-org`, `deepseek`→`deepseek-ai`, `minimax`→`minimaxai`, `meta-llama`→`meta`,
  `stepfun-ai`→`stepfun`), and catalog models get `/api/orlon/logo/<slug>` when they lack one.
- Metered MartLLM Chat sends approved in-cap, same-or-lower-tier, no-pricier backup models in `models` so a
  `400 max_price_exceeded` can fall through inside Orlon's curation and price rails.
- Personalization, Memory and Usage settings share page/empty-state/usage-meter primitives, consistent card groups,
  and promotional allowances labelled as requests (`x of y requests used`) in settings and the usage dialog.

Checks: clean-worktree tests 755/755 pass (3 skipped), deploy isolation 3/3, tsc, production build, bundled Worker
metered binding test passes, `node scripts/smoke-prod.mjs` passed. Live `/api/models` has `iconUrl` for every row;
`/api/orlon/logo/{z-ai,deepseek,minimax,...}` all return 200.
Note: D1 `martllm_models` currently has `martllm:deepseek/deepseek-v4.1-flash-1214` and
`martllm:z-ai/glm-5.3-flash` at tier `off` (last admin write 05:20 UTC), so turn them back on in Admin → Models
before expecting them in Chat/Code.

```bash
cd /home/john/orlon-new && npx wrangler rollback b661e285-fe37-43ef-b9ed-da8ac4927ec6 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-19: quark-proxy multi-model metered MartLLM + promo windows, no Auto listing

`quark-proxy` is now `f7fe0686-3764-4f59-a62d-86a5b465be5f`, built from the `proxy-do-hotfix` baseline
(`e8b631d`) plus a selective metered/promo port (commit `2403594`) in
`/tmp/opencode/proxy-deploy`. Previous: `2f380087-08f0-4756-b8c2-d37b552b3b7c`.

- Multi-model metered web chat: any `martllm:` id resolves via the V3 catalog `?selected=` lookup
  (previously only the exact DeepSeek 1214 id worked, so other MartLLM models failed with
  "That model isn't available"). 3D builds accept the same selected metered models.
- Promotional models get their own per-account request window (reserve/settle/refund) in chat and
  Code, with plan boosts (Free base, Plus/Go x1.25, Pro x1.5); `/v1/models`, `/v1/code/models`,
  `/v1/usage` and the admin promo endpoints expose them.
- Orlon Auto (`orlon/auto`) is no longer listed by `/v1/models` or the Code catalog, so it cannot
  flash in the selector. (Explicit `orlon/auto` chat requests still route internally for old clients.)
- Hotfix behavior preserved: CODE_WEB, updates, staging/Turnstile, rate limits, workersAiOnly,
  chatWeights/unlimited, five-hour window, free-today/global pools, reservations/idempotency.

Checks: `node --check` on all touched files, proxy tests 427/427 pass. Live `api.orlon.org/v1/models`
verified: no `orlon/auto`, no `automatic` flag. Web smoke passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 2f380087-08f0-4756-b8c2-d37b552b3b7c --name quark-proxy
```

---

# Latest deploy — 2026-12-19: Orlon Auto removed, GLM 5.3 Flash back, admin polish

`orlon-v3-prod` is now `b661e285-fe37-43ef-b9ed-da8ac4927ec6`, built from `main` @ `4caddb2` in a clean worktree
(`~/.cache/orlon-deploy-autoremove`). Previous: `12b35112-18e2-4152-a0a3-d1f99b7d1d8d` (promo grouping deploy).

- Orlon Auto (`orlon/auto`) is completely gone from the web app: the default model is now
  `martllm:z-ai/glm-5.3-flash`, catalog/Code routes filter Auto out, Auto hedge/fallbacks and the Workers AI
  backup call are removed, and chats saved on Auto fall back to the default model.
- MartLLM GLM 5.3 Flash (`martllm:z-ai/glm-5.3-flash`) is back in the static catalog (model adder + selector).
- Admin: model-row truncation fixed (names/ids no longer crushed by row controls) plus a polish pass across
  users, diagnostics, payments, settings, analytics, keys and shared admin UI (labels, titles, touch targets).

Checks: deploy isolation passed (part of `deploy:prod`), 748 tests pass (3 skipped), tsc, production build,
`node scripts/smoke-prod.mjs` passed after deploy. Live `/api/models` verified: no `orlon/auto`, GLM 5.3 Flash present.
Note: `quark-proxy` still serves `orlon/auto` upstream; the web app filters it client-side.

```bash
cd /home/john/orlon-new && npx wrangler rollback 12b35112-18e2-4152-a0a3-d1f99b7d1d8d --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: Membership sidebar tab

`orlon-v3-prod` is now `d80dedf1-d7bb-4900-b587-97a757b8e6e8`, built from `main` @ `35082fc` in a clean worktree
(`~/.cache/orlon-deploy-membership`). Previous: `4fc9033d-7348-496a-83a0-45b5ac0482d8`.

- The pricing tab in the sidebar, collapsed rail and mobile drawer is now named Membership.

Checks: deploy isolation 3/3, 723/723 tests (3 skipped), tsc, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 4fc9033d-7348-496a-83a0-45b5ac0482d8 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: lower-tier pricing fix and sidebar Plans tab

`orlon-v3-prod` is now `4fc9033d-7348-496a-83a0-45b5ac0482d8`, built from `main` @ `5579f09` in a clean worktree
(`~/.cache/orlon-deploy-plans`). Previous: `456a5ef6-1608-4124-b945-14b57e4cc3a9`.

- Pricing: lower tiers are shown as "Included in your plan" (disabled), so a Pro member no longer sees
  "Manage on Ko-fi" on the Plus card; the Ko-fi link remains on the current plan / membership panel.
- Sidebar: Plans is a nav tab (expanded sidebar, collapsed rail and mobile drawer) linking to `/upgrade`.

Checks: deploy isolation 3/3, 723/723 tests (3 skipped), tsc, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 456a5ef6-1608-4124-b945-14b57e4cc3a9 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: one combined Daily usage bar

`orlon-v3-prod` is now `456a5ef6-1608-4124-b945-14b57e4cc3a9`, built from `main` @ `81c0fd3` in a clean worktree
(`~/.cache/orlon-deploy-usage2`). Previous: `259807ce-7107-400a-8699-1727d3d27695`.

- Daily usage is one card with a single combined progress bar (limited by the allowance with the least left) and a
  breakdown of shared allowance, images and 3D builds underneath.

Checks: deploy isolation 3/3, 723/723 tests (3 skipped), tsc, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 259807ce-7107-400a-8699-1727d3d27695 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: Daily usage section

`orlon-v3-prod` is now `259807ce-7107-400a-8699-1727d3d27695`, built from `main` @ `78e9ea6` in a clean worktree
(`~/.cache/orlon-deploy-usage`). Previous: `86e959e3-2fb4-433d-9bca-f37dff417cbb`.

- Usage settings combines Shared daily allowance, Images and 3D models into one Daily usage section.

Checks: deploy isolation 3/3, 723/723 tests (3 skipped), tsc, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 86e959e3-2fb4-433d-9bca-f37dff417cbb --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: pricing polish, promo requests, shared curation

`orlon-v3-prod` is now `86e959e3-2fb4-433d-9bca-f37dff417cbb`, built from `main` @ `3a78f03` in a clean worktree
(`~/.cache/orlon-deploy-20261218b`) with reflinked `node_modules`. Previous: `6804674c-1ff6-4c0f-bccc-bfb60dee08c8`.

- Pricing: Free is always shown as Included (never "Manage on Ko-fi"); 3-column plan grid; accurate Ko-fi email
  verification copy for active members.
- Promotional model allowances are labelled and counted in requests across admin, usage meters, Code errors and proxy.
- Also includes shared Chat/Code model curation and Auto fallback.

Checks: deploy isolation 3/3, 723/723 tests (3 skipped), tsc, `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 6804674c-1ff6-4c0f-bccc-bfb60dee08c8 --name orlon-v3-prod
```

---

# Prev deploy — 2026-12-18: contextless edit fix and Auto routing

`orlon-v3-prod` is now `abe0b206-22d1-4369-9ea3-622ffbbbbdf8`, built from `main` @ `5bc9a5e` in a clean worktree
(`~/.cache/orlon-deploy-20261218`) with reflinked `node_modules`. The working folder's uncommitted changes (promo
and Auto-fallback work in progress) were not deployed. Previous: `604ec93b`.

- A fresh-chat "expand it as much as you can" no longer triggers a web search or lets the model expand its own
  guidelines; it asks what to expand.

Checks: deploy isolation 3/3, 720/720 tests (3 skipped), tsc. After deploy, `node scripts/smoke-prod.mjs` failed
only on `/api/models`: the proxy's `/v1/models` returns no `orlon/auto` for guests because no guest-allowed
Cloudflare model is currently in the catalog (pre-existing; all other smoke checks passed).

`quark-proxy` is now `5f782030-f3cb-412f-b056-9a5b484977bb` (`proxy-do-hotfix` @ `e8b631d`, clean worktree;
previous `188f7382`), with logic-puzzle classification, the "gym 3 times" arithmetic false positive removed, and
profiles for the remaining catalog families. Auto tests 40/40, routing eval 92/92.

```bash
cd /home/john/orlon-new && npx wrangler rollback 604ec93b-8e89-4388-82dc-13cddf3cc6f3 --name orlon-v3-prod
cd /tmp/opencode/proxy-deploy/proxy && /home/john/orlon-new/node_modules/.bin/wrangler rollback 188f7382-5436-4b9e-8c2c-5ab6ba0a5031 --name quark-proxy
```

---

# Prev deploy — 2026-12-16: MartLLM backup models

`orlon-v3-prod` is now `351f2bfa-b18d-4e5d-b82c-4a4b9106f16d`, built from `martllm-backups` @ `9c3aa84`: the live
baseline `3cceb16` (PR #13) plus one commit, in a clean worktree under `~/.cache/orlon-deploy-backups` with its own
reflinked `node_modules`. The working folder's uncommitted changes were not deployed. Previous: `33a1fee0`.

- Chat and Code requests to MartLLM name four backup models in `models` (Qwen 3.7 Flash, Gemini 3.8 Flash,
  DeepSeek V4.1 Flash 1017, MiniMax M3), so a model nobody sells within the key's minimum discount
  (`400 max_price_exceeded`) is answered by the next one instead of failing.
- The download page no longer animates the detected-platform swap on load.

Checks: 702/702 tests, deploy isolation, tsc. After deploy: `node scripts/smoke-prod.mjs` passed.

```bash
cd /home/john/orlon-new && npx wrangler rollback 33a1fee0-75a6-471e-a8d5-ba6879e0d63f --name orlon-v3-prod
```

---

# Latest change — 2026-12-11: three free Cloudflare models

`quark-proxy` is now `973f0c28-0d05-49f5-b3bd-96c683d7f1b8` (`proxy-do-hotfix` @ `be0ee9f`, previous `cd7d74f0`):
Workers AI's gpt-oss-20b in the catalog, and `POST /v1/console/models/tier {id, tier}`, which changes one model's
tier and nothing else. With it the owner made these free for everyone, guests included (about $0.0003–0.0006 a
reply, no daily cap): `cloudflare/@cf/openai/gpt-oss-20b`, `cloudflare/@cf/google/gemma-4-26b-a4b-it`,
`cloudflare/@cf/mistralai/mistral-small-3.1-24b-instruct`. All three answered as a guest in 0.5–1.4s. The free
Cloudflare gpt-oss-20b now stands in for the Plus-only Groq route of the same model.

To hide any of them again, set its tier to `off` (the same call with `"tier":"off"`), using the Next server's
`ORLON_ADMIN_KEY`. Rolling the Worker back keeps the tiers but drops the gpt-oss-20b route.

---

# Latest deploy — 2026-12-11: API keys page, Groq, faster search, design polish

| Worker | Active version | Source | Previous version |
|---|---|---|---|
| `quark-proxy` | `cd7d74f0-d40e-49c1-9cea-95432e9085ab` | `~/orlon-proxy-hotfix` `proxy-do-hotfix` @ `b86be63` | `ef2ce78c-3b6b-4f39-95ec-4f00883fecc3` |
| `orlon-web` | `9f3e2c40-d587-41e3-bc3a-d65d1daeaa23` | `~/orlon-web-cf` `master` @ `677d3bf` | `5a30d9b9-7eb9-42d5-b7c6-3d05fcbabc5f` |
| `orlon-v3-prod` | `f6154d85-68cd-4f03-a3cb-b79cdf5734dd` | `chat-polish` @ `ab1cae6` | `eeb32500-b8f0-4af4-a678-beafd7718699` |

- API: provider keys can be set from Admin → Controls → API keys (owner only, encrypted, write-only). `GROQ_KEY`
  was added as a Cloudflare secret (version `ef2ce78c`), which lists Groq's gpt-oss-20b and gpt-oss-120b (Plus).
- Web: news feeds give up after 1.5s and a silent one rests 10 minutes (Google News never answers Cloudflare).
- App: search progress shows live; design polish; the API keys page. Also shipped: `c8209e8` and `42d92fa`, admin
  account paging and the overview's Needs attention list, committed in this folder by another session, then
  `ab1cae6` keeps formulas out of their CSV export.

```bash
cd ~/orlon-proxy-hotfix/proxy && npx wrangler rollback ef2ce78c-3b6b-4f39-95ec-4f00883fecc3 --name quark-proxy
cd ~/orlon-web-cf && npx wrangler rollback 5a30d9b9-7eb9-42d5-b7c6-3d05fcbabc5f --name orlon-web
cd /home/john/orlon-new && npx wrangler rollback eeb32500-b8f0-4af4-a678-beafd7718699 --name orlon-v3-prod
```

Rolling the API back keeps Groq (its secret stays) but drops the keys page's endpoints. Keys saved from the
dashboard stay stored and come back into use on redeploy.

After deploy: smoke passed; current-events questions show progress in 0.8–2.4s and first words in 4.9–9.2s.

---

# Latest API deploy — 2026-12-11: picture edit backup

`quark-proxy` is now `7347d325-553b-45d0-b148-320d862a707e`, built from
`~/orlon-proxy-hotfix` `proxy-do-hotfix` @ `b65a863`. OpenRouter stays first for
every picture; an edit it refuses now goes to FLUX.2 [klein] 4B on Workers AI.
Cause: OpenRouter's image endpoint answers `402 Insufficient credits` while
Orlon Code requests on it still succeed. Not yet explained. The app is unchanged.

```bash
cd ~/orlon-proxy-hotfix/proxy
npx wrangler rollback 3946dc52-fb14-482e-9c05-3c9d8e3173bc --name quark-proxy
```

After deploy: a real edit succeeded in 3.8s through the backup.

---

# Latest deploy — 2026-12-10 (second): app and API

| Worker | Active version | Source | Previous version |
|---|---|---|---|
| `orlon-v3-prod` | `eeb32500-b8f0-4af4-a678-beafd7718699` | `chat-polish` @ `fdb233e` | `39bb59b1-6f12-4ead-bbcc-60ce83722179` |
| `quark-proxy` | `3946dc52-fb14-482e-9c05-3c9d8e3173bc` | `~/orlon-proxy-hotfix` `proxy-do-hotfix` @ `2761f57` | `0ced6f8c-1429-48a9-b55a-de08d2dcced4` |

App: steady chat replies and compact layout, closed 3D shapes, the rebuilt
Sketch, real gallery thumbnails (kept in `NEXT_INC_CACHE_KV` under
`gallery-thumb:`). API: only `src/model3d.js` changed (3D examples, and 16,000
tokens for High quality). Each can be rolled back alone:

```bash
cd /home/john/orlon-new
npx wrangler rollback 39bb59b1-6f12-4ead-bbcc-60ce83722179 --name orlon-v3-prod

cd ~/orlon-proxy-hotfix/proxy
npx wrangler rollback 0ced6f8c-1429-48a9-b55a-de08d2dcced4 --name quark-proxy
```

`proxy-do-hotfix` is the live API line. `orlon-proxy-gpu` and
`orlon-proxy-perf` are older and not contained in it: never deploy from them.

After deploy: smoke passed; a gallery page is 1.0 MB (was 9.6 MB); a real guest
reply began in 3.6s.

---

# App deploy — 2026-12-10 (first)

`orlon-v3-prod` is now version `39bb59b1-6f12-4ead-bbcc-60ce83722179`, built from
`chat-polish` @ `f4169f4`: picture downloading, copying and sharing work for
inline pictures, and the Android app 1.0.5 (`/downloads/orlon.apk`) saves and
shares natively. Roll back to the eighth 2026-12-09 deploy, which also serves
the 1.0.4 APK again:

```bash
cd /home/john/orlon-new
npx wrangler rollback cb6a8184-28a5-4fb1-ae66-5ba321df4d8d --name orlon-v3-prod
```

After deploy: smoke passed; the live APK matches the repository file.

---

# Latest app deploy — 2026-12-09 (eighth)

`orlon-v3-prod` is now version `cb6a8184-28a5-4fb1-ae66-5ba321df4d8d`, built from
`code-apps-gateway` @ `b3c57eb` (the seventh deploy plus the connected-apps
gateway for Orlon Code, since merged into `chat-polish`). Roll back to the
seventh deploy:

```bash
cd /home/john/orlon-new
npx wrangler rollback 34875ef5-62da-4649-a582-a0c434d4f241 --name orlon-v3-prod
```

After deploy: smoke passed.

---

# Latest app deploy — 2026-12-09 (seventh)

`orlon-v3-prod` is now version `34875ef5-62da-4649-a582-a0c434d4f241`, built from
`chat-polish` @ `42db9f2` (includes the sixth deploy's release fix): faster first
words. The main reply keeps racing while a backup connects, a second backup
model joins when the first is slow, searched turns on Auto get a backup, and
everyday messages no longer count as web searches. Roll back to the sixth deploy:

```bash
cd /home/john/orlon-new
npx wrangler rollback 359a47bd-5904-4fbe-a1c5-75828cc1a9f5 --name orlon-v3-prod
```

After deploy: smoke passed; 41 live replies, slowest first word 6.1s (a web
search), all others under 5s.

---

# App deploy — 2026-12-09 (sixth)

`orlon-v3-prod` is now version `359a47bd-5904-4fbe-a1c5-75828cc1a9f5`, built from
`fix-release-version` @ `5982b87` (`bee47e6` plus the release fix, since merged
into `chat-polish`): desktop releases take their version from the installer, so
a build can no longer be published under a number it does not carry. Roll back
to the fifth deploy:

```bash
cd /home/john/orlon-new
npx wrangler rollback 52b93b3c-dc25-4475-9d4d-dba44f76b6a4 --name orlon-v3-prod
```

After deploy: smoke 14/14.

---

# Latest app deploy — 2026-12-09 (fifth)

`orlon-v3-prod` is now version `52b93b3c-dc25-4475-9d4d-dba44f76b6a4`, built from
`chat-polish` @ `bee47e6`: full-screen image viewer with touch gestures and Add
to gallery, sidebar More menu, chat search, tighter collapsed rail, and the
CSRF/chat-persistence hardening in `f3af621`. Roll back to the fourth deploy:

```bash
cd /home/john/orlon-new
npx wrangler rollback e5e947bf-06ea-4d4b-af18-989c5baaf708 --name orlon-v3-prod
```

After deploy: smoke 14/14.

---

# Latest app deploy — 2026-12-09 (fourth)

`orlon-v3-prod` is now version `e5e947bf-06ea-4d4b-af18-989c5baaf708`, built from
`chat-polish` @ `ca8f029`: quieter sidebar rail (no divider or edge lines) and a
28px greeting. Roll back to the third deploy:

```bash
cd /home/john/orlon-new
npx wrangler rollback ddc57602-9286-4395-b11e-33c9bbceb1c3 --name orlon-v3-prod
```

After deploy: smoke 14/14.

---

# Latest app deploy — 2026-12-09 (third)

`orlon-v3-prod` is now version `ddc57602-9286-4395-b11e-33c9bbceb1c3`, built from
`chat-polish` @ `1e78160`: drawer no-flicker and easier pull-out, better image
intent detection, Canvas full-page preview and pane fixes, instant navigation
(intent prefetch + staleTimes + loading state), Sketch result scroll on phones,
and a CSP fix so Cloudflare Web Analytics can load.

Roll back to the second deploy of the day (`fe17f2d1`):

```bash
cd /home/john/orlon-new
npx wrangler rollback fe17f2d1-e303-46c3-adbf-a01c7a273ae2 --name orlon-v3-prod
```

Note: one deploy attempt (217643c) was rejected with "Script startup exceeded CPU
time limit"; an unchanged retry passed (startup 661ms), and this deploy reported
408ms. Startup is close to Cloudflare's limit, so a deploy may need one retry.

After deploy: smoke 14/14. Navigation on orlon.org with hover-before-click:
12-16ms for most switches (was 250-510ms first visit, 76-137ms repeat).

---

# Latest app deploy — 2026-12-09 (second)

`orlon-v3-prod` is now version `fe17f2d1-e303-46c3-adbf-a01c7a273ae2`, built from
`chat-polish` @ `b550d46`: on Auto, a stalled reply's backup now runs on Workers AI
directly (GLM 4.7 Flash, thinking off), skipping quark-proxy. These backup replies
are not metered by quark-proxy (accepted trade-off).

Roll back to the first deploy of the day (`dda6bf79`):

```bash
cd /home/john/orlon-new
npx wrangler rollback dda6bf79-dccb-4d37-9ba4-a488ecd41b8a --name orlon-v3-prod
```

After deploy: smoke 14/14. Live first words over 24 guest turns: all under 5s
(max 3.7s); the Workers AI backup won 4 times at 3.2-3.7s.

---

# Latest app deploy — 2026-12-09

`orlon-v3-prod` (orlon.org app) is now version `dda6bf79-dccb-4d37-9ba4-a488ecd41b8a`,
built from `chat-polish` @ `b7c3ee2` (PR #9, not yet merged) in a clean copy
outside the dev folder. The site-wide CSS fix, the first-words hedge, chat
polish and the mobile swipe/motion fixes went live with it.

The version live immediately before was `100fca5f-2741-4e6e-9e3c-4f6d731ab1f4`:

```bash
cd /home/john/orlon-new
npx wrangler rollback 100fca5f-2741-4e6e-9e3c-4f6d731ab1f4 --name orlon-v3-prod
```

After deploy: `node scripts/smoke-prod.mjs` passed 14/14. Live first words over
32 guest turns: median ~1.5s, 31/32 under 5s (one at 7.0s when the backup also
stalled; both routes share quark-proxy).

---

# Rollback state — Phase 1–3 intelligence deploy

Deployed: 2026-12-01. Production only (staging was not used, per instruction).

## Deployed versions

| Worker | Deployed version | Git |
|---|---|---|
| `quark-proxy` (api.orlon.org, routing) | `794cc71e-640c-4f4e-be0c-e70b0b86148d` | `gpu` @ `e8ba790` |
| `orlon-web` (WEB worker, search/verification) | `b7e1ce1` deploy (static build `adcfd173e9d37f2e`) | `master` @ `b7e1ce1` |
| `orlon-v3-prod` (orlon.org app) | `74c56faa-312c-4786-86da-3dc29486971d` | `backend-optimization` @ `e67c290` |

## Rollback (each worker is independent)

```bash
# Routing only (e.g. if a model choice misbehaves)
# previous: 4b16776a-b395-46a8-a8f8-84493752128a
cd ~/orlon-proxy-gpu/proxy
npx wrangler rollback 4b16776a-b395-46a8-a8f8-84493752128a --name quark-proxy

# Search / verification only
# previous: 4a9f730e-a7a6-4b0c-b33a-60af310a6ce9
cd ~/orlon-web-cf
npx wrangler rollback 4a9f730e-a7a6-4b0c-b33a-60af310a6ce9 --name orlon-web

# The app only
# previous: 31f5b8ee-ac98-4619-96aa-5f5bd5a75249
cd /home/john/orlon-new
npx wrangler rollback 31f5b8ee-ac98-4619-96aa-5f5bd5a75249 --name orlon-v3-prod
```

Those three ids are the versions that were live immediately before this deploy (design pass, GPU Router settings, legal themes, community image cache).

## Latency investigation (post-deploy)

Reported: "hello took five seconds". Measured, not guessed. Every `/v1/chat`
response now carries `Server-Timing`, so the proxy's own stages are visible.

Proxy alone, "hello" (3 runs): `validate` 64-94ms, `reserve` 56-66ms,
`upstream` 333-493ms (provider response headers), `firsttoken` 293-404ms (waiting
for the first content token). Total ~0.75-1.05s, of which ~0.6-0.9s is the
model's own time to first token on the free route.

App path, "hello" (7 runs): response headers at 1.0-3.3s, first text at
2.0-4.3s. Warm runs land at ~2.0s; the 3.2-4.3s runs are a cold isolate in one
of the three workers.

So the split is: ~1.0s proxy (mostly the model), ~1.0s WEB worker bookkeeping
before the model is even called (Durable Object create/begin/addMessage, plus a
cold-start catalog fetch), and the rest is app translation and cold start. The
5s report is the cold-start case on the first message after idle.

No regression was found: the proxy's timing matches what it measured before the
Phase 3 deploy.

## Settings deliberately unchanged

- `AUTO_PRICE_LIMIT` = `$0.50/1M input, $1/1M output` (unchanged; verified in the
  deployed source before building).
- All plan allowances, `requestMax`, daily/weekly/monthly limits, and the global
  ceiling are untouched.
- Routing policy is `balanced`.
- No subscription pricing or allowance was modified.

## What was excluded

Each layer was built from a clean worktree at a commit containing only the
completed work. Unrelated uncommitted changes were left out: 21 files in the
app, 46 in the WEB worker, 32 in quark-proxy (including one other session's edit
inside `accounts.test.js` and `index.js`, staged hunk by hunk).


## App deploy — 2026-12-02

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `d0114d6e-dfe7-4364-81f9-34966f828fd6` | `backend-optimization` @ `e81461e` | `06242023-e094-4d93-ab70-4d9900729e34` |

Only the app was deployed; `quark-proxy` and `orlon-web` are unchanged.

```bash
# Roll the app back to the version that was live before this deploy
cd /home/john/orlon-new
npx wrangler rollback 06242023-e094-4d93-ab70-4d9900729e34 --name orlon-v3-prod
```

The replaced version had been deployed from the working folder with 20
uncommitted files from the frontend session. Those were committed first
(`e81461e`) so this deploy kept them; the live CSS was checked for markers of
both that work and the new work after deploying.

Built from a clean worktree at `e81461e` (own reflinked `node_modules`; a
symlinked one fails Turbopack's root check). Checks before deploy: 450/450
tests, deploy isolation, tsc, eval 118/118.

Smoke test after deploy: `/`, `/home`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/api/health`, `/api/csrf` all 200;
`/api/orlon/item-image` returns a verified picture; `/api/orlon/web-image`
refuses a non-https internal address (422); the landing page has no
Discover section and no `chat.orlon.ai` link; a live guest turn stating an
answer preference was acknowledged without a web search (first text 6.3s).

## App deploy — 2026-12-03

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `fc1d5760-a791-4c75-8719-30f8f96e5212` | `backend-optimization` @ `e61b66b` | `74c56faa-312c-4786-86da-3dc29486971d` |

Only the app was deployed; `quark-proxy` and `orlon-web` are unchanged. The
replaced version was built from `e67c290`, which `e61b66b` contains, so nothing
live was dropped. The 29 uncommitted files in the working folder (another
session's work in progress) were not part of this build.

```bash
# Roll the app back to the version that was live before this deploy
cd /home/john/orlon-new
npx wrangler rollback 74c56faa-312c-4786-86da-3dc29486971d --name orlon-v3-prod
```

Built from a clean worktree at `e61b66b`. Checks before deploy: 452/452 tests,
deploy isolation, tsc.

Smoke test after deploy: `/`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/api/health`, `/api/csrf` all 200; `/home`
redirects to `/` by design (`054eca6`). The live CSS carries the new composer
fade and user-bubble rule.

## App deploy — 2026-12-03 (composer pills, one surface scale)

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `51bd7778-c50c-4f07-b8bc-42ac09c3527b` | `backend-optimization` @ `c7ef094` | `fc1d5760-a791-4c75-8719-30f8f96e5212` |

The replaced version was this session's previous deploy (`e61b66b`), contained
in `c7ef094`. Built from a clean worktree; uncommitted files in the working
folder were not included. Checks: 452/452 tests, deploy isolation, tsc.

```bash
cd /home/john/orlon-new
npx wrangler rollback fc1d5760-a791-4c75-8719-30f8f96e5212 --name orlon-v3-prod
```

Smoke test: `/`, `/upgrade`, `/privacy`, `/terms`, `/create/community`,
`/admin`, `/api/health`, `/api/csrf`, `/downloads/orlon.apk` all 200; the live
CSS carries the new `--chip` tokens.

## App deploy — 2026-12-03 (downloads page and the design session's UI pass)

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `35501f2d-7939-4c97-a9e1-209ef840d500` | `backend-optimization` @ `4e8df22` | `51bd7778-c50c-4f07-b8bc-42ac09c3527b` |

Includes the new `/download` page and about 30 UI commits from the design
session (composer, sidebar, settings, themes, dialogs). Built from a clean
worktree with a clean working folder. Checks: 456/456 tests, deploy
isolation, tsc.

```bash
cd /home/john/orlon-new
npx wrangler rollback 51bd7778-c50c-4f07-b8bc-42ac09c3527b --name orlon-v3-prod
```

**Startup limit warning.** The first upload was rejected by Cloudflare with
"Script startup exceeded CPU time limit" (code 10021). The local startup
profile showed ~341 ms, almost all of it evaluating the 26.6 MB server bundle
(`handler.mjs`), not one slow function. The identical upload passed on retry,
so the app is at the edge of the limit: further bundle growth will start
failing deploys consistently. Reducing what the server bundle loads at
startup (large libraries imported at module scope) is the fix.

Smoke test: `/`, `/download`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/api/health`, `/api/csrf`,
`/downloads/orlon.apk`, `/api/orlon/code-release`, `/sitemap.xml` all 200;
`/download` is in the sitemap and has no `/home` links.

## App deploy — 2026-12-03 (smaller server bundle, downloads redesign, admin console areas)

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `145dc992-2be4-4275-9865-cc7d7e3df627` | `console-refresh` @ `6fa0710` | `35501f2d-7939-4c97-a9e1-209ef840d500` |

`console-refresh` was branched from `backend-optimization` by the design
session and contains the replaced version's commit (`4e8df22`). Includes the
server bundle shrink (26.6 MB -> 12.7 MB: Shiki loads in the browser only,
jsdom removed), the redesigned `/download`, and the design session's admin
console regrouping and Releases page. Built from a clean worktree; checks:
459/459 tests, deploy isolation, tsc. Accepted by Cloudflare on the first
upload.

```bash
cd /home/john/orlon-new
npx wrangler rollback 35501f2d-7939-4c97-a9e1-209ef840d500 --name orlon-v3-prod
```

Smoke test: `/`, `/download`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/admin/releases`, `/api/health`, `/api/csrf`,
`/downloads/orlon.apk`, `/api/orlon/code-release`, `/sitemap.xml` all 200.

## App deploy — 2026-12-03 (/landing)

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `62979aef-54ef-4d21-9700-5c4e60b13977` | `console-refresh` @ `d3577c0` | `145dc992-2be4-4275-9865-cc7d7e3df627` |

The downloads page moved to `/landing` (unslopped redesign); `/download`
permanently redirects there. Built from a clean worktree; checks: 460/460
tests, deploy isolation, tsc. Accepted on the first upload (bundle 12.7 MB).

```bash
cd /home/john/orlon-new
npx wrangler rollback 145dc992-2be4-4275-9865-cc7d7e3df627 --name orlon-v3-prod
```

Smoke test: `/`, `/landing`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/api/health`, `/api/csrf`,
`/downloads/orlon.apk`, `/api/orlon/code-release`, `/sitemap.xml` all 200;
`/download` returns 308 to `/landing`; the sitemap lists `/landing`.

## App deploy — 2026-12-03 (Orlon Code links to /landing)

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `95fa66a6-edcc-4d62-89bd-8b20870c5a7d` | `console-refresh` @ `ca5e2ba` | `62979aef-54ef-4d21-9700-5c4e60b13977` |

The sidebar row and the collapsed rail's Orlon Code button now open
`/landing#orlon-code` in a new tab instead of a download menu. Built from a
clean worktree; checks: 460/460 tests, deploy isolation, tsc. Accepted on
the first upload (bundle 12.7 MB).

```bash
cd /home/john/orlon-new
npx wrangler rollback 62979aef-54ef-4d21-9700-5c4e60b13977 --name orlon-v3-prod
```

Smoke test: `/`, `/landing`, `/upgrade`, `/privacy`, `/terms`,
`/create/community`, `/admin`, `/api/health`, `/api/csrf`,
`/downloads/orlon.apk`, `/api/orlon/code-release`, `/sitemap.xml` all 200;
`/download` returns 308 to `/landing`; the live home page carries both
`/landing#orlon-code` links.

## About you (ChatGPT-style memory) — 2026-12-04

Two of these deploys were made by another session and were not recorded at
the time; they are recorded here so every live version can be rolled back.

| Worker | Deployed version | Git | Replaced | Deployed by |
|---|---|---|---|---|
| `orlon-web` (WEB worker: memory, About you) | `9d6a60e6-55bf-4ea3-8208-81ff0f54e721` | `master` @ `a9939d3` plus uncommitted performance edits in `src/chats.js`, `src/routes/chat.js`, `wrangler.toml` | `8f9d3147-3d96-4f87-9704-e7cef911d979` | another session, 2026-12-04 05:00 UTC |
| `orlon-v3-prod` (orlon.org app) | `9256ed93-a2cd-42ae-a1e3-a56fd1309eef` | `console-refresh` near `1d20009` | `95fa66a6-edcc-4d62-89bd-8b20870c5a7d` | another session, 2026-12-04 05:45 UTC |
| `orlon-v3-prod` (orlon.org app) | `94725416-a251-4e34-95f2-91c35827f249` | `console-refresh` @ `2473346` | `9256ed93-a2cd-42ae-a1e3-a56fd1309eef` | this session |

The worker deploy carries the evolving About you profile (`46485d8`,
`a9939d3`): a background rewrite every few messages, sent with every reply,
everyday life kept and secrets never stored. The app deploy adds its
Settings panel (`2f301f0`) and this session's finish (`2473346`: empty state,
501 for workers without `/api/about`, corrected adaptive-replies wording).
The worker was not redeployed by this session; it already ran this code.

The app was built from a clean worktree under `~/.cache` because `/tmp` was
full. Checks: 462/462 tests, deploy isolation, tsc. Accepted on the first
upload (bundle 12.7 MB).

```bash
# App only: back to the version before this session's deploy
cd /home/john/orlon-new
npx wrangler rollback 9256ed93-a2cd-42ae-a1e3-a56fd1309eef --name orlon-v3-prod

# Worker: back to the version before About you went live
cd ~/orlon-web-cf
npx wrangler rollback 8f9d3147-3d96-4f87-9704-e7cef911d979 --name orlon-web
```

Smoke test after the app deploy: `/`, `/landing`, `/api/health` 200;
`/api/orlon/about` and `/api/orlon/profile` 401 signed out; `/contact` 307.

## 3D Creator 18+, honest limits, usage, chat-start speedups — 2026-12-04

| Worker | Deployed version | Git | Replaced |
|---|---|---|---|
| `orlon-v3-prod` (orlon.org app) | `92fae90a-7a5d-42c7-9f11-7e8f74ebbfd3` | `console-refresh` @ `4a046e5` | `94725416-a251-4e34-95f2-91c35827f249` |
| `orlon-web` (WEB worker) | `1a0279c2-ba4a-46c9-8f5a-9ceafb0a2af0` | `master` @ `3626e4a` (clean working tree) | `9d6a60e6-55bf-4ea3-8208-81ff0f54e721` |

App: 3D Creator asks for 18+ and sends it; limit messages name the limit
that was hit; Settings > Usage shows daily 3D builds. Built from a clean
worktree under `~/.cache`; 467/467 tests, deploy isolation, tsc.

Worker: passes the 18+ confirmation to 3D builds (`832f48d`), the chat-start
speedups that were live but uncommitted are now committed (`a72b60e`), and
pasted data or code no longer prompts an offer to draw (`3626e4a`). Deployed
from `~/orlon-web-cf` with nothing uncommitted; 345/345 tests on that code.

```bash
cd /home/john/orlon-new
npx wrangler rollback 94725416-a251-4e34-95f2-91c35827f249 --name orlon-v3-prod

cd ~/orlon-web-cf
npx wrangler rollback 9d6a60e6-55bf-4ea3-8208-81ff0f54e721 --name orlon-web
```

Smoke test: `/`, `/landing`, `/api/health`, `/api/orlon/usage` (signed out),
`/create/3d` 200; `/api/orlon/about` and `/api/orlon/profile` 401 signed out;
`/contact` 307.

## Gemini native tools, sidebar menus, and queue tray (2026-12-04)

| Worker | Active version | Source | Previous version |
|---|---|---|---|
| `orlon-web` | `135bc0b7-3dcb-4a2f-b849-ceb6860109e0` | `4cb26d5` plus the already-live changes in `src/chats.js`, `src/routes/catalog.js`, and `src/session.js` | `c283e87b-7d61-4728-898c-3e18fbe67672` |
| `orlon-v3-prod` | `9b89f52a-18ec-40e8-b141-7706e885d178` | `console-refresh` at `eaf4671`, including sidebar menus (`55101cf`) and the queue tray (`d4d88f0`) | `ca2c570b-62b1-4e11-999a-a3a9739ad898` |

The Worker now sends a single set of instructions to models that receive native
tools. The candidate bundle adds only this fix to the previous live bundle.
Cloudflare found no asset updates. The web app already served both UI changes,
and its sidebar and composer chunks matched the local production build.

All 348 Worker unit tests and all 469 app tests passed. The Worker integration
suite passed its native-tool test and had the same 10 failures as the previous
live source. Production smoke passed 13 of 15 checks before and after the
deploy. `/contact` returns the intended Discord redirect, and the upstream
public model catalog did not list `orlon/auto`. The native-tool check used a
fixture provider.

```bash
# Roll back the Gemini prompt change while keeping the prior Worker changes.
cd ~/orlon-web-cf
npx wrangler rollback c283e87b-7d61-4728-898c-3e18fbe67672 --name orlon-web
```

## Orlon feedback release (December 4, 2026)

| Worker | Active version | Verified source | Previous version |
|---|---|---|---|
| `quark-proxy` | `7850b914-2f22-40a0-aab7-00e69e034c8f` | `7cc6b6d` | `c38c4666-83f3-4e20-b566-de968286869f` |
| `orlon-web` | `20a1f75e-5184-4b0e-bb9d-a1c9e220b27e` | `54684b1` | `3a284952-266a-4a3b-901e-4b3ba4c18ffe` |
| `orlon-v3-prod` | `ae982da1-f6da-40d3-a163-b6fe3ec9917b` | `79efc6e` | `1f822178-5d82-4f0f-9292-c71032154424` |

The prior app version includes the mobile drawer gestures, horizontal
suggestions, theme animation fix, and model and account feedback improvements.
The prior private web version includes the smaller prompt guides and Auto guest
routing. Roll back each Worker separately if needed.

The live site passed all 15 smoke checks. A single signed-out device received
three model replies, then received the sign-in prompt. The direct German memory
command passed its signed-in Worker integration test. Six failures in the full
Worker integration suite also occurred before this release.

Orlon Code 2.5.6 uses Code source `f2374ac9ec`. Both production installers and
update manifests were verified against the packaged SHA-512 digests. The older
public installer objects were removed after the update endpoints returned 2.5.6.
The desktop download state is independent of the Worker versions in this table.
