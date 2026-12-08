import { assert, test } from 'orca/testing'
import * as cmd from './commands.ts'
import { strftime, strptime } from './dates.ts'
import { parseLine } from './grammar.ts'
import { DEFAULT_SETTINGS, readSettings, toOptions, type PlainTasksSettings } from './settings.ts'
import { THEME_CSS, THEMES } from './themes.ts'

const NOW = new Date(2026, 11, 8, 14, 5) // Tue 8 Dec 2026, 14:05
const at = (line: number, ch = 0): cmd.Sel => ({ anchor: { line, ch }, head: { line, ch } })
const L = (s: string) => s.split('\n')
const J = (r: cmd.Result) => r.lines.join('\n')
const grammarKind = (line: string) => parseLine(line).kind
const opts = (s: Partial<PlainTasksSettings>) => toOptions({ ...DEFAULT_SETTINGS, ...s })

// ---- dates ----------------------------------------------------------------------------------------

test('strftime matches Python for the supported directives', () => {
  assert.equal(strftime(NOW, '(%y-%m-%d %H:%M)'), '(26-12-08 14:05)')
  assert.equal(strftime(NOW, '%Y/%m/%d %I:%M %p'), '2026/12/08 02:05 PM')
  assert.equal(strftime(NOW, '%a %A %b %B %j %%'), 'Tue Tuesday Dec December 342 %')
  assert.equal(strftime(new Date(2026, 0, 1, 0, 7), '%I:%M %p'), '12:07 AM')
})

test('strptime reads back what strftime writes, and refuses what Python refuses', () => {
  const back = (fmt: string) => strptime(strftime(NOW, fmt), fmt)?.toISOString()
  assert.equal(back('(%y-%m-%d %H:%M)'), '2026-12-08T14:05:00.000Z')
  assert.equal(back('%d %B %Y, %I:%M %p'), '2026-12-08T14:05:00.000Z')
  assert.equal(strptime('(12-9-7 7:30)', '(%y-%m-%d %H:%M)')?.toISOString(), '2012-09-07T07:30:00.000Z')
  assert.equal(strptime('(26-13-01 10:00)', '(%y-%m-%d %H:%M)'), null)
  assert.equal(strptime('(26-02-30 10:00)', '(%y-%m-%d %H:%M)'), null)
  assert.equal(strptime('(26-02-01 25:00)', '(%y-%m-%d %H:%M)'), null)
  assert.equal(strptime('26-02-01 10:00', '(%y-%m-%d %H:%M)'), null)
  // whitespace in the format matches any run of whitespace
  assert.equal(strptime('(26-02-01   10:00)', '(%y-%m-%d %H:%M)')?.toISOString(), '2026-02-01T10:00:00.000Z')
})

// ---- reading settings -----------------------------------------------------------------------------

test('settings: missing, empty or wrongly typed values fall back to the defaults', () => {
  assert.deepEqual(readSettings(undefined), DEFAULT_SETTINGS)
  const s = readSettings({ statsFormat: '  ', dateFormat: 7, openBullet: '★', doneTag: 'no', archiveName: 'Done:' })
  assert.equal(s.statsFormat, DEFAULT_SETTINGS.statsFormat)
  assert.equal(s.dateFormat, DEFAULT_SETTINGS.dateFormat)
  assert.equal(s.openBullet, '☐')
  assert.equal(s.doneTag, true)
  assert.equal(s.archiveName, 'Done:')
})

// ---- bullets --------------------------------------------------------------------------------------

test('bullets: new, done and cancelled tasks use the chosen bullets and toggle back', () => {
  const o = opts({ openBullet: '-', doneBullet: '[x]', cancelledBullet: 'x' })
  const made = cmd.newTask(L('P:'), [at(0)], o)
  assert.equal(J(made), 'P:\n - ')
  const done = cmd.toggleDone(L(' - ship'), [at(0)], NOW, o)
  assert.equal(J(done), ' [x] ship @done (26-12-08 14:05)')
  assert.equal(grammarKind(done.lines[0]), 'completed')
  assert.equal(J(cmd.toggleDone(done.lines, [at(0)], NOW, o)), ' - ship')
  const canc = cmd.toggleCancelled(L(' - idea'), [at(0)], NOW, o)
  assert.equal(J(canc), ' x idea @cancelled (26-12-08 14:05)')
  assert.equal(grammarKind(canc.lines[0]), 'cancelled')
  assert.equal(J(cmd.toggleCancelled(canc.lines, [at(0)], NOW, o)), ' - idea')
})

// ---- stats ----------------------------------------------------------------------------------------

const ARCHIVED = L(' ☐ a\n ✔ b @done (26-12-08 10:00)\n＿＿＿\nArchive:\n ✔ old @done (26-11-01 09:00)\n ✘ older @cancelled (26-10-01 09:00)')

test('stats: format, progress bar switch and leaving the archive out', () => {
  assert.equal(cmd.stats(ARCHIVED), '3/4 done (75%) ■■■■■■■■□□ Last task @done (26-12-08 10:00)')
  assert.equal(cmd.stats(ARCHIVED, opts({ statsShowProgress: false })), '3/4 done (75%)  Last task @done (26-12-08 10:00)')
  assert.equal(cmd.stats(ARCHIVED, opts({ statsIgnoreArchive: true })), '1/2 done (50%) ■■■■■□□□□□ Last task @done (26-12-08 10:00)')
  assert.equal(cmd.stats(ARCHIVED, opts({ statsFormat: '$o open, $d done, $c cancelled of $a' })), '1 open, 2 done, 1 cancelled of 4')
})

// ---- archive --------------------------------------------------------------------------------------

test('archive: another project name, oldest first, and the project before the task', () => {
  const lines = L('Work:\n ✔ new @done (26-12-08 12:00)\n ✔ mid @done (26-12-02 12:00)\nDone:\n ✔ old @done (26-11-01 09:00) @project(Work)')
  assert.equal(
    J(cmd.archive(lines, [at(0)], opts({ archiveName: 'Done:', archiveNewestFirst: false }))),
    'Work:\nDone:\n ✔ old @done (26-11-01 09:00) @project(Work)\n ✔ mid @done (26-12-02 12:00) @project(Work)\n ✔ new @done (26-12-08 12:00) @project(Work)'
  )
  assert.equal(
    J(cmd.archive(L('Work:\n Sub:\n  ✘ x @cancelled (26-12-08 12:00)'), [at(0)], opts({ archiveProjectAfter: false }))),
    'Work:\n Sub:\n\n＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿\nArchive:\n ✘ Work / Sub: x @cancelled (26-12-08 12:00)\n'
  )
})

// ---- date format, tags and time ---------------------------------------------------------------------

test('date format: written on done, read back for @lasted, toggled away, and gating the archive sort', () => {
  const o = opts({ dateFormat: '(%Y-%m-%d %H:%M)' })
  const done = cmd.toggleDone(L(' ☐ t @started(2026-12-08 13:35)'), [at(0)], NOW, o)
  assert.equal(J(done), ' ✔ t @started(2026-12-08 13:35) @done (2026-12-08 14:05) @lasted(0:30)')
  assert.equal(J(cmd.toggleDone(done.lines, [at(0)], NOW, o)), ' ☐ t @started(2026-12-08 13:35)')
  assert.equal(cmd.tabAction(' ☐ x @created', NOW, o)?.insert, '(2026-12-08 14:05)')
  assert.equal(cmd.stats(done.lines, o), '1/1 done (100%) ■■■■■■■■■■ Last task @done (2026-12-08 14:05)')
  // A day-first format does not sort as text, so upstream leaves the archive order alone.
  const dayFirst = opts({ dateFormat: '(%d/%m/%y %H:%M)' })
  assert.equal(
    J(cmd.archive(L('P:\n ✔ a @done (01/12/26 10:00)\n ✔ b @done (08/12/26 10:00)'), [at(0)], dayFirst)),
    'P:\n\n＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿\nArchive:\n ✔ a @done (01/12/26 10:00) @project(P)\n ✔ b @done (08/12/26 10:00) @project(P)\n'
  )
})

test('done tag off: only the date is added, and it toggles away', () => {
  const o = opts({ doneTag: false })
  const done = cmd.toggleDone(L(' ☐ quiet'), [at(0)], NOW, o)
  assert.equal(J(done), ' ✔ quiet (26-12-08 14:05)')
  assert.equal(J(cmd.toggleDone(done.lines, [at(0)], NOW, o)), ' ☐ quiet')
  assert.equal(J(cmd.toggleCancelled(L(' ☐ quiet'), [at(0)], NOW, o)), ' ✘ quiet (26-12-08 14:05)')
})

test('decimal minutes: @lasted and @total as decimal hours', () => {
  const o = opts({ decimalMinutes: true })
  assert.equal(
    J(cmd.toggleDone(L(' ☐ t @started(26-12-08 11:35)'), [at(0)], NOW, o)),
    ' ✔ t @started(26-12-08 11:35) @done (26-12-08 14:05) @lasted(2.50)'
  )
  assert.equal(cmd.formatDelta((86400 + 900) * 1000, true), '1 day, 0.25')
  assert.equal(cmd.formatDelta(2 * 86400 * 1000, true), '2 days')
})

test('TaskPaper compatible: dashes, tab indent and @done(date)', () => {
  const o = opts({ taskpaperCompatible: true, doneTag: false })
  assert.equal(J(cmd.newTask(L('Project:'), [at(0)], o)), 'Project:\n\t- ')
  const done = cmd.toggleDone(L('\t- write'), [at(0)], NOW, o)
  assert.equal(J(done), '\t- write @done(26-12-08 14:05)')
  assert.equal(grammarKind(done.lines[0]), 'completed')
  assert.equal(J(cmd.toggleDone(done.lines, [at(0)], NOW, o)), '\t- write')
  assert.equal(J(cmd.toggleCancelled(L('\t- skip'), [at(0)], NOW, o)), '\t- skip @cancelled(26-12-08 14:05)')
})

// ---- colour schemes -------------------------------------------------------------------------------

test('every colour scheme defines the page colours and every piece of a todo line', () => {
  assert.equal(THEMES.length, 8)
  const pieces = ['.pt-header', '.pt-pending', '.pt-pending-bullet', '.pt-done-bullet', '.pt-cancel-bullet', '.pt-note', '.pt-tag', '.pt-today', '.pt-high', '.pt-low', '.pt-critical', '.pt-italic.pt-in-note', '.pt-bold.pt-in-pending', '.pt-url.pt-in-note']
  for (const t of THEMES) {
    const block = THEME_CSS.split('\n').filter((l) => l.startsWith(`html[data-pt-theme="${t.id}"]`))
    assert.ok(block.some((l) => l.includes('--pt-bg:')), `${t.id} page colours`)
    for (const p of pieces) assert.ok(block.some((l) => l.includes(` ${p} {`)), `${t.id} ${p}`)
  }
})

test('the default scheme resolves to the tasks.hidden-tmTheme values', () => {
  const rule = (sel: string) =>
    THEME_CSS.split('\n').find((l) => l.startsWith(`html[data-pt-theme="default"] ${sel} {`)) ?? ''
  assert.match(rule('.pt-pending'), /color: #000000; font-style: italic; font-weight: normal/)
  assert.match(rule('.pt-pending-bullet'), /color: #00000066; font-style: normal/)
  assert.match(rule('.pt-tag'), /color: #A02E2B99; font-style: normal; font-weight: bold/)
  assert.match(rule('.pt-done-bullet'), /color: #00723e; font-style: normal; font-weight: bold/)
  assert.match(rule('.pt-low'), /color: #ffffff; background-color: #222222/)
  assert.match(rule('.pt-separator'), /color: #00000044; font-style: italic/)
  assert.match(rule('.pt-header-text'), /text-decoration: underline/)
  assert.match(THEME_CSS, /html\[data-pt-theme="default"\] \{ --pt-bg: #efe9b7; --pt-fg: #00000050;.*--pt-band: #00000010;/)
})
