/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import * as cmd from './commands.ts'

const NOW = new Date(2026, 11, 8, 14, 5) // (26-12-08 14:05)
const at = (line: number, ch = 0): cmd.Sel => ({ anchor: { line, ch }, head: { line, ch } })
const span = (a: number, b: number): cmd.Sel => ({ anchor: { line: a, ch: 0 }, head: { line: b, ch: 0 } })
const L = (s: string) => s.split('\n')
const J = (r: cmd.Result) => r.lines.join('\n')

// ---- new task -----------------------------------------------------------------------------------

test('new task after a task keeps its indent; cursor ends on the new line', () => {
  const r = cmd.newTask(L('Proj:\n   ☐ one\n   ☐ two'), [at(1, 4)])
  assert.equal(J(r), 'Proj:\n   ☐ one\n   ☐ \n   ☐ two')
  assert.deepEqual(r.selection, [at(2, 5)])
})

test('new task under a project header is indented one more space', () => {
  assert.equal(J(cmd.newTask(L('Proj:'), [at(0, 2)])), 'Proj:\n ☐ ')
  assert.equal(J(cmd.newTask(L('  Sub:'), [at(0)])), '  Sub:\n   ☐ ')
})

test('new task after a separator', () => {
  assert.equal(J(cmd.newTask(L('--- ✄ -----'), [at(0)])), '--- ✄ -----\n ☐ ')
})

test('new task on a note converts it; on an empty line makes one there', () => {
  assert.equal(J(cmd.newTask(L('  buy milk'), [at(0)])), '  ☐ buy milk')
  assert.equal(J(cmd.newTask(L('buy milk'), [at(0)])), ' ☐ buy milk')
  assert.equal(J(cmd.newTask(L('    '), [at(0)])), '    ☐ ')
  assert.equal(J(cmd.newTask(L(''), [at(0)])), ' ☐ ')
})

test('new task after done and cancelled tasks too', () => {
  assert.equal(J(cmd.newTask(L(' ✔ a @done (26-01-01 10:00)'), [at(0)])), ' ✔ a @done (26-01-01 10:00)\n ☐ ')
  assert.equal(J(cmd.newTask(L(' ✘ a'), [at(0)])), ' ✘ a\n ☐ ')
})

test('new task with several cursors', () => {
  const r = cmd.newTask(L(' ☐ a\n ☐ b\n ☐ c'), [at(0, 3), at(2, 3)])
  assert.equal(J(r), ' ☐ a\n ☐ \n ☐ b\n ☐ c\n ☐ ')
  assert.deepEqual(r.selection, [at(1, 3), at(4, 3)])
})

test('new task with @created leaves the cursor before the tag', () => {
  const r = cmd.newTaskWithDate(L('Proj:'), [at(0)], NOW)
  assert.equal(J(r), 'Proj:\n ☐  @created(26-12-08 14:05)')
  assert.deepEqual(r.selection, [at(1, 3)])
})

test('Cmd+Enter toggles: a task line goes back to plain text, keeping indent, text and tags', () => {
  const made = cmd.toggleTask(L('  buy milk'), [at(0, 5)])
  assert.equal(J(made), '  ☐ buy milk')
  const back = cmd.toggleTask(made.lines, [at(0, 6)])
  assert.equal(J(back), '  buy milk')
  assert.deepEqual(back.selection, [at(0, 4)])
  assert.equal(J(cmd.toggleTask(L(' ✔ done @done (26-12-08 10:00)'), [at(0)])), ' done @done (26-12-08 10:00)')
  assert.equal(J(cmd.toggleTask(L(' [ ] box'), [at(0)])), ' box')
  assert.equal(J(cmd.toggleTask(L(' - dash'), [at(0)])), ' dash')
  // A fresh empty task goes back to an indented empty line.
  assert.equal(J(cmd.toggleTask(L('   ☐ '), [at(0, 5)])), '   ')
})

test('Cmd+Enter: cursor in the indent or on the bullet', () => {
  assert.deepEqual(cmd.toggleTask(L('  ☐ x'), [at(0, 1)]).selection, [at(0, 1)])
  assert.deepEqual(cmd.toggleTask(L('  ☐ x'), [at(0, 3)]).selection, [at(0, 2)])
})

test('Cmd+Enter on non-task lines is upstream new task; Cmd+I still adds a task after a task', () => {
  assert.equal(J(cmd.toggleTask(L('Proj:'), [at(0)])), 'Proj:\n ☐ ')
  assert.equal(J(cmd.newTask(L(' ☐ a'), [at(0)])), ' ☐ a\n ☐ ')
})

test('Cmd+Enter with a selection: if any line is a task, only task lines lose their bullet', () => {
  assert.equal(J(cmd.toggleTask(L(' ☐ a\n note\n ✘ b'), [span(0, 2)])), ' a\n note\n b')
})

// ---- toggle done --------------------------------------------------------------------------------

test('done: pending gets ✔ and @done (date)', () => {
  const r = cmd.toggleDone(L('  ☐ write tests'), [at(0, 5)], NOW)
  assert.equal(J(r), '  ✔ write tests @done (26-12-08 14:05)')
  assert.deepEqual(r.selection, [at(0, 5)])
})

test('done: toggling again restores the pending task exactly', () => {
  const once = cmd.toggleDone(L('  ☐ write tests @high'), [at(0)], NOW)
  assert.equal(J(once), '  ✔ write tests @high @done (26-12-08 14:05)')
  assert.equal(J(cmd.toggleDone(once.lines, [at(0)], NOW)), '  ☐ write tests @high')
})

test('done: dash and [ ] bullets, and the trailing double space', () => {
  assert.equal(J(cmd.toggleDone(L(' - dash'), [at(0)], NOW)), ' ✔ dash @done (26-12-08 14:05)')
  assert.equal(J(cmd.toggleDone(L(' [ ] box'), [at(0)], NOW)), ' ✔ box @done (26-12-08 14:05)')
  assert.equal(J(cmd.toggleDone(L(' ☐ keep  '), [at(0)], NOW)), ' ✔ keep @done (26-12-08 14:05)  ')
  assert.equal(J(cmd.toggleDone(L(' ✔ keep @done (26-12-08 14:05)  '), [at(0)], NOW)), ' ☐ keep  ')
})

test('done: a cancelled task becomes done', () => {
  assert.equal(
    J(cmd.toggleDone(L(' ✘ oops @cancelled (26-12-08 10:00)'), [at(0)], NOW)),
    ' ✔ oops @done (26-12-08 14:05)'
  )
})

test('done: a project header is marked done too', () => {
  assert.equal(J(cmd.toggleDone(L('Proj:'), [at(0)], NOW)), '✔ Proj: @done (26-12-08 14:05)')
})

test('done: notes and blank lines are left alone', () => {
  const lines = L('a note\n\n--- ✄ -----')
  assert.equal(J(cmd.toggleDone(lines, [span(0, 2)], NOW)), lines.join('\n'))
})

test('done: every line of a selection', () => {
  assert.equal(
    J(cmd.toggleDone(L(' ☐ a\n note\n ☐ b'), [span(0, 2)], NOW)),
    ' ✔ a @done (26-12-08 14:05)\n note\n ✔ b @done (26-12-08 14:05)'
  )
})

test('done: @lasted from @started, minus @toggle pauses', () => {
  assert.equal(
    J(cmd.toggleDone(L(' ☐ t @started(26-12-08 11:35)'), [at(0)], NOW)),
    ' ✔ t @started(26-12-08 11:35) @done (26-12-08 14:05) @lasted(2:30)'
  )
  // started 10:00, paused 11:00, resumed 13:00, done 14:05: 1:00 + 1:05
  assert.equal(
    J(cmd.toggleDone(L(' ☐ t @started(26-12-08 10:00) @toggle(26-12-08 11:00) @toggle(26-12-08 13:00)'), [at(0)], NOW)),
    ' ✔ t @started(26-12-08 10:00) @toggle(26-12-08 11:00) @toggle(26-12-08 13:00) @done (26-12-08 14:05) @lasted(2:05)'
  )
  assert.equal(
    J(cmd.toggleDone(L(' ☐ t @started(26-12-06 14:05)'), [at(0)], NOW)),
    ' ✔ t @started(26-12-06 14:05) @done (26-12-08 14:05) @lasted(2 days)'
  )
  assert.equal(
    J(cmd.toggleDone(L(' ☐ t @started(26-12-08 14:05)'), [at(0)], NOW)),
    ' ✔ t @started(26-12-08 14:05) @done (26-12-08 14:05) @lasted(a bit)'
  )
})

test('formatDelta matches Python timedelta printing', () => {
  assert.equal(cmd.formatDelta(0), '')
  assert.equal(cmd.formatDelta(90 * 60e3), '1:30')
  assert.equal(cmd.formatDelta(86400e3 + 5 * 60e3), '1 day, 0:05')
  assert.equal(cmd.formatDelta(3 * 86400e3), '3 days')
})

test('done: @lasted counts wall-clock time across a daylight-saving change (review finding)', () => {
  const tz = process.env.TZ
  process.env.TZ = 'America/New_York' // clocks went forward on 26-03-08
  try {
    const done = (line: string, now: Date) => J(cmd.toggleDone(L(line), [at(0)], now))
    assert.equal(
      done(' ☐ t @started(26-03-07 12:00)', new Date(2026, 2, 8, 12, 0)),
      ' ✔ t @started(26-03-07 12:00) @done (26-03-08 12:00) @lasted(1 day)'
    )
    assert.equal(
      done(' ☐ t @started(26-03-08 01:30)', new Date(2026, 2, 8, 3, 30)),
      ' ✔ t @started(26-03-08 01:30) @done (26-03-08 03:30) @lasted(2:00)'
    )
  } finally {
    if (tz === undefined) delete process.env.TZ
    else process.env.TZ = tz
  }
})

test('done/cancel on a project adds @total of the times below it (review finding)', () => {
  const lines = L('Proj:\n  ☐ a @lasted(1:00)\n  ✔ b @done (26-12-08 10:00) @lasted(1 day, 0:30)\n  ✘ c @wasted(0:15)\nOther:\n  ✔ d @lasted(9:00)')
  assert.equal(
    cmd.toggleDone(lines, [at(0)], NOW).lines[0],
    '✔ Proj: @done (26-12-08 14:05) @total(1 day, 1:45)'
  )
  assert.equal(cmd.toggleCancelled(L('Proj:\n ☐ a'), [at(0)], NOW).lines[0], '✘ Proj: @cancelled (26-12-08 14:05)')
  // A task marked done in the same command counts: lines are handled bottom up, as upstream.
  assert.equal(
    J(cmd.toggleDone(L('P:\n ☐ a @started(26-12-08 13:05)'), [span(0, 1)], NOW)),
    '✔ P: @done (26-12-08 14:05) @total(1:00)\n ✔ a @started(26-12-08 13:05) @done (26-12-08 14:05) @lasted(1:00)'
  )
})

test('done on a project keeps its trailing spaces, as upstream (review finding)', () => {
  assert.equal(J(cmd.toggleDone(L('Proj:  '), [at(0)], NOW)), '✔ Proj:   @done (26-12-08 14:05)  ')
})

test('commands do not choke on U+2028 inside a task', () => {
  assert.equal(J(cmd.toggleDone(L(' ☐ a\u2028b'), [at(0)], NOW)), ' ✔ a\u2028b @done (26-12-08 14:05)')
  assert.equal(J(cmd.toggleCancelled(L(' ☐ a\u2028b'), [at(0)], NOW)), ' ✘ a\u2028b @cancelled (26-12-08 14:05)')
})

// ---- toggle cancelled ---------------------------------------------------------------------------

test('cancel: pending gets ✘, @cancelled and @wasted; toggling again restores it', () => {
  const once = cmd.toggleCancelled(L(' ☐ idea @started(26-12-08 13:05)'), [at(0)], NOW)
  assert.equal(J(once), ' ✘ idea @started(26-12-08 13:05) @cancelled (26-12-08 14:05) @wasted(1:00)')
  // The @wasted tag is not a date, so it is kept when the task is restored (as upstream).
  assert.equal(J(cmd.toggleCancelled(L(' ✘ idea @cancelled (26-12-08 14:05)'), [at(0)], NOW)), ' ☐ idea')
})

test('cancel: a done task is refused with the upstream message', () => {
  const lines = L(' ✔ shipped @done (26-12-08 10:00)')
  const r = cmd.toggleCancelled(lines, [at(0)], NOW)
  assert.equal(J(r), lines.join('\n'))
  assert.equal(r.message, 'You cannot cancel what have been done, can you?')
})

// ---- archive ------------------------------------------------------------------------------------

test('archive: creates the archive with @project and moves notes with their task', () => {
  const lines = L(
    [
      'Work:',
      ' ☐ open',
      ' ✔ shipped @done (26-12-08 10:00)',
      '   with a note',
      ' Sub:',
      '  ✘ dropped @cancelled (26-12-08 11:00)',
      ' ☐ last'
    ].join('\n')
  )
  const r = cmd.archive(lines, [at(1, 3)])
  assert.equal(
    J(r),
    [
      'Work:',
      ' ☐ open',
      ' Sub:',
      ' ☐ last',
      '',
      '＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿',
      'Archive:',
      ' ✘ dropped @cancelled (26-12-08 11:00) @project(Work / Sub)',
      ' ✔ shipped @done (26-12-08 10:00) @project(Work)',
      '  with a note',
      ''
    ].join('\n')
  )
  assert.deepEqual(r.selection, [at(1, 3)])
})

test('archive: adds to an existing archive, newest first, keeping older entries', () => {
  const lines = L(
    [
      'P:',
      ' ✔ new @done (26-12-08 12:00)',
      '＿＿＿',
      'Archive:',
      ' ✔ old @done (26-11-01 09:00) @project(P)',
      ' ✔ newer @done (26-12-01 09:00) @project(P)'
    ].join('\n')
  )
  assert.equal(
    J(cmd.archive(lines, [at(0)])),
    [
      'P:',
      '＿＿＿',
      'Archive:',
      ' ✔ new @done (26-12-08 12:00) @project(P)',
      ' ✔ newer @done (26-12-01 09:00) @project(P)',
      ' ✔ old @done (26-11-01 09:00) @project(P)'
    ].join('\n')
  )
})

test('archive: nothing to archive', () => {
  const r = cmd.archive(L('P:\n ☐ a'), [at(0)])
  assert.equal(r.message, 'Nothing to archive')
  assert.equal(J(r), 'P:\n ☐ a')
})

test('archive: tasks without a project, and an empty file', () => {
  assert.equal(
    J(cmd.archive(L('✔ loose @done (26-12-08 12:00)'), [at(0)])),
    '\n＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿\nArchive:\n ✔ loose @done (26-12-08 12:00)\n'
  )
  assert.equal(cmd.archive([''], [at(0)]).message, 'Nothing to archive')
})

test('archive: an "Archive:" line at the very end without a line break', () => {
  assert.equal(
    J(cmd.archive(L('P:\n ✔ a @done (26-12-08 12:00)\nArchive:'), [at(0)])),
    'P:\nArchive:\n ✔ a @done (26-12-08 12:00) @project(P)'
  )
})

// ---- stats --------------------------------------------------------------------------------------

test('stats of the tutorial', () => {
  const tutorial = readFileSync(new URL('../examples/Tutorial.todo', import.meta.url), 'utf8')
  assert.equal(cmd.stats(tutorial.split('\n')), '1/67 done (1%)  Last task @done (12-09-07 07:30)')
})

test('stats: progress bar, rounding and the unknown date', () => {
  assert.equal(cmd.stats([' ☐ a']), '0/1 done (0%)  Last task @done (UNKNOWN)')
  // 1 of 4 = 25% → round(2.5) = 2 in Python (half to even)
  assert.equal(
    cmd.stats([' ✔ a @done (26-12-08 10:00)', ' ☐ b', ' ☐ c', ' ☐ d']),
    '1/4 done (25%) ■■□□□□□□□□ Last task @done (26-12-08 10:00)'
  )
  // 19 of 20 = 95% → int(9.5) = 9 above 90%
  const many = [...Array(19).fill(' ✘ x'), ' ☐ y']
  assert.equal(cmd.stats(many), '19/20 done (95%) ■■■■■■■■■□ Last task @done (UNKNOWN)')
  assert.equal(cmd.stats([]), '0/0 done (0%)  Last task @done (UNKNOWN)')
})

// ---- Tab ----------------------------------------------------------------------------------------

test('Tab completions, the separator snippet and dates', () => {
  assert.deepEqual(cmd.tabAction(' ☐ fix c', NOW), { replace: 1, insert: '@critical', cursor: 9 })
  assert.deepEqual(cmd.tabAction(' ☐ fix cr', NOW), { replace: 2, insert: '@created', cursor: 8 })
  assert.deepEqual(cmd.tabAction(' ☐ fix d', NOW), { replace: 1, insert: '@due( )', cursor: 6 })
  assert.deepEqual(cmd.tabAction(' ☐ fix @started', NOW), { replace: 0, insert: '(26-12-08 14:05)', cursor: 16 })
  assert.deepEqual(cmd.tabAction('--', NOW), { replace: 2, insert: '--- ✄ -----------------------', cursor: 29 })
  assert.equal(cmd.tabAction(' ☐ fix @started(26-12-08 14:05) x', NOW), null)
  assert.equal(cmd.tabAction(' ☐ magic', NOW), null)
  assert.equal(cmd.tabAction('', NOW), null)
})

// ---- URLs ---------------------------------------------------------------------------------------

test('URL under the cursor', () => {
  assert.equal(cmd.urlAt('see <https://a.example/x> now', 8), 'https://a.example/x')
  assert.equal(cmd.urlAt('www.github.com or <skype:nickname>', 3), 'http://www.github.com')
  assert.equal(cmd.urlAt('www.github.com or <skype:nickname>', 22), 'skype:nickname')
  assert.equal(cmd.urlAt('go to https://example.com/a?b=1, then', 12), 'https://example.com/a?b=1')
  assert.equal(cmd.urlAt('nothing here', 3), null)
})

// ---- hover menu ---------------------------------------------------------------------------------

test('hover menu: actions per task state, only on the bullet', () => {
  assert.deepEqual(cmd.hoverActions('  ☐ write', 2), ['complete', 'cancel'])
  assert.deepEqual(cmd.hoverActions('  ☐ write', 3), ['complete', 'cancel']) // just after the bullet
  assert.equal(cmd.hoverActions('  ☐ write', 6), null) // on the text
  assert.equal(cmd.hoverActions('  ☐ write', 0), null) // in the indent
  assert.deepEqual(cmd.hoverActions(' ✔ done @done (26-12-08 10:00)', 1), ['archive', 'complete'])
  assert.deepEqual(cmd.hoverActions(' ✘ nope @cancelled (26-12-08 10:00)', 1), ['archive', 'complete', 'cancel'])
  assert.deepEqual(cmd.hoverActions(' [ ] box', 2), ['complete', 'cancel'])
  assert.equal(cmd.hoverActions('Project:', 0), null)
  assert.equal(cmd.hoverActions('a note', 0), null)
})

test('hover Archive moves only that task (upstream partial archive)', () => {
  const lines = L('P:\n ✔ one @done (26-12-08 10:00)\n   its note\n ✔ two @done (26-12-08 11:00)')
  assert.equal(
    J(cmd.archive(lines, [at(1, 1)], undefined, true)),
    'P:\n ✔ two @done (26-12-08 11:00)\n\n＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿\nArchive:\n ✔ one @done (26-12-08 10:00) @project(P)\n  its note\n'
  )
  assert.equal(cmd.archive(L('P:\n ☐ open'), [at(1)], undefined, true).message, 'Nothing to archive')
})
