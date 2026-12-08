// "I want u to say things shorter" is remembered without the word "remember",
// replaces an older preference about the same thing, and reaches every reply.
import assert from "node:assert/strict"
import { test } from "node:test"

const store = new Map()
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  },
}
const {
  extractAnswerPreference,
  extractRememberedFacts,
  updateLocalMemoriesFromTurn,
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
