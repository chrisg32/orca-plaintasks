import { assert, mockEditorHost, test } from 'orca/testing'
import { dominantEol, mergeText, start } from './sync.ts'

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

test('merge: an insertion next to a line the other side changed is not a conflict', () => {
  // review finding: an agent ticks b while the person adds a task above it
  assert.equal(
    mergeText('P:\n ☐ a\n ☐ b', 'P:\n ☐ a\n ✔ b @done (26-12-08 10:00)', 'P:\n ☐ a\n ☐ new\n ☐ b'),
    'P:\n ☐ a\n ☐ new\n ✔ b @done (26-12-08 10:00)'
  )
  assert.equal(mergeText('a\nb\nc', 'a\nb\nNEW\nc', 'a\nb\nC'), 'a\nb\nNEW\nC')
  // an insertion before a line the other side deleted does not bring it back
  assert.equal(mergeText('a\nX\nb\nc', 'a\nb\nc', 'a\nINS\nX\nb\nc'), 'a\nINS\nb\nc')
})

test('merge: two different insertions at the same point keep both, outside first', () => {
  assert.equal(mergeText('a\nb', 'a\nb\nc', 'a\nb\nd'), 'a\nb\nc\nd')
})

test('merge: writes the outside line endings and splits any line break', () => {
  // the file was converted to LF on disk while the tab (CRLF) had an edit
  assert.equal(mergeText('a\r\nb\r\nc', 'a\nb\nc', 'a\r\nB\r\nc'), 'a\nB\nc')
  assert.equal(mergeText('a\rb\rc', 'a\rb\rC', 'A\rb\rc'), 'A\rb\rC')
})

test('dominantEol', () => {
  assert.equal(dominantEol('a\r\nb\r\nc\nd'), '\r\n')
  assert.equal(dominantEol('a\nb\nc\r\nd'), '\n')
  assert.equal(dominantEol('a\rb'), '\r')
  assert.equal(dominantEol('one line'), null)
})
