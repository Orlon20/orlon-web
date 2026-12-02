# Rollback state — Phase 1–3 intelligence deploy

Deployed: 2026-12-01. Production only (staging was not used, per instruction).

## Deployed versions

| Worker | Deployed version | Git |
|---|---|---|
| `quark-proxy` (api.orlon.org, routing) | `a0f279c7-5386-4b78-a785-638cace7a648` | `proxy-do-hotfix` @ `a5bbef5` |
| `orlon-web` (WEB worker, search/verification) | `4a9f730e-a7a6-4b0c-b33a-60af310a6ce9` | `master` @ `9229fc7` |
| `orlon-v3-prod` (orlon.org app) | `726bb213-67db-46f8-8ee0-ffefdabac71b` | `backend-optimization` @ `3fc0e9a` |

## Rollback (each worker is independent)

```bash
# Routing only (e.g. if a model choice misbehaves)
cd ~/orlon-proxy-hotfix/proxy
npx wrangler rollback 93adfff9-dd9d-472b-8fca-d0cc35ea7663 --name quark-proxy

# Search / attribution verification only
cd ~/orlon-web-cf
npx wrangler rollback 20441882-1b0d-4f43-910a-449daa6a65b2 --name orlon-web

# The app only (previous version: bb9d0d97, before answer composition)
cd /home/john/orlon-new
npx wrangler rollback bb9d0d97-bc22-43de-a8eb-6f00e0eebd58 --name orlon-v3-prod
```

Those three ids are the versions that were live immediately before this deploy.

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

