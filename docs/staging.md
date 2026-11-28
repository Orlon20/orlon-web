# Orlon V3 staging

## Current state

- **URL:** https://staging.orlon.org
- **Worker:** `orlon-v3-staging`
- **Runtime:** Cloudflare Workers through `@opennextjs/cloudflare`
- **Cache:** KV namespace `orlon-v3-staging-cache`
- **Persistent state:** D1 database `orlon-db-staging` (binding `DB`)
- **Mode:** read-only, so staging can read real account data but cannot edit
  chats, preferences, subscriptions, Discover saves, or admin state.
- **Access gate:** HTTP Basic Auth (`orlon` + the password in
  `~/.config/orlon/staging-credentials` on the development machine).
  Cloudflare Access is not enabled on the account yet; it should replace the
  shared Basic Auth gate before wider tester access. The Worker custom domain
  itself was created successfully by Wrangler.
- **Not dependent on a personal computer.** The Worker, D1 and KV resources
  are all in the existing Cloudflare account.

The public site at `orlon.org` is still served by the separate `orlon-web`
Worker and was not changed.

## Deploy

```bash
cd ~/orlon-new
npm run deploy:staging
```

The first deployment needs the schema:

```bash
npx wrangler d1 execute orlon-db-staging --remote --file=cloudflare/schema.sql
```

Set Worker secrets once (values must never be committed):

```bash
npx wrangler secret put CSRF_SECRET
npx wrangler secret put ENCRYPTION_KEY
npx wrangler secret put ORLON_ADMIN_SECRET
npx wrangler secret put ORLON_MFA_SECRET
npx wrangler secret put ORLON_ADMIN_KEY
npx wrangler secret put ORLON_ADMIN_OWNER
npx wrangler secret put ORLON_STAGING_BASIC_AUTH   # user:password
```

## Cloudflare permissions for DNS, routes and Access

The current Wrangler login can deploy Workers and create the custom domain,
but it cannot list/edit DNS records or configure Access. For those operations,
create a scoped API token at:

**Cloudflare dashboard → My Profile → API Tokens → Create Token → Custom token**

Required permissions:

| Scope   | Permission                                 | Why                                        |
| ------- | ------------------------------------------ | ------------------------------------------ |
| Account | Workers Scripts: Edit                      | deploy/rollback the staging Worker         |
| Account | Workers KV Storage: Edit                   | incremental cache                          |
| Account | D1: Edit                                   | persistent MFA/admin state                 |
| Account | Cloudflare Access: Apps and Policies: Edit | restrict testers                           |
| Account | Cloudflare Access: Organizations: Edit     | enable Zero Trust Access                   |
| Zone    | DNS: Edit                                  | create/inspect `staging.orlon.org` records |
| Zone    | Workers Routes: Edit                       | bind the Worker to the staging hostname    |
| Zone    | Zone: Read                                 | locate `orlon.org`                         |
| Account | Account Settings: Read                     | resolve the account id                     |

Limit **Account Resources** to the Orlon Cloudflare account and **Zone
Resources** to `orlon.org`. Copy the token once, then:

```bash
mkdir -p ~/.config/orlon
chmod 700 ~/.config/orlon
cat > ~/.config/orlon/cloudflare.env <<'EOF'
export CLOUDFLARE_API_TOKEN='paste-token-here'
export CLOUDFLARE_ACCOUNT_ID='1393c7f4977bd24166bbe89a5f4f9158'
EOF
chmod 600 ~/.config/orlon/cloudflare.env
source ~/.config/orlon/cloudflare.env
```

Verify without printing the token:

```bash
npx wrangler whoami
curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=orlon.org" \
  | jq '.success, .result[0].name'
```

## Restrict access with Cloudflare Access

1. Dashboard → **Zero Trust** → **Access** → **Applications** → **Add an
   application** → **Self-hosted**.
2. Name: `Orlon V3 staging`; domain: `staging.orlon.org`; session duration:
   24 hours.
3. Add a policy:
   - Action: **Allow**
   - Include → **Emails**: the tester email addresses (the addresses they use
     for Orlon/Google).
   - Optional: require **One-time PIN** or the identity provider already
     configured for the account.
4. Save and test in a private window:
   - unlisted email → Access denies
   - listed email → Access login, then the staging Basic Auth prompt
5. After Access works for every tester, remove the temporary shared Basic
   Auth gate:

```bash
npx wrangler secret delete ORLON_STAGING_BASIC_AUTH
```

For automated smoke tests, create an Access **service token** and send
`CF-Access-Client-Id` and `CF-Access-Client-Secret` headers.

## Google OAuth on staging

Staging is a second web callback, not a second identity system. The account
API source change is in `~/orlon-proxy-hotfix/proxy`:

- `STAGING_WEB_ORIGIN=https://staging.orlon.org` allows exactly that callback.
- `STAGING_GOOGLE_EXISTING_ONLY=1` refuses to create a new account from the
  staging Google flow.

It has tests in `proxy/test/accounts.test.js`, and production behavior is
unchanged when those variables are unset.

**This needs explicit approval before deploying the API change.** After the
API is deployed with those variables:

1. Set `ORLON_GOOGLE_STAGING_READY=1` in `wrangler.jsonc` (it is `0` now, so
   the button reports that staging Google is waiting for the API allowlist).
2. `npm run deploy:staging`.
3. Verify:
   - `GET /api/orlon/account/google` says available on staging
   - an existing test account completes Google sign-in
   - a brand-new Google identity is refused
   - `https://orlon.org` Google sign-in still completes unchanged

## Rollback staging

```bash
npx wrangler deployments list --name orlon-v3-staging
npx wrangler rollback <version-id> --name orlon-v3-staging
npm run smoke:staging
```

`rollback` only changes the Worker version. The D1 database and KV namespace
are not rolled back, so MFA/admin state is preserved. Do not delete either
resource during a rollback.

## What staging deliberately cannot do

`proxy.ts` returns `403 staging_read_only` for writes other than sign-in,
sign-out, MFA cookies, the read-only chat import, safe Discover search, and
local chat creation. In particular it blocks chat sends, image/3D generation,
saving Discover items, preference changes, profile changes, sign-up, password
changes, and admin writes. This prevents tester activity from modifying live
accounts.
