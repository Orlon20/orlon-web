import { readdirSync } from "node:fs"
import { spawnSync } from "node:child_process"

// The CSRF suite needs a running server and reads BASE_URL. Keep both scripts
// on the same variable so `npm test` never silently skips it when a server is
// configured, and `npm run test:security` can target one explicitly.
const includeLive = Boolean(process.env.BASE_URL)
const files = readdirSync("tests")
  .filter((name) => name.endsWith(".test.mjs"))
  .filter((name) => includeLive || name !== "security.test.mjs")
  .sort()
  .map((name) => `tests/${name}`)

const result = spawnSync(
  process.execPath,
  ["--import", "./tests/register-ts.mjs", "--test", ...files],
  { stdio: "inherit" }
)

process.exit(result.status ?? 1)
