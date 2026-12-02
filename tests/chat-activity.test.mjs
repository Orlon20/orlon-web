import assert from "node:assert/strict"
import { test } from "node:test"
import { activityHistory, activityLabel, activityTracker, initialActivityLabel } from "../lib/orlon/chat-activity.ts"
import { orlonTurnOf } from "../lib/orlon/chat-annotations.ts"
import { orlonPipelineStream } from "../app/api/chat/orlon-pipeline.ts"

const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const annotations = (body) => body.split("\n").filter(line => line.startsWith("8:")).flatMap(line => JSON.parse(line.slice(2)))
const request = (signal) => new Request("http://localhost:3100/api/chat", { signal })
const options = {
  model: "orlon/auto", deep: true, depth: "deep",
  messages: [{ role: "user", content: "Compare AI model pricing" }],
}

test("real tool frames drive safe statuses across consecutive, concurrent and failed calls", async (t) => {
  const sentinel = "private-fixture-should-never-appear"
  let sequence = 0
  const event = (id, phase, state) => frame("activity", {
    id: sentinel + id, phase, state, sequence: ++sequence,
    label: sentinel, queries: [sentinel], sources: [{ url: "https://example.com/" + sentinel }],
  })
  const fixture = frame("meta", { research: true }) +
    event(1,"search","active") + event(1,"search","active") +
    event(2,"sources","active") + event(2,"sources","failed") + event(2,"sources","active") +
    event(3,"sources","active") + event(3,"sources","completed") + event(1,"search","completed") +
    event(4,"comparison","active") + event(4,"comparison","completed") +
    event(5,"image","active") + event(5,"image","completed") +
    event(6,"file","active") + event(6,"file","completed") +
    event(7,"generation","active") + frame("delta",{text:"The answer."}) +
    event(7,"generation","completed") + frame("done",{content:"The answer.",searched:true})
  t.mock.method(globalThis,"fetch",async()=>new Response(fixture))
  const result = await orlonPipelineStream({ ...options, request:request() })
  const body = await result.response.text()
  assert.doesNotMatch(body,new RegExp(sentinel))
  const events = annotations(body)
  const steps = events.flatMap(a=>a.step ? [a.step] : [])
  assert.equal(steps.length,14)
  assert.equal(activityLabel(steps[0]),"Checking current prices")
  assert.ok(steps.some(s=>activityLabel(s)==="Comparing AI model pricing"))
  assert.ok(steps.some(s=>activityLabel(s)==="Analyzing the uploaded image"))
  assert.ok(steps.some(s=>activityLabel(s)==="Reading your document"))
  const final = orlonTurnOf(events)
  assert.equal(final.steps.length,7)
  assert.equal(final.steps.filter(s=>s.state==="active").length,0)
  assert.equal(final.steps.filter(s=>s.state==="failed").length,1)
})

test("image and 3D steps stay out of the Activity list under a finished answer", () => {
  const step = (id, phase, state = "completed") => ({ id, phase, state })
  const steps = [
    step("a", "understanding"),
    step("b", "image"),
    step("c", "creation"),
    step("d", "model3d"),
    step("e", "generation"),
    step("f", "documentReply"),
    step("g", "search"),
    step("h", "search", "active"),
  ]
  assert.deepEqual(
    activityHistory(steps).map((s) => s.id),
    // "Understood your request" is true of every answer, so it is not listed.
    ["b", "g"]
  )
  // A picture on its own leaves nothing to list.
  assert.deepEqual(activityHistory([step("c", "creation")]), [])
  assert.deepEqual(activityHistory([step("d", "model3d")]), [])
})

test("plain conversations never report a search based on intent alone",async(t)=>{
  t.mock.method(globalThis,"fetch",async()=>new Response(
    frame("meta",{})+frame("delta",{text:"Hello"})+frame("done",{content:"Hello"})
  ))
  const result = await orlonPipelineStream({...options,request:request()})
  assert.equal(orlonTurnOf(annotations(await result.response.text())).steps.length,0)
})

test("interrupted streams return an error and cancellation drops subsequent activity", async(t)=>{
  const controller=new AbortController()
  let abort=false
  t.mock.method(globalThis,"fetch",async()=>new Response(new ReadableStream({
    start(stream){
      if(abort) controller.abort()
      stream.enqueue(new TextEncoder().encode(frame("activity",{id:"search",phase:"search",state:"active"})))
      stream.close()
    },
  })))
  const interrupted=await orlonPipelineStream({...options,request:request()})
  assert.match(await interrupted.response.text(),/stream_failed/)
  abort=true
  const stopped=await orlonPipelineStream({...options,request:request(controller.signal)})
  assert.doesNotMatch(await stopped.response.text(),/orlon-activity|stream_failed|"finishReason":"stop"/)
})

test("stale, duplicate and unrecognized events are ignored; retries get distinct IDs",()=>{
  const track=activityTracker("Read the news",1)
  const start={id:"opaque",sequence:4,phase:"search",state:"active"}
  const first=track(start)
  assert.ok(first)
  assert.equal(track({...start,sequence:3,state:"completed"}),null)
  assert.equal(track({...start,sequence:5}),null)
  assert.equal(track({...start,sequence:6,phase:"secret_tool",id:"other"}),null)
  assert.equal(track({...start,sequence:7,state:"cancelled"}).state,"cancelled")
  assert.equal(track({...start,sequence:8}),null)
  assert.notEqual(activityTracker("",2)(start).id,first.id)
  const legacy=orlonTurnOf([{type:"orlon-activity",steps:[{...start,label:"private payload",queries:["secret"]}]}])
  assert.doesNotMatch(JSON.stringify(legacy.steps),/private payload|secret/)
})

test("initialActivityLabel derives accurate pre-stream status from real attachments", () => {
  assert.equal(initialActivityLabel(undefined), "Understanding your request")
  assert.equal(initialActivityLabel([]), "Understanding your request")
  assert.equal(
    initialActivityLabel([{ contentType: "image/png" }]),
    "Analyzing the uploaded image"
  )
  assert.equal(
    initialActivityLabel([{ contentType: "application/pdf" }]),
    "Reading your document"
  )
  assert.equal(
    initialActivityLabel([{ contentType: "text/plain" }]),
    "Reading your document"
  )
})

test("a truncated reply is recorded so the app can say so", () => {
  const turn = orlonTurnOf([
    { type: "orlon-turn", conversationId: "c1", searched: false, research: false },
    { type: "orlon-truncated", truncated: true },
  ])
  assert.equal(turn?.truncated, true)
  // Absent means a normal, complete reply.
  assert.equal(
    orlonTurnOf([{ type: "orlon-turn", searched: false, research: false }])?.truncated,
    undefined
  )
})

test("a model without web search says so when the turn needed current information", () => {
  const turn = orlonTurnOf([
    { type: "orlon-turn", searched: false, research: false },
    { type: "orlon-no-search", noSearch: true },
  ])
  assert.equal(turn?.noSearch, true)
  assert.equal(
    orlonTurnOf([{ type: "orlon-turn", searched: false, research: false }])?.noSearch,
    undefined
  )
})
