import { readdirSync } from "node:fs"
import { spawnSync } from "node:child_process"

const includeLive = Boolean(process.env.TEST_BASE_URL)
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
