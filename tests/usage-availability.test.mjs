// Losing usage tracking must refuse the request, not answer for free.
//
// The daily allowance lives in the usage counters, so a deployment that cannot
// reach them has no limit at all: every guest and every account becomes
// unlimited. The old check only covered one of those cases, and left the other
// answering without charging anything.
import assert from "node:assert/strict"
import { test } from "node:test"

import { shouldRefuseUntrackedChat } from "../lib/server/usage-availability.ts"

test("a deployment with Supabase configured refuses an untracked chat", () => {
  assert.equal(
    shouldRefuseUntrackedChat({
      isSupabaseEnabled: true,
      nodeEnv: "production",
    }),
    true
  )
})

test("a production deployment with no Supabase refuses an untracked chat", () => {
  assert.equal(
    shouldRefuseUntrackedChat({
      isSupabaseEnabled: false,
      nodeEnv: "production",
    }),
    true
  )
})

test("a preview or test build refuses too, so only development is exempt", () => {
  for (const nodeEnv of ["test", "staging", undefined]) {
    assert.equal(
      shouldRefuseUntrackedChat({
        isSupabaseEnabled: false,
        nodeEnv,
      }),
      true,
      `${nodeEnv} must fail closed`
    )
  }
})

test("local development without Supabase still answers", () => {
  assert.equal(
    shouldRefuseUntrackedChat({
      isSupabaseEnabled: false,
      nodeEnv: "development",
    }),
    false
  )
})

test("the helper is only consulted when the client is missing", () => {
  // In development with Supabase configured the identity check would have
  // returned a client, so the branch is never reached; the helper still
  // refuses rather than answering untracked.
  assert.equal(
    shouldRefuseUntrackedChat({
      isSupabaseEnabled: true,
      nodeEnv: "development",
    }),
    true
  )
})
