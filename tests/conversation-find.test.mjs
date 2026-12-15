import assert from 'node:assert/strict'
import test from 'node:test'
import { findMessages } from '../lib/conversation-find.ts'

const messages = [
  {id:'a', role:'system', content:'hidden [x]'},
  {id:'b', role:'user', content:'What is [x]?'},
  {id:'c', role:'assistant', content:'long '.repeat(300) + '[X] means checked'},
  {id:'d', role:'user', content:'', experimental_attachments:[{name:'report.pdf'}]},
]

test('outline includes file-only prompts in order', () => {
  const hits = findMessages(messages, '  ')
  assert.deepEqual(hits.map(hit => hit.id), ['b','d'])
  assert.equal(hits[1].after, 'report.pdf')
})

test('literal matches include original case and nearby context deep in answers', () => {
  const hits = findMessages(messages, ' [x] ')
  assert.deepEqual(hits.map(hit => hit.id), ['b','c'])
  assert.equal(hits[1].match, '[X]')
  assert.ok(hits[1].before.length < 60)
  assert.equal(hits[1].after, ' means checked')
  assert.deepEqual(findMessages(messages, 'missing'), [])
})
