import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { GET } from "../app/api/orlon/code-release/route.ts"
import { readCodeRelease, saveCodeRelease } from "../lib/admin/code-release-store.ts"

test("the download dialog and admin use the same release version", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "orlon-code-release-"))
  t.after(() => rm(folder, { force: true, recursive: true }))
  process.env.ORLON_CODE_DIST_DIR = folder
  process.env.ORLON_ADMIN_DATA_DIR = folder
  const file = "orlon-code-win-x64.exe"
  await writeFile(join(folder, file), "fixture")

  const publicVersion = async () => (await (await GET()).json()).version
  assert.equal(await publicVersion(), null, "an unversioned installer cannot claim a version")

  const manifest = (size) =>
    ["version: 2.5.0", "files:", `  - url: ${file}`, `    size: ${size}`, `path: ${file}`, ""].join("\r\n")
  await writeFile(join(folder, "latest.yml"), manifest(30))
  assert.equal(await publicVersion(), null, "a stale manifest does not describe the installer")
  await writeFile(join(folder, "latest.yml"), manifest(7))
  const seeded = await readCodeRelease()
  assert.equal(seeded.version, "2.5.0")
  assert.equal(await publicVersion(), seeded.version)

  await saveCodeRelease({ ...seeded, version: "2.5.1" })
  assert.equal(await publicVersion(), "2.5.1", "the release published in Admin takes precedence")
})
