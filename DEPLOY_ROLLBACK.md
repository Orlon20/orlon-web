# Rollback state — Phase 1–3 intelligence deploy

Deployed: 2026-12-01. Production only (staging was not used, per instruction).

## Deployed versions

| Worker | Deployed version | Git |
|---|---|---|
| `quark-proxy` (api.orlon.org, routing) | `f304f67f-3739-4a27-9bd4-d25db7f29a3a` | `proxy-do-hotfix` @ `f88c026` |
| `orlon-web` (WEB worker, search/verification) | `4a9f730e-a7a6-4b0c-b33a-60af310a6ce9` | `master` @ `9229fc7` |
| `orlon-v3-prod` (orlon.org app) | `bb9d0d97-bc22-43de-a8eb-6f00e0eebd58` | `backend-optimization` @ `cf80f04` |

## Rollback (each worker is independent)

```bash
# Routing only (e.g. if a model choice misbehaves)
cd ~/orlon-proxy-hotfix/proxy
npx wrangler rollback 93adfff9-dd9d-472b-8fca-d0cc35ea7663 --name quark-proxy

# Search / attribution verification only
cd ~/orlon-web-cf
npx wrangler rollback 20441882-1b0d-4f43-910a-449daa6a65b2 --name orlon-web

# The app only
cd /home/john/orlon-new
npx wrangler rollback 2d235ae7-c0de-4552-996d-d7ff3772c305 --name orlon-v3-prod
```

Those three ids are the versions that were live immediately before this deploy.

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

