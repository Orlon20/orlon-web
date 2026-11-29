import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DEFAULT_GREETING,
  GREETING_LIBRARY,
  greetingForVisit,
  GREETINGS,
} from "../lib/greetings.ts"

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
}

test("the greeting library is large, unique and calm", () => {
  assert.ok(GREETINGS.length >= 30)
  assert.equal(new Set(GREETINGS).size, GREETINGS.length)
  for (const greeting of GREETINGS) {
    assert.ok(!greeting.includes("—"), greeting)
    assert.ok(!/[\u{1f300}-\u{1faff}]/u.test(greeting), greeting)
    // A greeting may run to two balanced lines on a phone, which is where the
    // better ones live; `text-balance` makes that look deliberate. What it must
    // not do is become a paragraph, or a fragment too terse to say anything.
    assert.ok(greeting.length <= 56, `${greeting} (${greeting.length})`)
    assert.ok(greeting.trim().split(/\s+/).length >= 3, `${greeting} (too terse)`)
  }
})

test("a fresh greeting is not one of the recent ones", () => {
  const history = "0,1,2,3,4,5,6,7,8,9,10,11"
  for (let i = 0; i < 40; i++) {
    const greeting = greetingForVisit({
      history,
      previousIndex: "2",
      random: () => i / 40,
    })
    const index = GREETINGS.indexOf(greeting)
    assert.ok(index > 11, greeting)
  }
})

test("client navigation keeps the greeting already on screen", () => {
  assert.equal(
    greetingForVisit({
      previousIndex: "9",
      clientNavigation: true,
      offsetMinutes: 0,
    }),
    GREETINGS[9]
  )
})

test("a personal greeting is only used when a name exists", () => {
  const withName = []
  const withoutName = []
  for (let seed = 1; seed <= 500; seed++) {
    const random = seeded(seed)
    withName.push(
      greetingForVisit({ name: "Ada Lovelace", history: "0,1,2", random })
    )
    withoutName.push(greetingForVisit({ history: "0,1,2", random }))
  }
  assert.ok(withName.some((greeting) => greeting.includes("Ada")))
  assert.ok(withName.every((greeting) => !greeting.includes("{name}")))
  assert.ok(withoutName.every((greeting) => !greeting.includes("Ada")))
  assert.ok(withoutName.every((greeting) => !greeting.includes("{name}")))
})

test("a missed name can never leak a placeholder on navigation", () => {
  const index = GREETING_LIBRARY.findIndex((entry) => entry.personal)
  assert.ok(index >= 0)
  const greeting = greetingForVisit({
    previousIndex: String(index),
    clientNavigation: true,
  })
  assert.ok(!greeting.includes("{name}"))
  assert.notEqual(greeting, "")
})

test("mode-specific greetings appear only for that mode", () => {
  const codeGreetings = GREETING_LIBRARY.filter(
    (entry) => entry.mode === "code"
  ).map((entry) => entry.text)
  // The curated library may carry no mode-specific lines. When it does not,
  // every mode draws from the general pool, which is the intended behaviour.
  if (!codeGreetings.length) {
    const general = greetingForVisit({ mode: "code", random: () => 0.5 })
    assert.ok(GREETINGS.includes(general))
    return
  }
  const seen = []
  for (let seed = 1; seed <= 200; seed++) {
    seen.push(
      greetingForVisit({
        mode: "code",
        history: "0,1,2",
        random: seeded(seed),
      })
    )
  }
  assert.ok(seen.some((greeting) => codeGreetings.includes(greeting)))
  const general = greetingForVisit({ history: "0,1,2", random: () => 0.5 })
  assert.ok(!codeGreetings.includes(general))
})

test("a first visit can use a welcome greeting and a returning one cannot", () => {
  const lastWelcome = [...GREETING_LIBRARY]
    .reverse()
    .find((entry) => entry.newUser)
  // Without a new-user line, a first visit simply gets the normal greeting.
  if (!lastWelcome) {
    assert.ok(GREETINGS.includes(greetingForVisit({ random: () => 0.999 })))
    return
  }
  assert.equal(greetingForVisit({ random: () => 0.999 }), lastWelcome.text)
  assert.ok(
    greetingForVisit({ history: "0,1,2", random: () => 0.999 }) !==
      lastWelcome.text
  )
})

test("invalid cookies still return a real greeting", () => {
  const greeting = greetingForVisit({
    history: "999,x,-1",
    previousIndex: "nope",
    offsetMinutes: 9999,
    mode: "unknown",
    random: () => 0,
  })
  assert.ok(GREETINGS.includes(greeting))
  assert.equal(DEFAULT_GREETING, GREETINGS[0])
})
