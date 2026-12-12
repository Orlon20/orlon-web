import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export async function resolve(specifier, context, next) {
  if (specifier === "next/headers") {
    return next(
      pathToFileURL(path.join(process.cwd(), "tests/stubs/next-headers.mjs"))
        .href,
      context
    )
  }
  if (specifier === "next/server") return next("next/server.js", context)
  if (specifier.startsWith("@/")) {
    const base = path.join(process.cwd(), specifier.slice(2))
    const found = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ].find((candidate) => {
      try {
        return statSync(candidate).isFile()
      } catch {
        return false
      }
    })
    if (found) return next(pathToFileURL(found).href, context)
  }
  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !/\.[a-z]+$/i.test(specifier)
  ) {
    try {
      return await next(`${specifier}.ts`, context)
    } catch {
      try {
        return await next(`${specifier}/index.ts`, context)
      } catch {
        // fall through
      }
    }
  }
  return next(specifier, context)
}
