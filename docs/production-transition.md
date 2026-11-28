# Orlon V3 production transition and rollback

Status: **prepared, not executed**. Public `orlon.org` is still the old
`orlon-web` Worker. V3 is live only at `https://staging.orlon.org`.

## Release-blocking prerequisites

1. A real-account staging pass covering password login, Google (after the API
   callback allowlist is deployed), MFA, plan display, usage, preferences,
   projects, saved Discover items, and old-chat import.
2. Cloudflare Access enabled for staging, or written approval to keep the
   shared Basic Auth gate until cutover.
3. Production Cloudflare resources created in the same account:
   - D1 database for MFA/admin state
   - KV namespace for the Next incremental cache
   - Worker `orlon-v3-prod`
4. The legacy public Worker reachable at a second hostname while the new app
   is at `orlon.org`. Required because old chats may still be in the old
   Worker's Durable Objects, and V3's import asks the old site to sync them
   into the account API.
5. Explicit approval to deploy the API OAuth patch in
   `~/orlon-proxy-hotfix/proxy` and to move the `orlon.org` custom domain.

## Production resources

```bash
cd ~/orlon-new
npx wrangler d1 create orlon-v3-prod
npx wrangler kv namespace create orlon-v3-prod-cache
npx wrangler d1 execute orlon-v3-prod --remote --file=cloudflare/schema.sql
```

Copy `wrangler.jsonc` to a production staging config (do not reuse the
staging database or KV namespace):

- Worker name: `orlon-v3-prod`
- D1 binding `DB` → production database id
- KV binding `NEXT_INC_CACHE_KV` → production namespace id
- `ORLON_READ_ONLY` unset/`0`
- `ORLON_PUBLIC_ORIGIN=https://legacy.orlon.org`
- `ORLON_GOOGLE_WEB_ORIGIN=https://orlon.org` (or omit for the default)
- `ORLON_STAGING_BASIC_AUTH`/`ORLON_STAGING_READY` unset

Set production secrets with `wrangler secret put`: `CSRF_SECRET`,
`ENCRYPTION_KEY`, `ORLON_ADMIN_SECRET`, `ORLON_MFA_SECRET`,
`ORLON_ADMIN_KEY`, `ORLON_ADMIN_OWNER`.

Build/deploy the candidate to a separate hostname first, for example
`v3.orlon.org`, with `NEXT_PUBLIC_SITE_URL=https://orlon.org` only at the
final cutover. Test against real accounts there. Do not point `orlon.org` at
it until the checks below pass.

## Legacy host and chat recovery

Add `legacy.orlon.org` as a custom domain on the **existing `orlon-web`
Worker** without removing its current `orlon.org`/`www.orlon.org` routes.
Deploy the old Worker with both route sets. Verify the old site still signs in
at `https://legacy.orlon.org` and its `/api/sync/run` works.

V3 imports in this order:

1. Ask `legacy.orlon.org/api/sync/run` to push old SiteChats into the account
   API (best effort).
2. Pull `/v1/sync` from the account API.
3. Fall back to old `/api/conversations` if the sync failed.
4. Merge by Orlon conversation id, not by local title/id, so a V3 chat that
   already exists is not duplicated.
5. Keep imported projects, and vault all local chats/projects per account.

Do not retire `legacy.orlon.org` until telemetry shows imports are no longer
being used, or keep it as an internal fallback.

## Cutover

1. Take a Cloudflare D1 export of the staging DB for reference; V3 stores no
   chat content in D1, so this is only MFA/admin state.
2. Confirm the current `orlon-web` deployment version and record it:
   `npx wrangler deployments list --name orlon-web | tail -40`.
3. Confirm the old site is reachable at `legacy.orlon.org`.
4. Deploy V3 production with no `orlon.org` custom domain and smoke-test it.
5. Move the custom domains:
   - `orlon.org` and `www.orlon.org` from `orlon-web` to `orlon-v3-prod`.
   - Keep `legacy.orlon.org` on `orlon-web`.
     The Worker custom-domain operation creates/updates the DNS records; no
     manual A/CNAME change is needed when the account can manage Workers routes.
6. Open `https://orlon.org` in a signed-in browser and verify:
   - the same account, plan, usage, profile
   - old chats imported once, no duplicates
   - a new chat writes to the API and survives a reload
   - Google sign-in still works at `https://orlon.org`
   - subscription/usage reads are unchanged
   - Discover saves/preferences still belong to the account
7. Monitor Workers logs, browser errors, API 5xx rate, and chat save failures
   for at least 30 minutes.

## Rollback

Rollback is a route move, not a data migration:

1. Keep the failed V3 Worker deployed; do not delete D1/KV. That preserves
   MFA/admin state and the last Worker version for diagnosis.
2. Move `orlon.org` and `www.orlon.org` back to the existing `orlon-web`
   Worker. `legacy.orlon.org` can remain on it as well.
3. Verify `https://orlon.org` serves the previous interface and sign-in works.
4. Conversations created in V3 are already in the account API on every turn.
   The old interface's `/api/sync/run` pulls them from `/v1/sync`; sign in and
   run sync (or wait for its automatic sync) to see them.
   - This is covered by the existing sync tests in `orlon-web-cf` (phone/website
     exchange) and by the V3 mock tests. A real-account rollback rehearsal is
     still required.
5. V3 browser-local unsynchronized chats remain in the V3 IndexedDB vault on
   that origin. They are not shown by the old interface, but they are not
   deleted; redeploying V3 restores them by account. Do not clear site data
   during a rollback.
6. Do not delete V3 D1/KV or the `orlon-v3-prod` Worker until the rollback is
   declared stable.

## What is preserved by design

- Account, plan, subscription, usage: Orlon API remains the source of truth.
- Saved Discover items and preferences: stored by the existing worker/API and
  untouched by V3 schema.
- Old projects: imported from `orlon-projects:<username>` localStorage on the
  same origin and from the project field in synced conversations; the old
  keys are never deleted.
- Theme/sidebar: V3 copies old `orlon-theme`/`orlon-sidebar` values when its
  own keys are absent; the old keys remain for rollback.
- V3-created chats: API copy on every turn, plus a per-account local vault for
  unsynchronized copies.

## Still requires real-account verification

- D1-backed MFA enrollment/verification and the admin console in Workers.
- Google staging callback after the API allowlist change.
- Subscription-locked model gates and usage resets.
- Old-chat import from a real legacy account, especially accounts with more
  than 50 chats and accounts whose old SiteChats were never synced.
- Rollback rehearsal with a real account and at least one V3-created chat.
