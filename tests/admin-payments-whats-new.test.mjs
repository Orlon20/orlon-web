// Payments carry supporters' email addresses and release notes reach every
// person, so both stay with the owner unless a permission is added for them.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const { requiredPermissions } = await import("../lib/admin/access.ts")

test("payments and release notes are owner-only at the API", () => {
  for (const [method, path] of [["GET", "/kofi"], ["POST", "/kofi/assign"], ["POST", "/kofi/test"], ["GET", "/whats-new"], ["POST", "/whats-new"], ["DELETE", "/whats-new"], ["GET", "/diagnostics/issues"], ["POST", "/diagnostics/issue/abc"], ["GET", "/oauth-audit"]])
    assert.equal(requiredPermissions(method, path), null, `${method} ${path}`)
})

test("the console shows both only to the owner", () => {
  // The console's sections live in areas.ts; its filter hides ownerOnly tabs.
  const areas = read("app/admin/areas.ts")
  assert.match(areas, /isOwner \|\| \(!tab\.ownerOnly/)
  for (const href of ["/admin/payments", "/admin/whats-new", "/admin/diagnostics"]) {
    const at = areas.indexOf(`href: "${href}"`)
    assert.ok(at > 0, href)
    assert.match(areas.slice(at, at + 160), /ownerOnly: true/, href)
  }
  for (const page of ["app/admin/payments/page.tsx", "app/admin/whats-new/page.tsx", "app/admin/diagnostics/page.tsx"])
    assert.match(read(page), /if \(!isOwner\)[\s\S]{0,40}<SectionLocked/, page)
})

test("assigning payments and removing notes ask for confirmation first", () => {
  assert.match(read("app/admin/payments/page.tsx"), /<AdminConfirm[\s\S]{0,200}these payments\?/)
  assert.match(read("app/admin/whats-new/page.tsx"), /<AdminConfirm[\s\S]{0,120}Remove What's new/)
})

test("the Google sign-in review is owner-only and runs only when asked", () => {
  assert.match(read("app/admin/security/page.tsx"), /data\.isOwner && <GoogleSignInReview \/>/)
  assert.match(read("app/admin/security/google-review.tsx"), /useAdminOAuthAudit\(run\)/)
})

test("the platform keys belong to the owner alone, whatever else is granted", () => {
  for (const [method, path] of [["GET", "/platform-keys"], ["POST", "/platform-keys"], ["DELETE", "/platform-keys"], ["POST", "/platform-keys/check"]])
    assert.equal(requiredPermissions(method, path), null, `${method} ${path}`)
  const page = readFileSync("app/admin/keys/page.tsx", "utf8")
  assert.match(page, /type=\{visible \? "text" : "password"\}/, "typed keys are hidden by default")
  assert.match(page, /autoComplete="off"/)
  assert.doesNotMatch(page, /console\.(log|info|warn|error)/, "nothing about a key is logged in the browser")
})

test("an account export can't carry a spreadsheet formula", async () => {
  const { csvCell } = await import("../lib/admin/format.ts")
  assert.equal(csvCell('=HYPERLINK("http://x","click")'), `"'=HYPERLINK(""http://x"",""click"")"`)
  for (const start of ["+", "-", "@"]) assert.ok(csvCell(start + "1").startsWith(`"'`))
  assert.equal(csvCell("Zoe"), '"Zoe"')
  assert.equal(csvCell(null), '""')
})
