import assert from "node:assert/strict"
import { test } from "node:test"
import {
  errorGroup,
  groupErrors,
  modelRows,
  percentChange,
  providerRows,
  splitRange,
  summarize,
  tokensPerRequest,
} from "../lib/admin/analytics.ts"

const days = [
  {
    day: "2026-11-24",
    dau: 10,
    ok: 5,
    errs: 1,
    signupsTotal: 2,
    req: { chat: 5, speak: 1 },
    err: { upstream: 1 },
    cost: { chat: 0.5, voice: 0.1 },
    tin: 100,
    tout: 50,
    limited: 2,
    capped: 1,
    signedOut: 3,
    devices: 7,
    models: {
      "openai/gpt-6": {
        n: 5,
        err: 1,
        cost: 0.5,
        tin: 100,
        tout: 50,
        ms: 400,
        c: 4,
      },
    },
    lat: { chat: { n: 4, sum: 400, b: [1, 1, 1, 1, 0, 0, 0, 0] } },
    byPlan: { free: { req: 4 }, pro: { req: 2 } },
    clients: { web: { req: 3 }, app: { req: 3 } },
    ratings: { "openai/gpt-6": { up: 2, down: 1 } },
    events: { plans_opened: 1 },
  },
  {
    day: "2026-11-25",
    dau: 20,
    ok: 9,
    errs: 3,
    signupsTotal: 4,
    req: { chat: 8, image: 1 },
    err: { upstream: 2, rate_limited: 1 },
    cost: { chat: 0.75, image: 0.2 },
    tin: 200,
    tout: 100,
    limited: 1,
    capped: 2,
    signedOut: 1,
    devices: 9,
    models: {
      "openai/gpt-6": {
        n: 4,
        err: 1,
        cost: 0.35,
        tin: 80,
        tout: 40,
        ms: 300,
        c: 3,
      },
      "deepseek/v4": {
        n: 5,
        err: 2,
        cost: 0.6,
        tin: 120,
        tout: 60,
        ms: 200,
        c: 2,
      },
    },
    lat: { chat: { n: 3, sum: 300, b: [0, 1, 1, 1, 0, 0, 0, 0] } },
    byPlan: { free: { req: 3 }, pro: { req: 6 } },
    clients: { web: { req: 5 }, app: { req: 4 } },
    ratings: { "openai/gpt-6": { up: 1, down: 0 } },
    events: { plans_opened: 2 },
  },
]

test("summarize reads the real owner API day shape", () => {
  const summary = summarize(days)
  assert.equal(summary.requests, 15)
  assert.equal(summary.ok, 14)
  assert.equal(summary.errors, 4)
  assert.equal(summary.signups, 6)
  assert.equal(summary.cost, 1.55)
  assert.equal(summary.tokensIn, 300)
  assert.equal(summary.tokensOut, 150)
  assert.equal(summary.limited, 3)
  assert.equal(summary.capped, 3)
  assert.equal(summary.signedOut, 4)
  assert.equal(summary.requestsByChannel.chat, 13)
  assert.equal(summary.requestsByChannel.image, 1)
  assert.equal(summary.costByChannel.voice, 0.1)
  assert.equal(summary.byPlan.pro, 8)
  assert.equal(summary.clients.web, 8)
  assert.equal(summary.ratingsUp, 3)
  assert.equal(summary.ratingsDown, 1)
  assert.equal(summary.events.plans_opened, 3)
  assert.equal(summary.dauLast, 20)
  assert.equal(summary.dauAverage, 15)
  assert.equal(summary.averageReplyMs, 100)
  assert.equal(summary.latency.chat.p50, 500)
  assert.equal(summary.latency.chat.p95, 1000)
  assert.equal(summary.models["openai/gpt-6"].n, 9)
  assert.equal(summary.models["openai/gpt-6"].cost, 0.85)
})

test("period splitting and change are exact", () => {
  const { current, previous } = splitRange(days, 1)
  assert.deepEqual(
    current.map((day) => day.day),
    ["2026-11-25"]
  )
  assert.deepEqual(
    previous.map((day) => day.day),
    ["2026-11-24"]
  )
  assert.equal(percentChange(15, 10), 50)
  assert.equal(percentChange(5, 10), -50)
  assert.equal(percentChange(0, 0), 0)
  assert.equal(percentChange(2, 0), null)
})

test("errors are grouped without inventing causes", () => {
  assert.equal(errorGroup("upstream"), "provider")
  assert.equal(errorGroup("upstream_busy"), "busy")
  assert.equal(errorGroup("rate_limited"), "limit")
  assert.equal(errorGroup("daily_limit"), "allowance")
  assert.equal(errorGroup("client_cancelled"), "cancelled")
  assert.equal(errorGroup("bad_request"), "rejected")
  assert.equal(errorGroup("http_503"), "provider")
  assert.equal(errorGroup("something_new"), "other")
  assert.deepEqual(groupErrors({ upstream: 2, rate_limited: 1 }), {
    provider: 2,
    busy: 0,
    limit: 1,
    allowance: 0,
    cancelled: 0,
    rejected: 0,
    other: 0,
  })
})

test("models and providers roll up from the same numbers", () => {
  const rows = modelRows(summarize(days).models)
  assert.equal(rows[0].id, "openai/gpt-6")
  assert.equal(rows[0].requests, 9)
  assert.equal(rows[0].errors, 2)
  assert.equal(rows[0].averageMs, 100)

  const providers = providerRows(rows)
  const openai = providers.find((row) => row.provider === "OpenAI")
  const deepseek = providers.find((row) => row.provider === "DeepSeek")
  assert.equal(openai.requests, 9)
  assert.equal(openai.errors, 2)
  assert.equal(openai.averageMs, 100)
  assert.equal(deepseek.requests, 5)
  assert.equal(deepseek.averageMs, 100)
})

test("tokens per request uses complete token and request counts", () => {
  assert.equal(tokensPerRequest(days), 30)
  assert.equal(tokensPerRequest([{ ...days[0], tin: 0, tout: 0 }]), 0)
  assert.equal(tokensPerRequest([{ ...days[0], tout: undefined }]), null)
  assert.equal(tokensPerRequest([{ ...days[0], req: undefined }]), null)
  assert.equal(tokensPerRequest([]), null)
})
test("CSV dates accept epoch seconds and milliseconds and leave invalid dates blank", async () => {
  const { csvDate } = await import("../lib/admin/format.ts")
  for (const value of [1700000000, 1700000000000]) assert.equal(csvDate(value), "2023-11-14")
  for (const value of [null, undefined, 1e20, NaN]) assert.equal(csvDate(value), "")
})
