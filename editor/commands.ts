// PlainTasks commands as pure functions over an array of lines, ported from upstream
// PlainTasks.py / PlainTasksDates.py (https://github.com/aziz/PlainTasks, MIT, Copyright 2012-2013
// Allen Bargi). The editor turns each result into one CodeMirror transaction.

import { strftime, strptime } from './dates.ts'
import { parseLine, type LineKind } from './grammar.ts'
import { DEFAULT_OPTIONS, type Options } from './settings.ts'

export type Pos = { line: number; ch: number }
export type Sel = { anchor: Pos; head: Pos }
export type Result = { lines: string[]; selection: Sel[]; message?: string }

export type { Options } from './settings.ts'

// ---- dates (date_format) ------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0')

/** `now` in the date_format setting (default `(yy-mm-dd HH:MM)`). */
export function formatDate(d: Date, o: Options = DEFAULT_OPTIONS): string {
  return strftime(d, o.dateFormat)
}

/** strptime(s, date_format), or null when it does not parse. */
export function parseDate(s: string, o: Options = DEFAULT_OPTIONS): Date | null {
  return strptime(s, o.dateFormat)
}

/**
 * format_delta: Python's str(timedelta) trimmed ("2:30", "1 day, 2:05", "3 days"), or with
 * decimal_minutes the hours as a decimal ("2.50", "1 day, 0.25").
 */
export function formatDelta(ms: number, decimalMinutes = false): string {
  const total = Math.round(ms / 1000)
  const days = Math.floor(total / 86400)
  const rest = total - days * 86400
  if (decimalMinutes) {
    const unit = days === 1 ? ' day, ' : days > 1 ? ' days, ' : ''
    const delta = `${days || ''}${unit}${rest ? (rest / 3600).toFixed(2) : ''}`
    return delta.replace(/^[ ,]+|[ ,]+$/g, '')
  }
  const h = Math.floor(rest / 3600)
  const m = Math.floor((rest % 3600) / 60)
  const s = rest % 60
  let delta = `${h}:${pad(m)}:${pad(s)}`
  if (days) delta = `${days} day${Math.abs(days) === 1 ? '' : 's'}, ${delta}`
  if (delta.endsWith(' 0:00:00') || delta === '0:00:00') delta = delta.slice(0, -7)
  else if (delta.endsWith(':00')) delta = delta.slice(0, -3)
  return delta.replace(/^[ ,]+|[ ,]+$/g, '')
}

const DATE_CHARS = String.raw`[\d\p{L}\p{M}\p{Nd}\p{Pc},.:\-/ @]`
/** `[\d\w,\.:\-\/ ]`: the same without `@`. */
const DATE_CHARS_NO_AT = String.raw`[\d\p{L}\p{M}\p{Nd}\p{Pc},.:\-/ ]`
const STARTED = new RegExp(String.raw`^\s*[^\x08]*?\s*@started(\(${DATE_CHARS}*\)).*$`, 'su')
const TOGGLE = new RegExp(String.raw`@toggle(\(${DATE_CHARS}*\))`, 'gu')

/** ` @lasted(...)` / ` @wasted(...)` from @started and @toggle tags, or '' (PlainTasksCalculateTimeForTask). */
export function timeTag(
  line: string,
  now: string,
  tag: 'lasted' | 'wasted',
  o: Options = DEFAULT_OPTIONS
): string {
  const started = STARTED.exec(line)
  if (!started) return ''
  const times = [started[1], ...[...line.matchAll(TOGGLE)].map((t) => t[1]), now].map((t) =>
    parseDate(t, o)
  )
  if (times.some((t) => t === null)) return ''
  let sum = 0
  for (let i = 0; i + 1 < times.length; i += 2) sum += times[i + 1]!.getTime() - times[i]!.getTime()
  const delta = formatDelta(sum, o.decimalMinutes)
  const none = o.dateFormat.includes('%H') ? 'a bit' : 'less than day'
  return ` @${tag}(${delta ? delta.replace(/[, ]+$/, '') : none})`
}

// ---- helpers ------------------------------------------------------------------------------------

const kindOf = (line: string): LineKind => parseLine(line).kind

/** The line indices a set of selections covers, each once, ascending. */
export function selectedLines(sels: Sel[]): number[] {
  const set = new Set<number>()
  for (const s of sels) {
    const a = Math.min(s.anchor.line, s.head.line)
    const b = Math.max(s.anchor.line, s.head.line)
    for (let i = a; i <= b; i++) set.add(i)
  }
  return [...set].sort((x, y) => x - y)
}

const cursor = (line: number, ch: number): Sel => ({ anchor: { line, ch }, head: { line, ch } })
const clampSel = (lines: string[], sels: Sel[]): Sel[] =>
  sels.map((s) => {
    const fix = (p: Pos) => {
      const line = Math.min(p.line, lines.length - 1)
      return { line, ch: Math.min(p.ch, lines[line].length) }
    }
    return { anchor: fix(s.anchor), head: fix(s.head) }
  })

// ---- new task (PlainTasksNewCommand) ------------------------------------------------------------

/** Cmd+Enter / Cmd+I. */
export function newTask(lines: string[], sels: Sel[], o: Options = DEFAULT_OPTIONS): Result {
  const { openBullet, beforeBullet, bulletSpace } = o
  const out = [...lines]
  // Per original line: the new lines replacing it, and which of them gets the cursor.
  const repl = new Map<number, { lines: string[]; cursorAt: number }>()
  for (const i of selectedLines(sels)) {
    const text = lines[i]
    const notEmpty = /^(\s*)(\S.*)$/su.exec(text)
    const onlySpace = /^(\s+)$/u.exec(text)
    const kind = kindOf(text)
    if (kind === 'pending' || kind === 'completed' || kind === 'cancelled') {
      repl.set(i, { lines: [text, notEmpty![1] + openBullet + bulletSpace], cursorAt: 1 })
    } else if ((kind === 'project' && text.trimEnd()) || kind === 'separator') {
      repl.set(i, {
        lines: [text, notEmpty![1] + beforeBullet + openBullet + bulletSpace],
        cursorAt: 1
      })
    } else if (notEmpty) {
      const indent = notEmpty[1].length > 0 ? notEmpty[1] : beforeBullet
      repl.set(i, { lines: [indent + openBullet + bulletSpace + notEmpty[2]], cursorAt: 0 })
    } else if (onlySpace) {
      repl.set(i, { lines: [onlySpace[1] + openBullet + bulletSpace], cursorAt: 0 })
    } else {
      repl.set(i, { lines: [beforeBullet + openBullet + bulletSpace], cursorAt: 0 })
    }
  }
  // Rebuild, remembering where each replaced line's cursor line lands.
  const result: string[] = []
  const cursorLine = new Map<number, number>()
  out.forEach((text, i) => {
    const r = repl.get(i)
    if (!r) {
      result.push(text)
      return
    }
    cursorLine.set(i, result.length + r.cursorAt)
    result.push(...r.lines)
  })
  // One cursor per selection, at the end of the task made for its last line (as upstream does).
  const selection = sels.map((s) => {
    const last = Math.max(s.anchor.line, s.head.line)
    const line = cursorLine.get(last)!
    return cursor(line, result[line].length)
  })
  return { lines: result, selection: dedupe(selection) }
}

const isTask = (kind: LineKind) => kind === 'pending' || kind === 'completed' || kind === 'cancelled'
const BULLET = /^(\s*)(\[[\sx-]\]|\S)([ \t]?)(.*)$/su

/**
 * Cmd+Enter. Diverges from upstream on purpose: on a task line it turns the task back into a
 * plain line (bullet removed, indent, text and tags kept), so Cmd+Enter toggles a line between
 * task and text. When no selected line is a task it is upstream's new task (Cmd+I always is).
 */
export function toggleTask(lines: string[], sels: Sel[], o: Options = DEFAULT_OPTIONS): Result {
  const tasks = selectedLines(sels).filter((i) => isTask(kindOf(lines[i])))
  if (tasks.length === 0) return newTask(lines, sels, o)
  const out = [...lines]
  const cut = new Map<number, { at: number; len: number }>()
  for (const i of tasks) {
    const m = BULLET.exec(lines[i])
    if (!m) continue
    out[i] = m[1] + m[4]
    cut.set(i, { at: m[1].length, len: m[2].length + m[3].length })
  }
  const move = (p: Pos): Pos => {
    const c = cut.get(p.line)
    if (!c || p.ch <= c.at) return p
    return { line: p.line, ch: p.ch <= c.at + c.len ? c.at : p.ch - c.len }
  }
  return { lines: out, selection: sels.map((s) => ({ anchor: move(s.anchor), head: move(s.head) })) }
}

/** Cmd+Shift+Enter: a new task with ` @created(date)`, the cursor left before the tag. */
export function newTaskWithDate(
  lines: string[],
  sels: Sel[],
  now: Date,
  o: Options = DEFAULT_OPTIONS
): Result {
  const r = newTask(lines, sels, o)
  const suffix = ' @created' + formatDate(now, o)
  const out = [...r.lines]
  const selection = r.selection.map((s) => {
    const { line, ch } = s.head
    const text = out[line]
    const at = text.slice(ch - 2, ch) === '  ' ? ch - 2 : ch
    out[line] = text.slice(0, at) + suffix + text.slice(at)
    return cursor(line, at)
  })
  return { lines: out, selection }
}

const dedupe = (sels: Sel[]) => {
  const seen = new Set<string>()
  return sels.filter((s) => {
    const k = `${s.anchor.line}:${s.anchor.ch}:${s.head.line}:${s.head.ch}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

// ---- toggle done / cancelled (PlainTasksCompleteCommand, PlainTasksCancelCommand) --------------

const ROM = /^(\s*)(\[\s\]|.)(\s*.*)$/su
const RDM =
  /^(\s*)(\[x\]|.)(\s*[^\x08]*?(?:[^@]|(?<!\s)@|@(?=\s))*?\s*)(?=((?:\s@done|@project|@[wl]asted|$).*)|(?:[ \t](\([^()]*\))\s*([^@]*|(?:@project|@[wl]asted).*))?$)/su
const RCM =
  /^(\s*)(\[-\]|.)(\s*[^\x08]*?(?:[^@]|(?<!\s)@|@(?=\s))*?\s*)(?=((?:\s@cancelled|@project|@[wl]asted|$).*)|(?:[ \t](\([^()]*\))\s*([^@]*|(?:@project|@[wl]asted).*))?$)/su

/** check_parentheses: drop a trailing group that is a date, keep any other. */
const keepParentheses = (group: string | undefined, o: Options) =>
  group && !parseDate(group.trim(), o) ? group : ''

/** ` @done (date)`, as format_line_end builds it. */
const lineEnd = (tag: string, date: string, o: Options) =>
  ` ${tag}${o.beforeDate}${date}`.replace(/  /g, ' ').trimEnd()

function markLine(
  text: string,
  mode: 'done' | 'cancel',
  date: string,
  o: Options
): string | { message: string } | null {
  const kind = kindOf(text)
  const tag = mode === 'done' ? o.doneTag : o.cancelledTag
  const bullet = mode === 'done' ? o.doneBullet : o.cancelledBullet
  const timeKind = mode === 'done' ? 'lasted' : 'wasted'
  const dbl = text.endsWith('  ') ? '  ' : ''
  const end = lineEnd(tag, date, o)

  if (kind === 'pending') {
    const g = ROM.exec(text)!
    const base = g[1] + bullet + g[3].trimEnd() + end
    return base + timeTag(text, date, timeKind, o) + dbl
  }
  if (kind === 'project') {
    // As upstream: the tag goes after the line as it is (trailing spaces kept), then the bullet.
    const indent = /^(\s*)/u.exec(text)![1]
    return indent + bullet + ' ' + text.slice(indent.length) + end + timeTag(text, date, timeKind, o) + dbl
  }
  if (mode === 'done' && kind === 'completed') {
    const g = RDM.exec(text)
    if (!g) return null
    return (g[1] + o.openBullet + g[3] + keepParentheses(g[5], o)).trimEnd() + dbl
  }
  if (mode === 'cancel' && kind === 'completed') {
    return { message: 'You cannot cancel what have been done, can you?' }
  }
  if (mode === 'done' && kind === 'cancelled') {
    const g = RCM.exec(text)
    if (!g) return null
    const base = (g[1] + bullet + g[3] + keepParentheses(g[5], o)).trimEnd() + end
    return base + timeTag(text, date, timeKind, o) + dbl
  }
  if (mode === 'cancel' && kind === 'cancelled') {
    const g = RCM.exec(text)
    if (!g) return null
    return (g[1] + o.openBullet + g[3] + keepParentheses(g[5], o)).trimEnd() + dbl
  }
  return null
}

const TIME_TAG =
  /(?<=\s)@(lasted|wasted|total)\([ \t]*(?:(\d+)[ \t]*days?,?)?[ \t]*((?:(\d+):(\d+):?(\d+)?)|(?:(\d+)\.(\d+)))?[ \t]*\)/gu

/** ` @total(...)`: the @lasted, @wasted and @total times in the block under a project
 *  (PlainTasksCalculateTotalTimeForProject), or '' when there are none. */
export function projectTotal(lines: string[], index: number, o: Options = DEFAULT_OPTIONS): string {
  const base = /^\s*/u.exec(lines[index])![0].length
  let seconds = 0
  for (let i = index + 1; i < lines.length; i++) {
    const text = lines[i]
    if (text.trim() && /^\s*/u.exec(text)![0].length <= base) break
    for (const t of text.matchAll(TIME_TAG)) {
      const n = (k: number) => Number(t[k] ?? 0)
      // upstream: hours = H or decimal hours; minutes = M or (decimal part × 60)
      const hours = n(4) || n(7)
      const minutes = n(5) || n(8) * 60
      seconds += n(2) * 86400 + hours * 3600 + minutes * 60 + n(6)
    }
  }
  if (!seconds) return ''
  return ` @total(${formatDelta(seconds * 1000, o.decimalMinutes).replace(/[, ]+$/, '')})`
}

function toggle(lines: string[], sels: Sel[], now: Date, mode: 'done' | 'cancel', o: Options): Result {
  const out = [...lines]
  const date = formatDate(now, o)
  let message: string | undefined
  // Bottom up, as upstream, so a project's total sees tasks marked in the same command.
  for (const i of selectedLines(sels).reverse()) {
    const r = markLine(lines[i], mode, date, o)
    if (r === null) continue
    if (typeof r !== 'string') {
      message = r.message
      continue
    }
    out[i] = r
    if (kindOf(lines[i]) === 'project') out[i] += projectTotal(out, i, o)
  }
  return { lines: out, selection: clampSel(out, sels), message }
}

/** Cmd+D: pending or cancelled → done; done → pending. */
export const toggleDone = (lines: string[], sels: Sel[], now: Date, o: Options = DEFAULT_OPTIONS) =>
  toggle(lines, sels, now, 'done', o)
/** Ctrl+C: pending → cancelled; cancelled → pending; done is refused. */
export const toggleCancelled = (lines: string[], sels: Sel[], now: Date, o: Options = DEFAULT_OPTIONS) =>
  toggle(lines, sels, now, 'cancel', o)

// ---- archive (PlainTasksArchiveCommand + PlainTasksSortByDate) ---------------------------------

type Tracked = { text: string; src: number | null }

/** Index of the line that holds `offset`, given ascending line start offsets. */
const lastIndexAtOrBefore = (starts: number[], offset: number) => {
  let i = starts.length - 1
  while (i > 0 && starts[i] > offset) i--
  return i
}

/** A note line as `scope_name(line_start) == 'text.todo notes.todo '`: no inline style at its start. */
function isPlainNote(text: string): boolean {
  const info = parseLine(text)
  return info.kind === 'note' && !info.spans.some((s) => s.from === 0 && s.cls !== 'note')
}

const PROJECT_NAME = /^\n*(\s*)(.+):(?=\s|$)\s*(@[^\s]+(\(.*?\))?\s*)*/su
const SEPARATOR_INDENT = /(^\s*)---.{3,5}---+$/su

/** "Parent / Sub" for the task at `index`, from the projects and separators above it. */
export function taskProject(lines: string[], index: number): string {
  let depth = /^\s*/u.exec(lines[index])![0]
  let hierarchy = ''
  for (let i = index - 1; i >= 0; i--) {
    const kind = kindOf(lines[i])
    if (kind !== 'project' && kind !== 'separator') continue
    const p = PROJECT_NAME.exec(lines[i])
    if (p) {
      if (p[1].length < depth.length) {
        hierarchy = p[2] + (hierarchy ? ' / ' + hierarchy : '')
        depth = p[1]
        if (depth.length === 0) break
      }
    } else {
      const sep = SEPARATOR_INDENT.exec(lines[i])
      if (sep && sep[1].length < depth.length) {
        depth = sep[1]
        if (depth.length === 0) break
      }
    }
  }
  return hierarchy
}

/**
 * Cmd+Shift+A: move done and cancelled tasks, with their notes, under `Archive:`. With `partial`
 * (the hover menu's Archive, upstream's `partial: True`) only the selected done or cancelled tasks.
 */
export function archive(
  lines: string[],
  sels: Sel[],
  o: Options = DEFAULT_OPTIONS,
  partial = false
): Result {
  const { archiveName, beforeBullet } = o
  const text = lines.join('\n')
  const archivePos = text.indexOf(archiveName)
  const hasArchive = archivePos > 0
  const lineStarts: number[] = []
  let off = 0
  for (const l of lines) {
    lineStarts.push(off)
    off += l.length + 1
  }
  const limit = hasArchive ? archivePos : Infinity

  // Done and cancelled tasks above the archive, and the notes right under each.
  const picked = new Set<number>()
  const candidates = partial
    ? selectedLines(sels)
    : lines.map((_, i) => i).filter((i) => lineStarts[i] < limit)
  for (const i of candidates) {
    const kind = kindOf(lines[i])
    if (kind !== 'completed' && kind !== 'cancelled') continue
    picked.add(i)
    for (let j = i + 1; j < lines.length && isPlainNote(lines[j]); j++) picked.add(j)
  }
  if (picked.size === 0) return { lines, selection: sels, message: 'Nothing to archive' }

  const moved: string[] = []
  for (const i of [...picked].sort((a, b) => a - b)) {
    const t = lines[i]
    const kind = kindOf(t)
    if (kind === 'completed' || kind === 'cancelled') {
      const project = taskProject(lines, i)
      if (o.projectAfter) {
        moved.push(
          beforeBullet + t.trim() + (project ? ` @project(${project})` : '') + (t.endsWith('  ') ? '  ' : '')
        )
      } else {
        // project_tag false: "✔ Parent / Sub: task" (upstream match_task groups: bullet, rest)
        const m = /^\s*(\[[x-]\]|.)(\s+.*)$/su.exec(t)
        moved.push(
          m
            ? beforeBullet + m[1] + (project ? `${o.bulletSpace}${project}:` : '') + m[2]
            : beforeBullet + t.trim()
        )
      }
    } else {
      moved.push(beforeBullet + beforeBullet + t.trimStart())
    }
  }

  // Build the new document, tracking where each original line went.
  let out: Tracked[] = lines.map((t, i) => ({ text: t, src: i }))
  let insertAt: number
  if (hasArchive) {
    const archiveLine = lastIndexAtOrBefore(lineStarts, archivePos)
    insertAt = archiveLine + 1
  } else {
    // upstream appends '\n\n＿＿＿…\nArchive:\n' to the end of the file
    out.push({ text: '', src: null }, { text: o.archiveSeparator, src: null })
    out.push({ text: archiveName, src: null })
    // the trailing '\n' leaves an empty last line, which the moved tasks are inserted above
    out.push({ text: '', src: null })
    insertAt = out.length - 1
  }
  out.splice(insertAt, 0, ...moved.map((t) => ({ text: t, src: null })))
  out = out.filter((l) => l.src === null || !picked.has(l.src))
  out = sortArchive(out, o)

  const newLines = out.map((l) => l.text)
  return { lines: newLines, selection: mapSelections(sels, out, newLines) }
}

const HAVE_DATE = new RegExp(String.raw`^\s*.*?\s@(?:done|cancelled)\s*(\(${DATE_CHARS_NO_AT}*\)).*$`, 'su')

/** PlainTasksSortByDate: dated archive entries (with their notes) newest first, right under `Archive:`. */
function sortArchive(lines: Tracked[], o: Options): Tracked[] {
  // Upstream sorts only when date_format reads year-month-day hour minute, so text order is date order.
  if (!/%[Yy][-./ ]*%m[-./ ]*%d\s*%H.*%M/su.test(o.dateFormat)) return lines
  const text = lines.map((l) => l.text).join('\n')
  const pos = text.indexOf(o.archiveName)
  if (pos < 0) return lines
  const archiveEnd = pos + o.archiveName.length
  let off = 0
  let archiveLine = -1
  const starts = lines.map((l) => {
    const s = off
    off += l.text.length + 1
    return s
  })
  archiveLine = lastIndexAtOrBefore(starts, pos)

  const entries: { key: string; block: Tracked[] }[] = []
  const remove = new Set<number>()
  for (let i = 0; i < lines.length; i++) {
    if (starts[i] <= archiveEnd) continue
    const m = HAVE_DATE.exec(lines[i].text)
    if (!m) continue
    const block = [lines[i]]
    remove.add(i)
    for (let j = i + 1; j < lines.length && isPlainNote(lines[j].text); j++) {
      block.push(lines[j])
      remove.add(j)
    }
    entries.push({ key: m[1] + block.map((b) => b.text).join('\n'), block })
  }
  if (entries.length === 0) return lines
  // Python's sort(reverse=new_on_top) is stable: equal keys keep their order.
  const dir = o.newestFirst ? -1 : 1
  entries.sort((a, b) => (a.key < b.key ? -dir : a.key > b.key ? dir : 0))
  const kept = lines.filter((_, i) => !remove.has(i))
  const at = kept.indexOf(lines[archiveLine]) + 1
  kept.splice(at, 0, ...entries.flatMap((e) => e.block))
  return kept
}

function mapSelections(sels: Sel[], out: Tracked[], newLines: string[]): Sel[] {
  const where = new Map<number, number>()
  out.forEach((l, i) => l.src !== null && where.set(l.src, i))
  const map = (p: Pos): Pos => {
    for (let src = p.line; src < p.line + 100000; src++) {
      const i = where.get(src)
      if (i !== undefined) return { line: i, ch: src === p.line ? Math.min(p.ch, newLines[i].length) : 0 }
      if (src > out.length + p.line) break
    }
    return { line: newLines.length - 1, ch: 0 }
  }
  return dedupe(sels.map((s) => ({ anchor: map(s.anchor), head: map(s.head) })))
}

// ---- stats (PlainTasksStatsStatus.get_stats) ----------------------------------------------------

const LAST_DONE = new RegExp(String.raw`^\s*.*?\s@(?:done)\s*(\(${DATE_CHARS_NO_AT}*\)).*$`, 'su')

/** Python's round(): halves go to the even neighbour. */
const roundHalfEven = (x: number) => {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

export function stats(lines: string[], o: Options = DEFAULT_OPTIONS): string {
  let pend = 0
  let done = 0
  let canc = 0
  const dates: string[] = []
  // stats_ignore_archive: count only tasks that start before the archive project's name.
  const archivePos = o.statsIgnoreArchive ? lines.join('\n').indexOf(o.archiveName) : -1
  const limit = archivePos > 0 ? archivePos : Infinity
  let offset = 0
  for (const l of lines) {
    const kind = kindOf(l)
    if (offset < limit) {
      if (kind === 'pending') pend++
      else if (kind === 'completed') done++
      else if (kind === 'cancelled') canc++
    }
    offset += l.length + 1
    const m = LAST_DONE.exec(l)
    if (m) dates.push(parseDate(m[1].trim(), o) ? m[1] : '')
  }
  const all = pend + done + canc
  const percent = all ? ((done + canc) / all) * 100 : 0
  const factor = percent < 90 ? roundHalfEven(percent / 10) : Math.trunc(percent / 10)
  const progress =
    factor && o.statsShowProgress ? o.barFull.repeat(factor) + o.barEmpty.repeat(10 - factor) : ''
  dates.sort().reverse()
  const last = dates.length ? dates[0] : '(UNKNOWN)'
  return o.statsFormat
    .replaceAll('$o', String(pend))
    .replaceAll('$d', String(done))
    .replaceAll('$c', String(canc))
    .replaceAll('$n', String(done + canc))
    .replaceAll('$a', String(all))
    .replaceAll('$percent', String(Math.trunc(percent)))
    .replaceAll('$progress', progress)
    .replaceAll('$last', last)
}

// ---- Tab: completions, separator snippet, dates -------------------------------------------------

/** PlainTasks.sublime-completions; `|` marks where the cursor goes. */
export const COMPLETIONS: Record<string, string> = {
  l: '@low',
  h: '@high',
  c: '@critical',
  t: '@today',
  s: '@started',
  tg: '@toggle',
  d: '@due( |)',
  cr: '@created'
}

const NEEDS_DATE = new RegExp(String.raw`(@started|@toggle|@created)(?!\(${DATE_CHARS}*\))`, 'u')

/**
 * What Tab does at a cursor with `before` the text left of it on the line, or null for an
 * ordinary Tab. Returns how many characters before the cursor to replace, the text, and where
 * the cursor lands within it.
 */
export function tabAction(
  before: string,
  now: Date,
  o: Options = DEFAULT_OPTIONS
): { replace: number; insert: string; cursor: number } | null {
  if (NEEDS_DATE.test(before)) {
    const date = formatDate(now, o)
    return { replace: 0, insert: date, cursor: date.length }
  }
  const word = /(?:^|\s)(\S+)$/u.exec(before)
  if (word) {
    if (word[1] === '--' && /^\s*--$/u.test(before)) {
      return { replace: 2, insert: o.separatorSnippet, cursor: o.separatorSnippet.length }
    }
    const c = COMPLETIONS[word[1]]
    if (c) {
      const at = c.indexOf('|')
      const insert = c.replace('|', '')
      return { replace: word[1].length, insert, cursor: at < 0 ? insert.length : at }
    }
  }
  return null
}

// ---- open URL (PlainTasksOpenUrlCommand) --------------------------------------------------------

const URL_REGEX =
  /\b((?:https?:\/\/|www\d{0,3}[.]|[a-z0-9.\-]+[.][a-z]{2,4}\/)(?:[^\s()<>]+|\(([^\s()<>]+|(\([^\s()<>]+\)))*\))+(?:\(([^\s()<>]+|(\([^\s()<>]+\)))*\)|[^\s`!()\[\]{};:'".,<>?«»“”‘’]))/i

/** The URL under the cursor: `<...>` text, else a bare web link around it. */
export function urlAt(line: string, ch: number): string | null {
  for (const m of line.matchAll(/(?<!\S)<[^\s>][^\n]*?>/gu)) {
    if (m.index! <= ch && ch <= m.index! + m[0].length) return m[0].slice(1, -1)
  }
  const stops = new Set(['\t', ' ', '"', "'", '>', '<', ','])
  let a = ch
  let b = ch
  while (a > 0 && !stops.has(line[a - 1])) a--
  while (b < line.length && !stops.has(line[b])) b++
  const m = URL_REGEX.exec(line.slice(a, b))
  if (!m) return null
  return m[0].includes('://') ? m[0] : 'http://' + m[0]
}

// ---- hover menu (PlainTasksHover) ---------------------------------------------------------------

export type HoverAction = 'complete' | 'cancel' | 'archive'

/**
 * The actions PlainTasks' popup offers when the pointer rests on a task's bullet at `ch`, or null
 * when `ch` is not on (or just after) a bullet. "Archive to file" is left out: a plugin cannot
 * write other files.
 */
export function hoverActions(line: string, ch: number): HoverAction[] | null {
  const info = parseLine(line)
  const bullet = info.spans.find((s) => s.cls.endsWith('-bullet'))
  if (!bullet || !(bullet.from <= ch && ch <= bullet.to)) return null
  if (info.kind === 'pending') return ['complete', 'cancel']
  if (info.kind === 'completed') return ['archive', 'complete']
  if (info.kind === 'cancelled') return ['archive', 'complete', 'cancel']
  return null
}
