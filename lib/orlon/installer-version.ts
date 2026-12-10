import { RELEASE_VERSION_RE } from "@/lib/orlon/code-build"

/** Reads `length` bytes at `offset`; shorter at the end of the file. */
export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>

/**
 * The version an Orlon Code installer was built as, read from the file itself.
 *
 * Installed apps compare the update feed with the version compiled into them. A feed that names any other number
 * makes every app download the same build and restart into the same version, forever, so a release must be labelled
 * from here and never by hand. Returns null when the file carries no readable version.
 */
export async function readInstallerVersion(
  platform: "windows" | "linux",
  read: ReadBytes
): Promise<string | null> {
  try {
    const version =
      platform === "windows"
        ? await windowsVersion(read)
        : await appImageVersion(read)
    return version && RELEASE_VERSION_RE.test(version) ? version : null
  } catch {
    return null
  }
}

/** The ProductVersion string of the executable's version resource, which precedes the packed app. */
async function windowsVersion(read: ReadBytes) {
  const head = await read(0, 1024 * 1024)
  if (head[0] !== 0x4d || head[1] !== 0x5a) return null
  // Latin-1 keeps one character per byte, so UTF-16 text reads as "P\0r\0o\0…" at any alignment.
  const text = new TextDecoder("latin1").decode(head)
  const key = [..."ProductVersion"].map((char) => `${char}\0`).join("")
  const at = text.indexOf(key)
  if (at === -1) return null
  const value = /^\0+((?:[0-9A-Za-z.-]\0)+)/.exec(
    text.slice(at + key.length, at + key.length + 256)
  )?.[1]
  return value?.replaceAll("\0", "") ?? null
}

/** X-AppImage-Version from the desktop entry inside the AppImage's squashfs. */
async function appImageVersion(read: ReadBytes) {
  const elf = view(await read(0, 64))
  if (elf.getUint32(0) !== 0x7f454c46) return null
  // The filesystem starts where the ELF runtime ends, after its section headers.
  const base =
    Number(elf.getBigUint64(40, true)) +
    elf.getUint16(58, true) * elf.getUint16(60, true)

  const superblock = view(await read(base, 96))
  const gzip = superblock.getUint16(20, true) === 1
  if (superblock.getUint32(0) !== 0x68737173 || !gzip) return null
  const blockSize = superblock.getUint32(12, true)
  const inodeStart = Number(superblock.getBigUint64(64, true))
  const inodeEnd = Number(superblock.getBigUint64(72, true))
  if (inodeEnd <= inodeStart || inodeEnd - inodeStart > 16 * 1024 * 1024)
    return null

  const inodes = await metadata(
    await read(base + inodeStart, inodeEnd - inodeStart)
  )
  for (const file of smallFiles(inodes, blockSize)) {
    const block = await read(base + file.start, file.stored)
    const text = new TextDecoder().decode(
      file.compressed ? await inflate(block) : block
    )
    const version = /^X-AppImage-Version=(\S+)$/m.exec(text)?.[1]
    if (version) return version
  }
  return null
}

/** Joins squashfs metadata blocks: a 16-bit length each, whose top bit marks an uncompressed block. */
async function metadata(table: Uint8Array) {
  const source = view(table)
  const blocks: Uint8Array[] = []
  for (let at = 0; at + 2 <= table.length; ) {
    const header = source.getUint16(at, true)
    const end = at + 2 + (header & 0x7fff)
    const block = table.subarray(at + 2, end)
    blocks.push(header & 0x8000 ? block : await inflate(block))
    at = end
  }
  return new Uint8Array(await new Blob(blocks as BlobPart[]).arrayBuffer())
}

/** Single-block files small enough to be a desktop entry. */
function smallFiles(table: Uint8Array, blockSize: number) {
  const inodes = view(table)
  const files: { start: number; stored: number; compressed: boolean }[] = []
  for (let at = 0; at + 16 <= table.length; ) {
    const type = inodes.getUint16(at, true)
    if (type === 2 || type === 9) {
      const extended = type === 9
      const start = extended
        ? Number(inodes.getBigUint64(at + 16, true))
        : inodes.getUint32(at + 16, true)
      const size = extended
        ? Number(inodes.getBigUint64(at + 24, true))
        : inodes.getUint32(at + 28, true)
      const fragment = inodes.getUint32(at + (extended ? 44 : 20), true)
      const sizes = at + (extended ? 56 : 32)
      const blocks =
        fragment === 0xffffffff
          ? Math.ceil(size / blockSize)
          : Math.floor(size / blockSize)
      if (blocks === 1 && size <= 4096) {
        const stored = inodes.getUint32(sizes, true)
        files.push({
          start,
          stored: stored & 0xffffff,
          compressed: (stored & 0x1000000) === 0,
        })
      }
      at = sizes + blocks * 4
      continue
    }
    if (type === 1) {
      at += 32
      continue
    }
    if (type === 3 || type === 10) {
      at += 24 + inodes.getUint32(at + 20, true) + (type === 10 ? 4 : 0)
      continue
    }
    if (type === 8) {
      const entries = inodes.getUint16(at + 32, true)
      at += 40
      for (let entry = 0; entry < entries; entry++)
        at += 12 + inodes.getUint32(at + 8, true) + 1
      continue
    }
    // Devices and sockets never appear in an AppImage.
    break
  }
  return files
}

async function inflate(block: Uint8Array) {
  const stream = new Blob([block as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function view(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}
