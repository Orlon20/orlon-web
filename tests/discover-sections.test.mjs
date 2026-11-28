import assert from "node:assert/strict"
import { test } from "node:test"

const { curateExpandedSections, opportunityKey } = await import(
  "../lib/orlon/discover-sections.ts"
)

const now = Date.parse("2026-11-27T12:00:00.000Z")

function item(overrides) {
  return {
    id: overrides.id,
    title: overrides.title ?? `Listing ${overrides.id}`,
    organization: overrides.organization ?? "Orlon",
    category: overrides.category ?? "jobs",
    summary: null,
    location: overrides.location ?? null,
    remoteType: overrides.remoteType ?? null,
    compensation: null,
    currency: null,
    compensationText: null,
    experience: null,
    employment: null,
    eligibility: [],
    deadline: overrides.deadline ?? null,
    startsAt: null,
    endsAt: null,
    publishedAt: overrides.publishedAt ?? null,
    applicationUrl: null,
    sourceUrl: null,
    sourceName: null,
    hasLogo: false,
    tags: [],
  }
}

const categoryIds = { internships: "internships", scholarships: "scholarships" }

test("expanded sections remove id and content duplicates in display order", () => {
  const home = [item({ id: "home", title: "Home role" })]
  const sections = curateExpandedSections({
    home,
    now,
    categoryIds,
    sources: {
      recommended: [
        item({ id: "home", title: "Home role" }),
        item({ id: "r1", title: "Recommended one" }),
        item({ id: "r2", title: "Recommended two" }),
        item({ id: "r3", title: "Recommended three" }),
      ],
      recent: [
        item({ id: "r1", title: "Recommended one" }),
        item({ id: "n1", title: "New one" }),
        item({ id: "n2", title: "New two" }),
        item({ id: "n3", title: "New three" }),
      ],
      internships: [
        item({ id: "i1", category: "internships", title: "Intern one" }),
        item({ id: "i2", category: "internships", title: "Intern two" }),
        item({ id: "i3", category: "internships", title: "Intern three" }),
        item({
          id: "i4",
          category: "internships",
          title: "Intern four",
          organization: "Same Org",
          location: "Same Place",
        }),
        item({
          id: "i5",
          category: "internships",
          title: "Intern four",
          organization: "Same Org",
          location: "Same Place",
        }),
      ],
    },
  })

  const ids = sections.flatMap((section) => section.items.map((i) => i.id))
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(ids.includes("home"), false)
  assert.equal(ids.includes("r2"), true)
  assert.equal(ids.includes("n1"), true)
  assert.equal(
    sections.find((section) => section.key === "internships").items.length,
    4
  )
  assert.deepEqual(
    sections.map((section) => section.key),
    ["recommended", "recent", "internships"]
  )
})

test("remote and upcoming sections filter, sort and drop empty groups", () => {
  const sections = curateExpandedSections({
    home: [],
    now,
    categoryIds,
    sources: {
      remote: [
        item({ id: "remote-1", remoteType: "remote" }),
        item({ id: "remote-2", location: "Remote — EU" }),
        item({ id: "remote-3", location: "Fully remote" }),
        item({ id: "onsite", remoteType: "onsite" }),
      ],
      scholarships: [
        item({ id: "s1", category: "scholarships" }),
        item({ id: "s2", category: "scholarships" }),
      ],
      deadlines: [
        item({ id: "later", deadline: "2026-12-20T12:00:00.000Z" }),
        item({ id: "past", deadline: "2026-11-20T12:00:00.000Z" }),
        item({ id: "soon", deadline: "2026-11-28T12:00:00.000Z" }),
        item({ id: "mid", deadline: "2026-12-04T12:00:00.000Z" }),
        item({ id: "none", deadline: null }),
      ],
    },
  })

  const remote = sections.find((section) => section.key === "remote")
  assert.deepEqual(
    remote.items.map((i) => i.id),
    ["remote-1", "remote-2", "remote-3"]
  )
  assert.equal(
    sections.some((section) => section.key === "scholarships"),
    false
  )
  assert.deepEqual(
    sections
      .find((section) => section.key === "deadlines")
      .items.map((i) => i.id),
    ["soon", "mid", "later"]
  )
})

test("a section below the minimum does not consume cards from later sections", () => {
  const sections = curateExpandedSections({
    home: [],
    now,
    categoryIds,
    sources: {
      recent: [
        item({ id: "shared-1", title: "Shared one" }),
        item({ id: "shared-2", title: "Shared two" }),
      ],
      internships: [
        item({ id: "shared-1", category: "internships", title: "Shared one" }),
        item({ id: "shared-2", category: "internships", title: "Shared two" }),
        item({
          id: "shared-3",
          category: "internships",
          title: "Shared three",
        }),
      ],
    },
  })
  assert.deepEqual(
    sections.map((section) => section.key),
    ["internships"]
  )
  assert.equal(sections[0].items.length, 3)
})

test("the display fingerprint is stable across whitespace and case", () => {
  assert.equal(
    opportunityKey(
      item({
        id: "a",
        title: "  Software   Engineer ",
        organization: "Orlon",
        location: "Remote",
      })
    ),
    opportunityKey(
      item({
        id: "b",
        title: "software engineer",
        organization: " orlon ",
        location: "remote",
      })
    )
  )
})

test("a role posted in many places does not crowd out other remote roles", () => {
  const sections = curateExpandedSections({
    home: [],
    now,
    categoryIds,
    sources: {
      remote: [
        item({
          id: "tri-1",
          title: "Growth Manager",
          organization: "Same Co",
          location: "France",
          remoteType: "remote",
        }),
        item({
          id: "tri-2",
          title: "Growth Manager",
          organization: "Same Co",
          location: "Germany",
          remoteType: "remote",
        }),
        item({
          id: "tri-3",
          title: "Growth Manager",
          organization: "Same Co",
          location: "Spain",
          remoteType: "remote",
        }),
        item({ id: "other-1", title: "Support Engineer", location: "Remote" }),
        item({ id: "other-2", title: "Data Analyst", location: "Remote" }),
        item({ id: "other-3", title: "Product Designer", location: "Remote" }),
      ],
    },
  })
  const remote = sections.find((section) => section.key === "remote")
  assert.equal(remote.items.length, 5)
  assert.equal(
    remote.items.filter((item) => item.title === "Growth Manager").length,
    2
  )
})
