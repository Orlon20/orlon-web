# Orlon V3 Production Deployment

Orlon V3 runs in a single production environment on Cloudflare Workers (`orlon-v3-prod`). Local development and automated tests validate changes before promoting directly to production.

## Production Resources

- **URL:** `https://orlon.org` (with `https://v3.orlon.org` redirecting to `https://orlon.org` and `https://admin.orlon.org` serving `/admin`)
- **Worker:** `orlon-v3-prod` (`wrangler.prod.jsonc` / `wrangler.jsonc`)
- **Cache:** KV namespace `orlon-v3-prod-cache` (`NEXT_INC_CACHE_KV`)
- **Persistent state:** D1 database `orlon-v3-prod` (`DB`)
- **Service bindings:** `WEB` (`orlon-web`) and `API` (`quark-proxy`)
- **Downloads:** R2 bucket `orlon-code-downloads` (`orlon_code_downloads`)

## Local Development & Testing

Run the local dev server and automated checks before deploying:

```bash
npm run dev
npm run type-check
npm test
npm run lint
```

You can also test the Cloudflare Worker bundle locally with:

```bash
npm run preview
```

## Deploy to Production

```bash
npm run deploy:prod
npm run smoke:prod
```

`deploy:prod` runs `npm run check:deploy` (`tests/deploy-isolation.test.mjs`), builds with `NEXT_PUBLIC_SITE_URL=https://orlon.org`, and deploys `orlon-v3-prod` using `wrangler.prod.jsonc`.

## Rollback

Cloudflare Workers keeps previous deployment versions. To roll back `orlon-v3-prod`:

```bash
npx wrangler deployments list --name orlon-v3-prod
npx wrangler rollback <version-id> --name orlon-v3-prod
npm run smoke:prod
```
