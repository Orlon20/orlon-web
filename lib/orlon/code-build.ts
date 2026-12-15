export const codeInstallerNames = {
  windows: "orlon-code-win-x64.exe",
  linux: "orlon-code-linux-x86_64.AppImage",
} as const

export const RELEASE_VERSION_RE =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

export function readCodeBuildManifest(source: string, filename: string) {
  if (source.length > 16_384) return null
  const version = /^version: *(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\r?$/m.exec(
    source
  )?.[1]
  const artifact = /^path: *([^\r\n]+)$/m.exec(source)?.[1]?.trim()
  const sha512 = /^sha512: *([A-Za-z0-9+/]{86}==)\r?$/m.exec(source)?.[1]
  const size = Number(/^ +size: *(\d+)\r?$/m.exec(source)?.[1])

  if (
    !version ||
    artifact !== filename ||
    !sha512 ||
    !Number.isSafeInteger(size) ||
    size <= 0
  )
    return null

  return { version, sha512, size }
}

export function codeArtifactKey(filename: string, sha512: string) {
  if (
    !Object.values(codeInstallerNames).some((name) => name === filename) ||
    !/^[A-Za-z0-9+/]{86}==$/.test(sha512)
  ) {
    return null
  }
  const digest = sha512.slice(0, -2).replace(/\+/g, "-").replace(/\//g, "_")
  return `builds/${digest}/${filename}`
}

const STAGING_ID_RE = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

export function stagedCodeArtifactKey(
  filename: string,
  sha512: string,
  stagingId: unknown
) {
  const key = codeArtifactKey(filename, sha512)
  if (!key || typeof stagingId !== "string" || !STAGING_ID_RE.test(stagingId)) {
    return null
  }
  return `${key.slice(0, -filename.length)}${stagingId}/${filename}`
}
