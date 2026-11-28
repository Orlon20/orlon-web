// Lets node resolve extensionless relative imports inside lib/*.ts (as the
// bundler does), so tests can load TypeScript modules that import each other.
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context)
  } catch (error) {
    if (error?.code === "ERR_MODULE_NOT_FOUND" && specifier.startsWith(".") && !/\.\w+$/.test(specifier))
      return next(`${specifier}.ts`, context)
    throw error
  }
}
