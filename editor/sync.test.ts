import { assert, mockEditorHost, test } from 'orca/testing'
import { mergeText, start } from './sync.ts'

test('an agent write that lands while an edit waits keeps both changes', async () => {
  const host = mockEditorHost({ text: 'P:\n ☐ a\n ☐ b' })
  const doc = await start()
  doc.change('P:\n ✔ a @done (26-12-08 10:00)\n ☐ b') // the person marks a done
  host.replace('P:\n ☐ a\n ☐ b\n ☐ c from the agent') // an agent appends first
  await host.flush() // as a save: conflict, merge, resend
  assert.equal(host.text, 'P:\n ✔ a @done (26-12-08 10:00)\n ☐ b\n ☐ c from the agent')
  doc.dispose()
  host.dispose()
})

test('an outside write with no local edits replaces the document', async () => {
  const host = mockEditorHost({ text: 'P:\n ☐ a' })
  const doc = await start()
  const seen: string[] = []
  doc.onReplace((v) => seen.push(v))
  host.replace('P:\n ☐ a\n ☐ b')
  await host.flush()
  assert.equal(doc.value, 'P:\n ☐ a\n ☐ b')
  assert.deepEqual(seen, ['P:\n ☐ a\n ☐ b'])
  doc.dispose()
  host.dispose()
})

test('merge: changes to different lines both apply', () => {
  const base = 'a\nb\nc\nd'
  assert.equal(mergeText(base, 'A\nb\nc\nd', 'a\nb\nc\nD'), 'A\nb\nc\nD')
  assert.equal(mergeText(base, 'a\nb\nc\nd\ne', 'z\na\nb\nc\nd'), 'z\na\nb\nc\nd\ne')
  assert.equal(mergeText(base, 'a\nc\nd', 'a\nb\nc\nd\nmine'), 'a\nc\nd\nmine')
})

test('merge: the same line changed both ways keeps both versions, outside first', () => {
  assert.equal(mergeText('a\nb\nc', 'a\nTHEIRS\nc', 'a\nMINE\nc'), 'a\nTHEIRS\nMINE\nc')
})

test('merge: identical changes on both sides apply once', () => {
  assert.equal(mergeText('a\nb', 'a\nb\nc', 'a\nb\nc'), 'a\nb\nc')
  assert.equal(mergeText('a\nb\nc', 'a\nX\nc', 'a\nX\nc\nd'), 'a\nX\nc\nd')
})

test('merge: one side unchanged takes the other', () => {
  assert.equal(mergeText('a', 'a', 'b'), 'b')
  assert.equal(mergeText('a', 'b', 'a'), 'b')
})

test('merge: keeps CRLF line endings', () => {
  assert.equal(mergeText('a\r\nb\r\nc', 'A\r\nb\r\nc', 'a\r\nb\r\nC'), 'A\r\nb\r\nC')
})
