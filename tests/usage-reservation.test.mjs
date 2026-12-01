// Two requests arriving together must not both spend the last message.
//
// The old flow read `daily_message_count`, compared it with the limit, and
// wrote `count + 1` in a later statement. With concurrent requests every
// reader saw the same value, so a burst could pass the limit and each write
// overwrote the previous one. `reserveUsage` compares-and-swaps the row
// instead: the update only lands if the counter is still the value that was
// read, and a loser re-reads. These tests drive it through a fake table that
// behaves like Postgres — one writer wins per row version.
import assert from "node:assert/strict"
import { test } from "node:test"

import { reserveUsage, releaseUsage, UsageBusyError } from "../lib/usage.ts"
import { AUTH_DAILY_MESSAGE_LIMIT } from "../lib/config.ts"

/**
 * A single-row `users` table with row-version semantics.
 *
 * `update(...).eq(...).eq(...).select("id")` returns the updated rows only
 * when every filter still matches, which is what the real database does when
 * two statements touch the same row.
 */
function usersTable(row) {
  const state = { ...row }
  let version = 0
  const filtersOf = (spec) => spec

  function apply(patch, filters) {
    const matches = filters.every(([column, expected]) =>
      expected === null ? state[column] === null : state[column] === expected
    )
    if (!matches) return { data: [], error: null }
    Object.assign(state, patch)
    version++
    return { data: [{ id: state.id }], error: null }
  }

  function selectQuery() {
    const query = {
      select: () => query,
      eq: () => query,
      is: () => query,
      maybeSingle: async () => {
        // Yield, so concurrent callers genuinely interleave.
        await new Promise((resolve) => setImmediate(resolve))
        return { data: { ...state }, error: null }
      },
      then: undefined,
    }
    return query
  }

  function updateQuery(patch) {
    const filters = []
    const query = {
      eq(column, value) {
        filters.push([column, value])
        return query
      },
      is(column, value) {
        filters.push([column, value])
        return query
      },
      select() {
        return Promise.resolve(apply(patch, filters))
      },
    }
    return query
  }

  const client = {
    from(table) {
      assert.equal(table, "users")
      return {
        select: () => selectQuery(),
        update: (patch) => updateQuery(patch),
      }
    },
  }
  return { client, state, version: () => version }
}

const baseRow = {
  id: "user-1",
  message_count: 0,
  daily_message_count: 0,
  daily_reset: new Date().toISOString(),
  daily_pro_message_count: 0,
  daily_pro_reset: new Date().toISOString(),
  anonymous: false,
}

test("a burst cannot spend more messages than the allowance", async () => {
  const limit = AUTH_DAILY_MESSAGE_LIMIT
  const { client, state } = usersTable({
    ...baseRow,
    daily_message_count: limit - 1,
  })

  const attempts = await Promise.allSettled(
    Array.from({ length: 8 }, () =>
      reserveUsage(client, "user-1", "openrouter:meta-llama/llama-3.3-8b-instruct:free", true)
    )
  )

  const granted = attempts.filter((a) => a.status === "fulfilled")
  assert.equal(granted.length, 1, "only the last remaining message is granted")
  assert.equal(state.daily_message_count, limit)
})

test("every granted slot is counted exactly once", async () => {
  const { client, state } = usersTable({ ...baseRow })
  const count = 10

  const attempts = await Promise.all(
    Array.from({ length: count }, () =>
      reserveUsage(client, "user-1", "openrouter:meta-llama/llama-3.3-8b-instruct:free", true)
    )
  )

  assert.equal(attempts.length, count)
  assert.equal(state.daily_message_count, count, "no increment is lost")
})

test("a released slot is given back exactly once", async () => {
  const { client, state } = usersTable({ ...baseRow, daily_message_count: 3 })
  const reservation = await reserveUsage(
    client,
    "user-1",
    "openrouter:meta-llama/llama-3.3-8b-instruct:free",
    true
  )
  assert.equal(state.daily_message_count, 4)

  await releaseUsage(client, reservation)
  assert.equal(state.daily_message_count, 3)
  // The same reservation must not be handed back twice: a script that retries
  // the failing request in a loop would otherwise earn free messages.
  await releaseUsage(client, reservation)
  assert.equal(state.daily_message_count, 3)
})

test("a new UTC day starts the count again", async () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString()
  const { client, state } = usersTable({
    ...baseRow,
    daily_message_count: 99,
    daily_reset: yesterday,
  })

  await reserveUsage(
    client,
    "user-1",
    "openrouter:meta-llama/llama-3.3-8b-instruct:free",
    true
  )
  assert.equal(state.daily_message_count, 1)
  assert.ok(new Date(state.daily_reset) > new Date(yesterday))
})

test("a Pro model is refused to a guest before any counter is touched", async () => {
  const { client, state } = usersTable({ ...baseRow })
  await assert.rejects(
    () => reserveUsage(client, "user-1", "openai/gpt-5", false),
    (error) => error.code === "DAILY_LIMIT_REACHED"
  )
  assert.equal(state.daily_pro_message_count, 0)
})

test("an exhausted allowance is refused, not granted", async () => {
  const { client, state } = usersTable({
    ...baseRow,
    daily_message_count: AUTH_DAILY_MESSAGE_LIMIT,
  })
  await assert.rejects(
    () =>
      reserveUsage(
        client,
        "user-1",
        "openrouter:meta-llama/llama-3.3-8b-instruct:free",
        true
      ),
    (error) => error.code === "DAILY_LIMIT_REACHED"
  )
  assert.equal(state.daily_message_count, AUTH_DAILY_MESSAGE_LIMIT)
})

test("a row that never settles gives up instead of granting twice", async () => {
  // Every write loses: the row changes between the read and the update.
  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { ...baseRow, daily_message_count: 0 },
            error: null,
          }),
        }),
      }),
      update: () => {
        // Any chain of filters, always losing the race.
        const chain = {
          eq: () => chain,
          is: () => chain,
          select: async () => ({ data: [], error: null }),
        }
        return chain
      },
    }),
  }
  await assert.rejects(
    () =>
      reserveUsage(
        client,
        "user-1",
        "openrouter:meta-llama/llama-3.3-8b-instruct:free",
        true
      ),
    (error) => error instanceof UsageBusyError
  )
})

test("a refund never gives back a message someone else spent", async () => {
  const { client, state } = usersTable({ ...baseRow, daily_message_count: 3 })
  const first = await reserveUsage(
    client,
    "user-1",
    "openrouter:meta-llama/llama-3.3-8b-instruct:free",
    true
  )
  assert.equal(state.daily_message_count, 4)

  // A second request pays while the first is still deciding whether it failed.
  await reserveUsage(
    client,
    "user-1",
    "openrouter:meta-llama/llama-3.3-8b-instruct:free",
    true
  )
  assert.equal(state.daily_message_count, 5)

  // The first request now fails before streaming and asks for its slot back.
  // Its own slot is gone (the counter moved past it), so nothing is refunded:
  // refunding here would cancel the second request's message.
  await releaseUsage(client, first)
  assert.equal(state.daily_message_count, 5)
})

test("a refund after midnight does not touch today's count", async () => {
  const { client, state } = usersTable({
    ...baseRow,
    daily_message_count: 2,
    daily_reset: new Date(Date.now() - 86_400_000).toISOString(),
  })
  const reservation = await reserveUsage(
    client,
    "user-1",
    "openrouter:meta-llama/llama-3.3-8b-instruct:free",
    true
  )
  // The reservation reset the day and took the first message of it.
  assert.equal(state.daily_message_count, 1)

  await releaseUsage(client, reservation)
  assert.equal(state.daily_message_count, 0)
})
