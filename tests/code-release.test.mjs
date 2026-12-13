import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { deflateSync } from "node:zlib"
import { GET } from "../app/api/orlon/code-release/route.ts"
import { GET as getUpdate } from "../app/api/orlon/code-update/[filename]/route.ts"
import {
  buildElectronManifestYaml,
  readCodeRelease,
  saveCodeRelease,
  sha512Base64,
  writeReleaseArtifact,
} from "../lib/admin/code-release-store.ts"
import { codeArtifactKey } from "../lib/orlon/code-build.ts"
import { readInstallerVersion } from "../lib/orlon/installer-version.ts"

test("the download dialog and admin use the same release version", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "orlon-code-release-"))
  t.after(() => rm(folder, { force: true, recursive: true }))
  process.env.ORLON_CODE_DIST_DIR = folder
  process.env.ORLON_ADMIN_DATA_DIR = folder
  process.env.ORLON_CODE_RELEASE_DIR = folder
  const file = "orlon-code-win-x64.exe"
  await writeFile(join(folder, file), "fixture")

  const publicVersion = async () =>
    (await (await GET(new Request("https://orlon.local/api/orlon/code-release"))).json()).version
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
})

const reader = (bytes) => async (offset, length) =>
  new Uint8Array(bytes.subarray(offset, offset + length))

test("a Windows installer reports the version it was built as", async () => {
  const resource = Buffer.from("ProductVersion\0\x002.6.1\0", "utf16le")
  // Version resources sit at any offset, so an odd one must read the same.
  for (const padding of [64, 65]) {
    const exe = Buffer.concat([
      Buffer.from("MZ"),
      Buffer.alloc(padding),
      resource,
    ])
    assert.equal(await readInstallerVersion("windows", reader(exe)), "2.6.1")
  }
  assert.equal(
    await readInstallerVersion("windows", reader(Buffer.from("fixture"))),
    null
  )
})

test("an AppImage reports the version in its desktop entry", async () => {
  const entry = deflateSync(
    Buffer.from("[Desktop Entry]\nName=Orlon Code\nX-AppImage-Version=2.6.1\n")
  )
  const elf = Buffer.alloc(64)
  elf.set([0x7f, 0x45, 0x4c, 0x46])
  elf.writeBigUInt64LE(64n, 40)

  // One directory, one symlink and the desktop entry, as an unfragmented file.
  const directory = Buffer.alloc(32)
  directory.writeUInt16LE(1, 0)
  const link = Buffer.alloc(27)
  link.writeUInt16LE(3, 0)
  link.writeUInt32LE(3, 20)
  const file = Buffer.alloc(36)
  file.writeUInt16LE(2, 0)
  file.writeUInt32LE(96, 16)
  file.writeUInt32LE(0xffffffff, 20)
  file.writeUInt32LE(70, 28)
  file.writeUInt32LE(entry.length, 32)
  const inodes = deflateSync(Buffer.concat([directory, link, file]))
  const header = Buffer.alloc(2)
  header.writeUInt16LE(inodes.length)

  const superblock = Buffer.alloc(96)
  superblock.write("hsqs")
  superblock.writeUInt32LE(131072, 12)
  superblock.writeUInt16LE(1, 20)
  const start = 96 + entry.length
  superblock.writeBigUInt64LE(BigInt(start), 64)
  superblock.writeBigUInt64LE(BigInt(start + 2 + inodes.length), 72)

  const image = Buffer.concat([elf, superblock, entry, header, inodes])
  assert.equal(await readInstallerVersion("linux", reader(image)), "2.6.1")
  assert.equal(
    await readInstallerVersion("linux", reader(Buffer.from("fixture"))),
    null
  )
})
