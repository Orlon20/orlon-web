// Whether a turn may use the web. The failure this guards against is a search
// on work that has nothing to look up: editing the person's own draft, or
// drawing a picture. Both used to search, which added latency and citations to
// text that was already in the message.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { needsWebSearch } = await import("../lib/orlon/search-intent.ts")

test("editing the person's own text never searches", () => {
  for (const text of [
    "Improve this text: Our team delivers solutions that help clients achieve their goals.",
    "Make this paragraph clearer and more concise",
    "Rewrite this email to sound friendlier",
    "Polish this sentence for me",
    "Tighten this copy",
    "Make the previous text more professional",
    "Fix the grammar in this paragraph",
    "Can you improve my resume summary?",
    "Rewrite this to be shorter",
    "Edit this so it reads better",
    "Make it less formal",
    "Proofread this paragraph for spelling",
    "Clean up my cover letter",
    "Summarise this article I pasted below",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("a bare editing or continuation follow-up never searches", () => {
  // "expand it as much as you can" on a fresh chat used to search the web and
  // then expand Orlon's own guidelines because there was no other "it".
  for (const text of [
    "expand it as much as you can",
    "expand this",
    "make it longer",
    "rewrite it",
    "summarize this",
    "translate this to Spanish",
    "continue",
    "go deeper",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("making a picture never searches", () => {
  for (const text of [
    "Generate a logo for my bakery",
    "Make me a wallpaper",
    "Make the previous image more realistic",
    "Create an icon for a coffee shop",
    "Draw a fox in watercolour",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("a real information need still searches", () => {
  for (const text of [
    "What's the latest React version?",
    "Who is the current CEO of Anthropic?",
    "Search the web for the best laptops 2026",
    "What are current mortgage rates?",
    "Compare the iPhone 16 and Pixel 9 prices today",
    "Is there news about the Orion launch?",
    "Improve my text and also find the latest stats on remote work",
    "What is the weather in Lisbon this week?",
  ]) {
    assert.equal(needsWebSearch(text), true, text)
  }
})

test("an explicit instruction to search still wins over an editing verb", () => {
  // The search classes are checked before the editing ones, so a person who
  // asks for both gets both.
  assert.equal(
    needsWebSearch("Search the web, then improve my paragraph about it"),
    true
  )
})

test("an explicit instruction not to search is still honoured", () => {
  assert.equal(
    needsWebSearch("Explain this without searching the web, using only the text above"),
    false
  )
})

// Informal, short and misspelled questions are read for what they mean.
test("informal questions are understood, not pattern-matched on their spelling", async () => {
  const { classifyIntent } = await import("../lib/orlon/intent.ts")
  const searches = [
    "is 7/11 going out of business",
    "is chatgpt down",
    "did they file for bankruptcy",
    "whos the ceo of openai now",
    "who won the game last nite",
    "recomend a good budget phone",
  ]
  for (const q of searches) assert.equal(needsWebSearch(q), true, q)
  const stable = ["whats the capital of australia", "how many ozs in a cup", "convert 3 tbsp to ml"]
  for (const q of stable) assert.equal(needsWebSearch(q), false, q)

  // "7/11" and "24/7" are names, not fractions.
  assert.ok(!classifyIntent("is 7/11 going out of business").intents.includes("math"))
  assert.ok(!classifyIntent("is the gym open 24/7").intents.includes("math"))
  assert.ok(classifyIntent("what is 3/4").intents.includes("math"))
  assert.ok(classifyIntent("12 / 4 + 3").intents.includes("math"))
})

test("a follow-up about a company's fate still searches", async () => {
  const { classifyIntent } = await import("../lib/orlon/intent.ts")
  const profile = classifyIntent("is it going out of business?", {
    context: { isFollowUp: true, isAnaphoric: true },
  })
  assert.equal(profile.tools.webSearch, true)
  assert.ok(profile.intents.includes("current_info"))
})

test("how-it-works questions about stable things answer from knowledge", () => {
  for (const q of ["how do vaccines work", "why do leaves change color", "how does photosynthesis work?", "how do planes fly"])
    assert.equal(needsWebSearch(q), false, q)
  for (const q of ["how does the iphone 17 camera work", "how does the latest gemini model work"])
    assert.equal(needsWebSearch(q), true, q)
})

test("statements about yourself and questions about past chats never search", () => {
  for (const q of ["im the owner of the app ur running on", "Have i ever talked about opencode before", "did i mention my sister earlier", "do you remember what i said about my exam"])
    assert.equal(needsWebSearch(q), false, q)
  for (const q of ["u know whats the weather in boston", "is u2 touring in 2027"])
    assert.equal(needsWebSearch(q), true, q)
})

test("general advice answers from knowledge; current or product advice still searches", async () => {
  for (const q of ["Give me 5 tips to focus while studying", "what are some ways to sleep better", "ideas for a birthday party", "give me advice on public speaking"])
    assert.equal(needsWebSearch(q), false, q)
  for (const q of ["tips for the latest iphone", "what are the best laptops right now", "ways to save on car insurance"])
    assert.equal(needsWebSearch(q), true, q)
  const { buildOrlonInstructions } = await import("../lib/prompt/build.ts")
  assert.match(buildOrlonInstructions({ search: true }), /or narrate the search/)
})

test("everyday messages answer at once; questions about the world may still search", () => {
  for (const q of ["Reply with just the word pineapple", "I feel sad today", "plan a 3 day workout", "what should I cook with eggs and rice", "help me study for biology", "my dog ate my homework this week", "I had a rough day at work and need to vent right now", "let's play a word game together"])
    assert.equal(needsWebSearch(q), false, q)
  for (const q of ["I heard the iphone 17 costs more today", "my flight was cancelled, what are the current rules", "tell me about Anthropic's funding", "Plan a 3 day trip to Tokyo", "how good is the rtx4090 for gaming", "is coffee bad for you?", "i want to know who won the match", "my stocks are down, any news", "population of tokyo by district", "car insurance for new drivers", "i want to find info on local clubs"])
    assert.equal(needsWebSearch(q), true, q)
})
