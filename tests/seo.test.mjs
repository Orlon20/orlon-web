import assert from "node:assert/strict"
import { test } from "node:test"
import {
  canonical,
  faqJsonLd,
  homeJsonLd,
  pageMetadata,
  PUBLIC_PAGES,
  robotsText,
  SITE_URL,
  sitemapEntries,
} from "../lib/seo.ts"

test("the homepage title is exact and the canonical is absolute", () => {
  const home = PUBLIC_PAGES.find((page) => page.path === "/")
  assert.equal(home?.title, "Orlon | AI for Chat, Research, Code & Creativity")
  assert.equal(canonical("/"), SITE_URL)
  assert.equal(canonical("/about"), `${SITE_URL}/about`)
  assert.equal(
    pageMetadata({ title: "About", description: "x", path: "/about" })
      .alternates?.canonical,
    `${SITE_URL}/about`
  )
})

test("public pages are unique, canonical and do not include private routes", () => {
  const paths = PUBLIC_PAGES.map((page) => page.path)
  assert.equal(new Set(paths).size, paths.length)
  for (const path of paths) {
    assert.ok(!path.startsWith("/c/"))
    assert.ok(!path.startsWith("/p/"))
    assert.ok(!path.startsWith("/api/"))
    assert.ok(!path.startsWith("/admin"))
    assert.ok(!path.startsWith("/auth"))
  }
})

test("sitemap lists exactly the public canonical pages", () => {
  const urls = sitemapEntries().map((entry) => entry.url)
  assert.deepEqual(
    urls,
    PUBLIC_PAGES.map((page) => canonical(page.path))
  )
})

test("robots references the sitemap and closes private routes", () => {
  const output = robotsText()
  assert.ok(output.includes(`Sitemap: ${SITE_URL}/sitemap.xml`))
  assert.ok(output.includes(`Host: ${new URL(SITE_URL).host}`))
  for (const path of ["/api/", "/c/", "/admin"]) {
    assert.ok(output.includes(`Disallow: ${path}`))
  }
})

test("structured data identifies Orlon without claiming a fake search", () => {
  const graph = homeJsonLd["@graph"]
  assert.equal(graph[0]["@type"], "Organization")
  assert.equal(graph[1]["@type"], "WebSite")
  assert.equal(graph[2]["@type"], "SoftwareApplication")
  assert.ok(graph[2].featureList.includes("Web research with cited sources"))
  const faq = faqJsonLd([{ question: "Q?", answer: "A." }])
  assert.equal(faq["@type"], "FAQPage")
  assert.equal(faq.mainEntity[0].name, "Q?")
})
