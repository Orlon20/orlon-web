import assert from "node:assert/strict"
import { test } from "node:test"

const key = Buffer.alloc(32, 7).toString("base64")
process.env.ENCRYPTION_KEY = key
const { decryptKey, encryptKey, maskKey } = await import("../lib/encryption.ts")

test("provider keys round-trip through AES-256-GCM", () => {
  const encrypted = encryptKey("sk-test-1234567890")
  assert.notEqual(encrypted.encrypted, "sk-test-1234567890")
  assert.equal(
    decryptKey(encrypted.encrypted, encrypted.iv),
    "sk-test-1234567890"
  )
})

test("masking never exposes more than the edges", () => {
  assert.equal(maskKey("abcd1234efgh"), "abcd****efgh")
  assert.equal(maskKey("short"), "*****")
})
