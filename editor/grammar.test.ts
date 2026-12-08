/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { classify, parseLine, type LineKind } from './grammar.ts'

const tutorial = readFileSync(new URL('../examples/Tutorial.todo', import.meta.url), 'utf8')

/** One letter per Tutorial.todo line: Project, Task (pending), Done, X (cancelled), Note,
 *  A (archive line), S (separator), _ (plain). Checked by hand against the upstream grammar. */
const EXPECTED =
  'P_PTTT_PNNPTTTTTTPTTTPTNNNNTPTNPTNNNTTTTTTNNNNNNNNNNN_PTNNTNN_PTT_SN_PTTTT_PTNNNTNNTNTNNNNTTTTTTTTNTTTTTTT_NNNN_T_PNTTTTT_PTTTTTTTTNN_PTTT_APD_'

const LETTER: Record<LineKind, string> = {
  project: 'P',
  pending: 'T',
  completed: 'D',
  cancelled: 'X',
  note: 'N',
  archive: 'A',
  separator: 'S',
  plain: '_'
}

test('classifies every line of the PlainTasks tutorial', () => {
  const got = classify(tutorial).map((k) => LETTER[k]).join('')
  assert.equal(got, EXPECTED)
})

const spans = (line: string) =>
  parseLine(line).spans.map((s) => `${s.cls}:${line.slice(s.from, s.to)}`)

test('projects: colon at the end, optionally followed by tags', () => {
  assert.equal(parseLine('Projects:').kind, 'project')
  assert.equal(parseLine('  Sub project:  ').kind, 'project')
  assert.equal(parseLine('Release: @high @due(26-12-24)').kind, 'project')
  assert.equal(parseLine('# Heading:').kind, 'project')
  assert.equal(parseLine('Ratio 1:2 is not a project').kind, 'note')
  // A bullet is not a word character, so a task ending in a colon stays a task.
  assert.equal(parseLine(' ☐ Other ways to create file links:').kind, 'pending')
  assert.equal(parseLine('Ünïcödé prøject:').kind, 'project')
})

test('done and cancelled tasks, with every bullet upstream accepts', () => {
  for (const b of ['+', '✓', '✔', '☑', '√', '[x]']) assert.equal(parseLine(` ${b} thing`).kind, 'completed', b)
  for (const b of ['✘', '❌', 'x', '[-]']) assert.equal(parseLine(` ${b} thing`).kind, 'cancelled', b)
  assert.equal(parseLine(' - thing @done (26-01-01 10:00)').kind, 'completed')
  assert.equal(parseLine(' - thing @cancelled (26-01-01 10:00)').kind, 'cancelled')
  assert.equal(parseLine(' - thing @donewithit').kind, 'pending')
  assert.equal(parseLine('xylophone notes').kind, 'note')
  assert.deepEqual(spans(' ✔ ship it @done (12-09-07 07:30)'), [
    'done-item: ✔ ship it @done (12-09-07 07:30)',
    'done-bullet:✔',
    'done-text: ship it ',
    'done-meta:@done (12-09-07 07:30)'
  ])
  assert.deepEqual(spans('✘ nope @cancelled (12-09-07 07:30) @wasted(1:00)'), [
    'cancel-item:✘ nope @cancelled (12-09-07 07:30) @wasted(1:00)',
    'cancel-bullet:✘',
    'cancel-text: nope ',
    'cancel-meta:@cancelled (12-09-07 07:30) @wasted(1:00)'
  ])
})

test('pending tasks and their inline tags', () => {
  for (const b of ['-', '❍', '❑', '■', '□', '☐', '▪', '▫', '–', '—', '≡', '→', '›', '[ ]'])
    assert.equal(parseLine(` ${b} thing`).kind, 'pending', b)
  assert.deepEqual(spans(' ☐ do it @critical @high @low @today @tag'), [
    'pending: ☐ do it @critical @high @low @today @tag',
    'pending-bullet:☐',
    'critical:@critical',
    'high:@high',
    'low:@low',
    'today:@today',
    'tag:@tag'
  ])
  // A generic tag runs on through spaces and colons, as upstream's character class allows.
  assert.deepEqual(spans(' ☐ x @due(26-01-01 10:00) rest, more').slice(2), ['tag:@due(26-01-01 10:00) rest'])
  // A tag needs whitespace before it; an e-mail address is not a tag.
  assert.deepEqual(spans(' ☐ mail me@example.com').slice(2), [])
  // At the end of a line a priority tag is still a priority tag.
  assert.deepEqual(spans(' ☐ x @high').slice(2), ['high:@high'])
  assert.deepEqual(spans(' ☐ x @highest').slice(2), ['tag:@highest'])
})

test('bold, italic and URLs in notes and tasks', () => {
  assert.deepEqual(spans('a _it_ and **bold** b'), [
    'note:a _it_ and **bold** b',
    'italic:_it_',
    'italic-mark:_',
    'italic-mark:_',
    'bold:**bold**',
    'bold-mark:**',
    'bold-mark:**'
  ])
  assert.deepEqual(spans('snake_case_name stays plain').slice(1), [])
  assert.deepEqual(spans('2 * 3 * 4').slice(1), [])
  assert.deepEqual(spans('__bold with _inner_ italic__').slice(1), [
    'bold:__bold with _inner_ italic__',
    'bold-mark:__',
    'bold-mark:__'
  ])
  assert.deepEqual(spans(' ☐ see <https://example.com/a?b> now').slice(2), ['url:<https://example.com/a?b>'])
  assert.deepEqual(spans('www.github.com or <skype:nickname>').slice(1), ['url:<skype:nickname>'])
})

test('separators and the archive line', () => {
  assert.equal(parseLine('--- ✄ -----------------------').kind, 'separator')
  assert.equal(parseLine('  ---- x ----').kind, 'separator')
  assert.equal(parseLine('＿＿＿＿').kind, 'archive')
  assert.equal(parseLine('').kind, 'plain')
  assert.equal(parseLine('   ').kind, 'plain')
})

test('U+2028 and U+2029 are ordinary characters, as in Oniguruma (review finding)', () => {
  assert.equal(parseLine(' ☐ call Bob\u2028re: invoice').kind, 'pending')
  assert.equal(parseLine('Notes:\u2028more').kind, 'note')
  assert.equal(parseLine('[ ]\u2028x').kind, 'pending')
  assert.equal(parseLine(' ✔ done\u2029 @done (26-01-01 10:00)').kind, 'completed')
})
