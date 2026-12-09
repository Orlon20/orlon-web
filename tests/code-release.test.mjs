import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { GET } from "../app/api/orlon/code-release/route.ts"
import { GET as getUpdate } from "../app/api/orlon/code-update/[filename]/route.ts"
import {
  readCodeRelease,
  saveCodeRelease,
  sha512Base64,
  writeReleaseArtifact,
} from "../lib/admin/code-release-store.ts"
import { buildElectronManifestYaml } from "../lib/admin/code-release-store.ts"
import {
  bumpPatchVersion,
  codeArtifactKey,
} from "../lib/orlon/code-build.ts"

test("the download dialog and admin use the same release version", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "orlon-code-release-"))
  t.after(() => rm(folder, { force: true, recursive: true }))
  process.env.ORLON_CODE_DIST_DIR = folder
  process.env.ORLON_ADMIN_DATA_DIR = folder
  process.env.ORLON_CODE_RELEASE_DIR = folder
  const file = "orlon-code-win-x64.exe"
  await writeFile(join(folder, file), "fixture")

  const publicVersion = async () => (await (await GET()).json()).version
  assert.equal(
    await publicVersion(),
    null,
    "an unversioned installer cannot claim a version"
  )

  const sha = await sha512Base64(Buffer.from("fixture"))
  const manifest = (size) =>
    [
      "version: 2.5.0",
      "files:",
      `  - url: ${file}`,
      `    size: ${size}`,
      `path: ${file}`,
      `sha512: ${sha}`,
      "",
    ].join("\r\n")

  const update = (filename, digest) =>
    getUpdate(
      new Request(
        `https://orlon.org/api/orlon/code-update/${filename}${digest ? `?sha512=${encodeURIComponent(digest)}` : ""}`
      ),
      { params: Promise.resolve({ filename }) }
    )
  await writeFile(join(folder, "latest.yml"), manifest(30))
  assert.equal(
    await publicVersion(),
    null,
    "a stale manifest does not describe the installer"
  )
  await writeFile(join(folder, "latest.yml"), manifest(7))
  const seeded = await readCodeRelease()
  assert.equal(seeded.version, "2.5.0")
  assert.equal(await publicVersion(), seeded.version)

  await saveCodeRelease({ ...seeded, version: "2.5.1" })
  assert.equal(
    await publicVersion(),
    "2.5.1",
    "the release published in Admin takes precedence"
  )
  const updateManifest = await (await update("latest.yml")).text()
  assert.ok(
    updateManifest.startsWith("version: 2.5.0\norlonArtifactVersion: 2.5.0\n")
  )
  assert.equal((await update("latest-linux.yml")).status, 404)

  const legacy = { ...seeded.windows, version: undefined }
  await saveCodeRelease({ ...seeded, version: "2.5.7", windows: legacy })
  assert.equal(
    (await update("latest.yml")).status,
    404,
    "a manually labeled installer must not auto-install"
  )

  // A partially staged release must leave the currently published bytes available.
  const fresh = Buffer.from("new verified installer")
  const newSHA = await sha512Base64(fresh)
  const storageKey = codeArtifactKey(file, newSHA)
  await writeReleaseArtifact(storageKey, fresh)
  assert.equal(await (await update(file, sha)).text(), "fixture")

  await saveCodeRelease({
    ...seeded,
    version: "2.5.1",
    windows: {
      ...seeded.windows,
      version: "2.5.1",
      sha512: newSHA,
      size: fresh.length,
      storageKey,
    },
  })
  assert.equal((await update(file, sha)).status, 404)
  assert.equal(await (await update(file, newSHA)).text(), fresh.toString())
})

test("a version-only publish still yields a valid electron manifest", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "orlon-code-release-"))
  t.after(() => rm(folder, { force: true, recursive: true }))
  process.env.ORLON_CODE_RELEASE_DIR = folder
  const buf = Buffer.from("fixture")
  const file = "orlon-code-win-x64.exe"
  const sha = await sha512Base64(buf)
  const key = codeArtifactKey(file, sha)
  await writeReleaseArtifact(key, buf)

  const saved = await saveCodeRelease({
    version: "2.5.1",
    publishedAt: new Date().toISOString(),
    windows: {
      version: "2.5.1",
      filename: file,
      size: buf.length,
      sha512: sha,
      storageKey: key,
      updatedAt: Date.now(),
    },
  })
  const yaml = buildElectronManifestYaml(
    saved,
    saved.windows,
    "https://orlon.org"
  )
  assert.ok(yaml, "manifest is generated without an uploaded YAML")
  assert.match(yaml, /^version: 2\.5\.1$/m)
  assert.ok(yaml.includes(`sha512: ${sha}`))
  assert.ok(yaml.includes("size: 7"))
  const linux = buildElectronManifestYaml(
    saved,
    {
      version: "2.5.1",
      filename: "orlon-code-linux-x86_64.AppImage",
      size: 7,
      sha512: sha,
      updatedAt: Date.now(),
    },
    "https://orlon.org"
  )
  assert.ok(linux)
  assert.match(linux, /orlon-code-linux-x86_64\.AppImage/)
  assert.equal(bumpPatchVersion(null), "1.0.0")
  assert.equal(bumpPatchVersion("2.5.1"), "2.5.2")
  assert.equal(bumpPatchVersion("2.5.1-beta.1"), "2.5.2")
})
