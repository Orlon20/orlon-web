import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildStandaloneDownload,
  prepareHtmlPreview,
  previewKindFor,
} from "../lib/orlon-ui/canvas-preview.ts"

test("previewKindFor recognizes HTML, SVG, XML-SVG, and Markdown blocks uniformly", () => {
  assert.equal(previewKindFor("html", "<div>Hi</div>"), "html")
  assert.equal(previewKindFor("htm", "<p>Hi</p>"), "html")
  assert.equal(previewKindFor("svg", "<svg></svg>"), "svg")
  assert.equal(previewKindFor("xml", '<?xml version="1.0"?><svg viewBox="0 0 10 10"></svg>'), "svg")
  assert.equal(previewKindFor("xml", "<config><key>1</key></config>"), null)
  assert.equal(previewKindFor("markdown", "# Hello"), "markdown")
  assert.equal(previewKindFor("md", "# Hello"), "markdown")
  assert.equal(previewKindFor("python", "print(1)"), null)
})

test("prepareHtmlPreview preserves head styles when AdaptiveFrame extracts body content", () => {
  const prepared = prepareHtmlPreview(
    "<!doctype html><html><head><style>.card{color:red}</style></head><body><div class='card'>Hi</div></body></html>"
  )
  assert.match(prepared.css ?? "", /\.card\{color:red\}/)
  assert.match(prepared.html, /class='card'/)
})

test("buildStandaloneDownload builds proper filenames and full HTML documents", () => {
  const adaptiveFile = buildStandaloneDownload({
    kind: "adaptive",
    title: "Solar Calculator",
    html: "<div id='app'>42</div>",
    css: ".x{margin:0}",
    js: "console.log(1)",
  })
  assert.equal(adaptiveFile.filename, "solar-calculator.html")
  assert.match(adaptiveFile.content, /<!doctype html>/)
  assert.match(adaptiveFile.content, /\.x\{margin:0\}/)
  assert.match(adaptiveFile.content, /console\.log\(1\)/)

  const svgFile = buildStandaloneDownload({
    kind: "code",
    title: "Logo Mark",
    language: "svg",
    code: "<svg/>",
  })
  assert.equal(svgFile.filename, "logo-mark.svg")
  assert.equal(svgFile.mime, "image/svg+xml;charset=utf-8")

  const draftFile = buildStandaloneDownload({
    kind: "draft",
    title: "Welcome Email",
    subject: "Hello",
    body: "Body text",
  })
  assert.equal(draftFile.filename, "welcome-email.txt")
  assert.equal(draftFile.content, "Subject: Hello\n\nBody text")
})
