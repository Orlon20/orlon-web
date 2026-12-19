// "I want u to say things shorter" is remembered without the word "remember",
// replaces an older preference about the same thing, and reaches every reply.
import assert from "node:assert/strict"
import { test } from "node:test"

const store = new Map()
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
}
const {
  accountMemoryScope,
  clearLocalMemories,
  extractAnswerPreference,
  extractForgetQuery,
  extractRememberedFacts,
  readClientMemoryPreferences,
  readLocalMemories,
  updateLocalMemoriesFromTurn,
  writeClientMemoryPreferences,
} = await import("../lib/orlon/client-memory.ts")
const { mergeAndSelectMemories, selectDirectMemories } = await import(
  "../lib/orlon/memory-server.ts"
)

test("standing answer preferences are captured from ordinary phrasing", () => {
  for (const text of [
    "i want u to say things shorter",
    "keep your answers short",
    "stop using emojis",
    "from now on be more casual",
    "always explain step by step",
    "can you always use metric units",
    "dont use bullet points",
    "please keep ur replies brief",
    "from now on talk to me in spanish",
    "i prefer short answers",
    "never use tables on mobile",
  ]) {
    const note = extractAnswerPreference(text)
    assert.ok(note && note.startsWith("Answer preference: "), text)
  }
})

test("one-off edits, requests and ordinary questions are not saved", () => {
  for (const text of [
    "make this shorter",
    "can you make it more casual",
    "rewrite the above in bullet points",
    "what is a short story",
    "explain photosynthesis",
    "i always forget my keys",
    "explain why the sky is always blue",
    "i want you to write a short story about a dragon",
    "translate hello to spanish",
    "never gonna give you up lyrics",
    "what's the longest river in the world",
    "stop words in nlp",
    "give me a list of 10 healthy snacks",
  ]) {
    assert.equal(extractAnswerPreference(text), null, text)
  }
})

test("a newer preference about the same thing replaces the old one", () => {
  store.clear()
  updateLocalMemoriesFromTurn("always give me detailed answers", "u1")
  updateLocalMemoriesFromTurn("stop using emojis", "u1")
  const after = updateLocalMemoriesFromTurn("i want u to say things shorter", "u1")
  assert.equal(after.length, 2)
  assert.ok(after.some((n) => /emojis/.test(n)), "the emoji preference stays")
  assert.ok(after.some((n) => /shorter/.test(n)), "the new length preference is kept")
  assert.ok(!after.some((n) => /detailed/.test(n)), "the old length preference is gone")
})

test("a saved answer preference is sent with unrelated questions", () => {
  const picked = selectDirectMemories(
    {
      enabled: true,
      history_enabled: true,
      items: [
        { id: "1", text: "Answer preference: i want u to say things shorter", project_id: null },
        { id: "2", text: "Has a dog named Rex", project_id: null },
      ],
    },
    "how do vaccines work"
  )
  assert.ok(picked.some((n) => /shorter/.test(n)))
  assert.ok(!picked.some((n) => /Rex/.test(n)), "an unrelated fact is not")
})

test("a lasting answer preference is followed, not searched", async () => {
  const { needsWebSearch } = await import("../lib/orlon/search-intent.ts")
  assert.equal(needsWebSearch("from now on i want u to keep your answers short"), false)
  assert.equal(needsWebSearch("stop using emojis"), false)
  const route = (await import("node:fs")).readFileSync(new URL("../app/api/chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /isStandingAnswerPreference\(lastUserText\)/)
})

test("saved answer preferences are sent as rules, not background", async () => {
  const { answerPreferencesIn } = await import("../lib/orlon/answer-preference.ts")
  assert.deepEqual(
    answerPreferencesIn(["Has a dog named Rex", "Answer preference: keep your answers short"]),
    ["keep your answers short"]
  )
  const route = (await import("node:fs")).readFileSync(new URL("../app/api/chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /How this person wants every answer/)
  assert.match(route, /follow these over the default length and format/)
})

test("multi-clause fact capture, slot replacement, and code-fence safety", () => {
  store.clear()
  const extracted = extractRememberedFacts(
    "Hey! My name is Alex and I live in Seattle. ```js\n// call me FakeCode\n```"
  )
  assert.ok(extracted.some((item) => /Alex/i.test(item)))
  assert.ok(extracted.some((item) => /Seattle/i.test(item)))
  assert.ok(!extracted.some((item) => /FakeCode/i.test(item)))

  updateLocalMemoriesFromTurn("My name is Alex. I live in Seattle.", "u2")
  const updated = updateLocalMemoriesFromTurn("Call me John and I moved to Toronto.", "u2")
  assert.ok(updated.some((item) => /John/i.test(item)))
  assert.ok(!updated.some((item) => /Alex/i.test(item)), "stale name slot replaced")
  assert.ok(updated.some((item) => /Toronto/i.test(item)))
  assert.ok(!updated.some((item) => /Seattle/i.test(item)), "stale location slot replaced")
})

test("chat and Settings share one account memory scope", () => {
  store.clear()
  assert.equal(accountMemoryScope("alex"), "user-alex")
  assert.equal(accountMemoryScope(null), "guest")

  const scope = accountMemoryScope("alex")
  writeClientMemoryPreferences(scope, { enabled: false })
  assert.equal(readClientMemoryPreferences(scope).enabled, false)
  assert.deepEqual(updateLocalMemoriesFromTurn("Call me Alex", scope), [])
  clearLocalMemories(scope)
  assert.deepEqual(readLocalMemories(scope), [])
})

test("ordinary I'm facts are not captured as names or overwrite identity", () => {
  const extracted = extractRememberedFacts(
    "I'm allergic to peanuts. I'm a developer. I'm on UTC+2."
  )
  assert.ok(extracted.some((item) => /allergic to peanuts/i.test(item)))
  assert.ok(extracted.some((item) => /developer/i.test(item)))
  assert.ok(extracted.some((item) => /UTC\+2/i.test(item)))
  assert.ok(!extracted.some((item) => /^I'?m allergic$/i.test(item)))

  store.clear()
  updateLocalMemoriesFromTurn("Call me Alex", "facts")
  updateLocalMemoriesFromTurn("I'm allergic to peanuts", "facts")
  updateLocalMemoriesFromTurn("I'm on UTC+2", "facts")
  const renamed = updateLocalMemoriesFromTurn("Call me John", "facts")
  assert.ok(renamed.some((item) => /John/.test(item)))
  assert.ok(!renamed.some((item) => /Alex/.test(item)))
  assert.ok(renamed.some((item) => /allergic to peanuts/i.test(item)))
  assert.ok(renamed.some((item) => /UTC\+2/i.test(item)))

  const updatedAllergy = updateLocalMemoriesFromTurn(
    "I'm allergic to shellfish",
    "facts"
  )
  assert.ok(updatedAllergy.some((item) => /shellfish/i.test(item)))
  assert.ok(!updatedAllergy.some((item) => /peanuts/i.test(item)))
})

test("forget ignores conversational filler and only removes matching memories", () => {
  store.clear()
  updateLocalMemoriesFromTurn("Remember I live about 20km from Paris", "forget")
  updateLocalMemoriesFromTurn("Remember I have a bug in my app", "forget")
  updateLocalMemoriesFromTurn("Remember I like tea", "forget")
  const before = readLocalMemories("forget")
  assert.equal(before.length, 3)

  assert.equal(extractForgetQuery("forget about it"), null)
  assert.equal(extractForgetQuery("forget about that earlier bug"), null)
  assert.deepEqual(updateLocalMemoriesFromTurn("forget about it", "forget"), before)
  assert.deepEqual(
    updateLocalMemoriesFromTurn("forget about that earlier bug", "forget"),
    before
  )

  const afterTea = updateLocalMemoriesFromTurn("forget my tea", "forget")
  assert.ok(!afterTea.some((item) => /tea/i.test(item)))
  assert.ok(afterTea.some((item) => /Paris/i.test(item)))
  assert.ok(afterTea.some((item) => /bug/i.test(item)))

  assert.deepEqual(updateLocalMemoriesFromTurn("forget all my memories", "forget"), [])
})

test("meta recall queries and merged memories surface core identity without stale duplicates", () => {
  const recalled = mergeAndSelectMemories(
    ["Call me Alex", "Lives in Seattle"],
    ["Call me John", "I live in Toronto"],
    "What do you know about me?"
  )
  assert.ok(recalled.some((m) => /John/i.test(m)))
  assert.ok(!recalled.some((m) => /Alex/i.test(m)))
  assert.ok(recalled.some((m) => /Toronto/i.test(m)))
  assert.ok(!recalled.some((m) => /Seattle/i.test(m)))
})
