import assert from 'node:assert/strict'
import test from 'node:test'
import { findMessages } from '../lib/conversation-find.ts'
import { restoreChatDraft } from '../lib/chat-draft.ts'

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

test('attachment names are searchable even when the message has a prompt', () => {
  const chat = [
    { id: 'a', role: 'user', content: 'Compare these notes', experimental_attachments: [{ name: 'Q4 [Draft].pdf' }] },
    { id: 'b', role: 'assistant', content: 'The Q4 draft has three sections' },
  ]
  const hits = findMessages(chat, 'q4 [draft]')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].id, 'a')
  assert.equal(hits[0].source, 'attachment')
  assert.equal(hits[0].match, 'Q4 [Draft]')
  assert.equal(hits[0].after, '.pdf')
  assert.equal(findMessages(chat, 'compare')[0].source, 'message')
  assert.equal(findMessages(chat, '')[0].after, 'Compare these notes')
})

test('a matching message takes precedence over its attachment and appears only once', () => {
  const chat = [{ id: 'a', role: 'user', content: 'See the report', experimental_attachments: [{ name: 'report.pdf' }] }]
  const hits = findMessages(chat, 'report')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].source, 'message')
  assert.equal(hits[0].before, 'See the ')
})

test('draft restoration follows the active chat key after editing another chat', () => {
  const storage = { getItem: (key) => ({ 'chat-draft-a': 'new A', 'chat-draft-b': 'saved B' }[key] ?? null) }
  const first = restoreChatDraft(storage, 'chat-draft-a', null)
  assert.equal(first.value, 'new A')
  const edited = { value: null, dirtyStorageKey: 'chat-draft-a' }
  const switched = restoreChatDraft(storage, 'chat-draft-b', edited.dirtyStorageKey)
  assert.equal(switched.value, 'saved B')
  const sameKey = restoreChatDraft(storage, 'chat-draft-b', 'chat-draft-b')
  assert.equal(sameKey.value, null)
})
