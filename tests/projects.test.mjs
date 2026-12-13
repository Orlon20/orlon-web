// Projects live on this device, so whatever is read back from storage is
// validated: malformed rows are dropped, names and instructions are cleaned
// and capped, and the list is ordered by most recent change.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const {
  cleanProjectName,
  cleanProjectInstructions,
  parseProjects,
  PROJECT_NAME_MAX,
  PROJECT_INSTRUCTIONS_MAX,
} = await import("../lib/projects/model.ts")

test("names are one trimmed line, capped", () => {
  assert.equal(cleanProjectName("  Launch\n  plan  "), "Launch plan")
  assert.equal(cleanProjectName("x".repeat(200)).length, PROJECT_NAME_MAX)
  assert.equal(cleanProjectName(42), "")
  assert.equal(cleanProjectName("   "), "")
})

test("instructions keep paragraphs but not runs of blank lines", () => {
  assert.equal(cleanProjectInstructions("a\r\n\r\n\r\n\r\nb  "), "a\n\nb")
  assert.equal(
    cleanProjectInstructions("y".repeat(9000)).length,
    PROJECT_INSTRUCTIONS_MAX
  )
  assert.equal(cleanProjectInstructions(null), "")
})

test("stored projects are validated, de-duplicated and sorted newest first", () => {
  const list = parseProjects([
    { id: "a", name: "Old", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-02T00:00:00Z" },
    { id: "b", name: "New", instructions: " Be brief. ", created_at: "2026-02-01T00:00:00Z", updated_at: "2026-03-01T00:00:00Z" },
    { id: "a", name: "Duplicate id" },
    { id: "", name: "No id" },
    { id: "c", name: "   " },
    "junk",
    null,
  ])
  assert.deepEqual(list.map((p) => p.id), ["b", "a"])
  assert.equal(list[0].instructions, "Be brief.")
  assert.equal(list[1].instructions, "")
  assert.deepEqual(parseProjects("nope"), [])
})

test("out-of-range epochs fall back without losing the project list", () => {
  const valid = "2026-01-01T00:00:00.000Z"
  for (const invalid of [1e20, "99999999999999999999"]) {
    const [project] = parseProjects([
      { id: "a", name: "Notes", created_at: invalid, updated_at: valid },
    ])
    assert.equal(project.created_at, valid)
    assert.equal(project.updated_at, valid)
  }
})
