/**
 * D1 persistence for a Worker deployment. The Node builds keep using their
 * local files; when a DB binding is present, the same small JSON documents
 * live in D1 and every write is compare-and-swapped so two isolates cannot
 * silently overwrite each other.
 */

type D1Result = { success: boolean; meta?: { changes?: number } }
type D1Statement = {
  bind: (...values: unknown[]) => D1Statement
  first: <T = Record<string, unknown>>() => Promise<T | null>
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>
  run: () => Promise<D1Result>
}
export type D1DatabaseLike = {
  prepare: (sql: string) => D1Statement
  batch: (statements: D1Statement[]) => Promise<D1Result[]>
}

let database: Promise<D1DatabaseLike | null> | null = null
let schema: Promise<void> | null = null

async function connect() {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const context = getCloudflareContext()
    const db = (context?.env as Record<string, unknown> | undefined)?.DB
    return db && typeof (db as D1DatabaseLike).prepare === "function"
      ? (db as D1DatabaseLike)
      : null
  } catch {
    return null
  }
}

export async function d1() {
  if (!database) database = connect()
  return database
}

async function ensureSchema(db: D1DatabaseLike) {
  if (!schema) {
    schema = db
      .batch([
        db
          .prepare(
            `CREATE TABLE IF NOT EXISTS app_state (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL,
              version INTEGER NOT NULL,
              updated_at INTEGER NOT NULL
            )`
          )
          .bind(),
        db
          .prepare(
            `CREATE TABLE IF NOT EXISTS admin_audit (
              seq INTEGER PRIMARY KEY AUTOINCREMENT,
              at INTEGER NOT NULL,
              actor_id TEXT NOT NULL,
              actor_username TEXT NOT NULL,
              action TEXT NOT NULL,
              target TEXT,
              detail TEXT,
              prev_hash TEXT NOT NULL UNIQUE,
              hash TEXT NOT NULL
            )`
          )
          .bind(),
        db
          .prepare(
            `CREATE INDEX IF NOT EXISTS idx_admin_audit_at ON admin_audit(at DESC)`
          )
          .bind(),
        db
          .prepare(
            `CREATE INDEX IF NOT EXISTS idx_app_state_updated ON app_state(updated_at DESC)`
          )
          .bind(),
      ])
      .then(() => undefined)
      .catch((error) => {
        schema = null
        throw error
      })
  }
  return schema
}

export async function d1Ready() {
  const db = await d1()
  if (db) await ensureSchema(db)
  return db
}

export async function d1Read<T>(key: string) {
  const db = await d1()
  if (!db) return null
  const select = () =>
    db
      .prepare("SELECT value, version FROM app_state WHERE key = ?")
      .bind(key)
      .first<{ value: string; version: number }>()
  // The table exists on every deployment but a brand new one, so a read goes
  // straight to it. Creating it first cost each new instance a write to the
  // primary database before its first answer.
  const row = await select().catch(async (error) => {
    if (!/no such table/i.test(String(error))) throw error
    await ensureSchema(db)
    return select()
  })
  if (!row) return null
  try {
    return { value: JSON.parse(row.value) as T, version: Number(row.version) }
  } catch {
    return null
  }
}

export async function d1WriteDoc<T>(
  key: string,
  value: T,
  version: number | null
) {
  const db = await d1Ready()
  if (!db) throw new Error("D1 is not available.")
  return d1Write(db, key, value, version)
}

async function d1Write<T>(
  db: D1DatabaseLike,
  key: string,
  value: T,
  version: number | null
) {
  const text = JSON.stringify(value)
  if (version === null) {
    const result = await db
      .prepare(
        `INSERT INTO app_state (key, value, version, updated_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(key) DO NOTHING`
      )
      .bind(key, text, Date.now())
      .run()
    return Number(result.meta?.changes) === 1
  }
  const result = await db
    .prepare(
      `UPDATE app_state
       SET value = ?, version = version + 1, updated_at = ?
       WHERE key = ? AND version = ?`
    )
    .bind(text, Date.now(), key, version)
    .run()
  return Number(result.meta?.changes) === 1
}

/**
 * Read, change and write a JSON document. On a concurrent write the work is
 * run again with the new value, never with a stale one.
 */
export async function d1Mutate<T, R>(
  key: string,
  fallback: T,
  work: (
    value: T
  ) =>
    | Promise<{ value: T; result: R; unchanged?: boolean }>
    | { value: T; result: R; unchanged?: boolean }
): Promise<R> {
  const db = await d1Ready()
  if (!db) throw new Error("D1 is not available.")
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await d1Read<T>(key)
    const value = current ? current.value : structuredClone(fallback)
    const next = await work(value)
    if (next.unchanged) return next.result
    if (await d1Write(db, key, next.value, current?.version ?? null)) {
      return next.result
    }
  }
  throw new Error("D1 kept changing while this update was being saved.")
}

export async function d1GetOrCreate<T>(key: string, fallback: T): Promise<T> {
  const existing = await d1Read<T>(key)
  if (existing) return existing.value
  const db = await d1Ready()
  if (!db) throw new Error("D1 is not available.")
  if (await d1Write(db, key, fallback, null)) return fallback
  const raced = await d1Read<T>(key)
  if (raced) return raced.value
  throw new Error("D1 could not create the initial value.")
}

export async function d1AuditRows<T>(limit?: number) {
  const db = await d1Ready()
  if (!db) return [] as T[]
  const sql = limit
    ? "SELECT * FROM admin_audit ORDER BY seq DESC LIMIT ?"
    : "SELECT * FROM admin_audit ORDER BY seq ASC"
  const statement = db.prepare(sql)
  const result = await (
    limit ? statement.bind(limit) : statement.bind()
  ).all<T>()
  return result.results ?? []
}

export async function d1InsertAudit(entry: {
  seq: number
  at: number
  actorId: string
  actorUsername: string
  action: string
  target: string | null
  detail: string | null
  prevHash: string
  hash: string
}) {
  const db = await d1Ready()
  if (!db) throw new Error("D1 is not available.")
  const result = await db
    .prepare(
      `INSERT INTO admin_audit
       (seq, at, actor_id, actor_username, action, target, detail, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING`
    )
    .bind(
      entry.seq,
      entry.at,
      entry.actorId,
      entry.actorUsername,
      entry.action,
      entry.target,
      entry.detail,
      entry.prevHash,
      entry.hash
    )
    .run()
  return Number(result.meta?.changes) === 1
}

export async function d1AuditCount() {
  const db = await d1Ready()
  if (!db) return 0
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM admin_audit")
    .bind()
    .first<{ n: number }>()
  return Number(row?.n) || 0
}

export async function d1AuditLast<T>() {
  const db = await d1Ready()
  if (!db) return null
  return db
    .prepare("SELECT * FROM admin_audit ORDER BY seq DESC LIMIT 1")
    .bind()
    .first<T>()
}
