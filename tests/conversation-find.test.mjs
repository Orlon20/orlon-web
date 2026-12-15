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
