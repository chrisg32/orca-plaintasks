// The PlainTasks grammar, ported line for line from upstream PlainTasks.sublime-syntax
// (https://github.com/aziz/PlainTasks, MIT, Copyright 2012-2013 Allen Bargi).
//
// Sublime matches each line together with its trailing "\n", tries the `main` patterns in order
// at the line start, and inside a pushed context picks the earliest match of its includes (ties go
// to the first listed). This module does the same with JavaScript regular expressions. The
// regexes are the upstream ones with only the changes JavaScript needs:
//   - `\w` is Unicode in Sublime (Oniguruma) but ASCII in JavaScript, so it becomes `W` below.
//   - JavaScript has no possessive `++`; the italic opener uses the `(?=(X+))\2` atomic idiom.
//   - Escapes that are not legal in `u` mode (`\@`, `\#`) are written as the bare character.

/** Oniguruma's Unicode `\w`. */
const W = String.raw`[\p{L}\p{M}\p{Nd}\p{Pc}]`

/**
 * Oniguruma reads `.` and `$` with only "\n" as a line break; JavaScript's `m` flag and `.` also
 * break on U+2028/U+2029 (and `\r`). Each line is matched with its "\n" appended, so outside
 * character classes `.` becomes `[^\n]` and `$` becomes `(?=\n)`.
 */
function oniguruma(source: string): string {
  let out = ''
  let inClass = false
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (c === '\\') {
      out += c + source[++i]
      continue
    }
    if (inClass) {
      if (c === ']') inClass = false
      out += c
    } else if (c === '[') {
      inClass = true
      out += c
    } else if (c === '.') out += '[^\\n]'
    else if (c === '$') out += '(?=\\n)'
    else out += c
  }
  return out
}

const re = (source: string, flags = 'u') => new RegExp(oniguruma(source), flags)

// ---- main context -------------------------------------------------------------------------------

export const HEADER = re(String.raw`^\s*(#?\s?${W}+.*?:\s*?(@[^\s]+(\(.*?\))?\s*?)*$\n?)`)

export const COMPLETED = re(
  String.raw`^\s*(?:(\+|✓|✔|☑|√|\[x\])(\s+(?:[^@\n]|(?<!\s)@|@(?=\s))*)([^\n]*))` +
    String.raw`|^\s*(?:(-)(\s+(?:[^@]|(?<!\s)@|@(?=\s))*)(.*@done(?=\s|\(|$)[^\n]*))`
)

export const CANCELLED = re(
  String.raw`^\s*(?:(✘|❌|x|\[-\])(\s+(?:[^@\n]|(?<!\s)@|@(?=\s))*)(.*))` +
    String.raw`|^\s*(?:(-)(\s+(?:[^@]|(?<!\s)@|@(?=\s))*)(.*@cancelled(?=\s|\(|$)[^\n]*))`
)

export const NOTE = re(
  String.raw`^\s*(?!-|\+|✓|✔|√|❍|❑|■|□|☐|▪|▫|–|—|≡|→|›|\[[\sx-]\]|＿|✘|❌|(x\s+))(?=\S)`
)

export const PENDING = re(
  String.raw`^\s*(-|❍|❑|■|□|☐|▪|▫|–|—|≡|→|›|\[\s\])(?=(\s+(?:[^@\n]|(?<![ \t])@)*)(?!([^\n]*)?(@done|@cancelled)[\s\(]))`
)

export const ARCHIVE = re(String.raw`^＿+$`)

export const SEPARATOR = re(String.raw`^\s*---.{3,5}---+$`)

// ---- inline contexts ----------------------------------------------------------------------------

const ITALIC_OPEN = String.raw`(?<=\s|^)(\*|_)(?=\S)(?=(?=((?:\1\1|(?!(?<=\S)\1).)+))\2(?<=\S)\1)(?=[^\n]+(?<=\S)\1(?!\1|${W}|\d))`
const BOLD_OPEN = String.raw`(?<=\s|^)(\*\*|__)(?=\S)(?=(?!(?<=\S)\1)[^\n]+(?<=\S)\1)(?=[^\n]+(?<=\S)\1(?:(?!${W}|\d|\n)|(?=\s|$)))`
const URL = String.raw`(?<!\S)(<)${W}+?(?!\s)(\.|:)(?!\s)[^\n]+?(>)`
const TAG = String.raw`(?<=\s)@(?!(high|today|critical|low|completed|done)[\s\(])(?:${W}|[\d.()\-!? :+])+[ \t]*`
const TODAY = String.raw`(?<=\s)@today|✭ᴛᴏᴅᴀʏ`
const LOW = String.raw`(?<=\s)@low|✭low`
const HIGH = String.raw`(?<=\s)@high|✭high`
const CRITICAL = String.raw`(?<=\s)@critical|✭critical`

const escapeRe = (s: string) => s.replace(/\*/g, '\\*')
const italicClose = (marker: string) =>
  re(String.raw`(?<=\S)(${escapeRe(marker)})(?!${escapeRe(marker)}|${W}|\d)`, 'gu')
const boldClose = (marker: string) =>
  re(String.raw`(?<=\S)(${escapeRe(marker)})(?:(?!${W}|\d|\n)|(?=\s|$))`, 'gu')

type Rule = { kind: 'italic' | 'bold' | 'url' | 'tag' | 'today' | 'low' | 'high' | 'critical'; re: RegExp }
const rule = (kind: Rule['kind'], source: string): Rule => ({ kind, re: re(source, 'gu') })

/** Includes of the notes context, in upstream order. */
const NOTE_RULES: Rule[] = [rule('italic', ITALIC_OPEN), rule('bold', BOLD_OPEN), rule('url', URL)]
/** Includes of the pending-task context, in upstream order. */
const PENDING_RULES: Rule[] = [
  ...NOTE_RULES,
  rule('tag', TAG),
  rule('today', TODAY),
  rule('low', LOW),
  rule('high', HIGH),
  rule('critical', CRITICAL)
]

// ---- results ------------------------------------------------------------------------------------

export type LineKind =
  | 'project'
  | 'completed'
  | 'cancelled'
  | 'note'
  | 'pending'
  | 'archive'
  | 'separator'
  | 'plain'

/** A styled range inside one line, as offsets into the line's text. Spans may nest. */
export type Span = { from: number; to: number; cls: string }

export type LineInfo = { kind: LineKind; spans: Span[] }

/** Scope names used as CSS classes (prefixed `pt-` in the editor). */
export const CLS = {
  header: 'header',
  doneItem: 'done-item',
  doneBullet: 'done-bullet',
  doneText: 'done-text',
  doneMeta: 'done-meta',
  cancelItem: 'cancel-item',
  cancelBullet: 'cancel-bullet',
  cancelText: 'cancel-text',
  cancelMeta: 'cancel-meta',
  note: 'note',
  pending: 'pending',
  pendingBullet: 'pending-bullet',
  archive: 'archive',
  separator: 'separator',
  italic: 'italic',
  italicMark: 'italic-mark',
  bold: 'bold',
  boldMark: 'bold-mark',
  url: 'url',
  tag: 'tag',
  today: 'today',
  low: 'low',
  high: 'high',
  critical: 'critical'
} as const

/** Classify one line (without its line break) and list the styled spans in it. */
export function parseLine(line: string): LineInfo {
  const s = line + '\n'
  const len = line.length
  const spans: Span[] = []
  const add = (from: number, to: number, cls: string) => {
    to = Math.min(to, len)
    if (to > from) spans.push({ from, to, cls })
  }

  let m: RegExpExecArray | null
  if ((m = HEADER.exec(s))) {
    add(0, m[0].length, CLS.header)
    return { kind: 'project', spans }
  }
  if ((m = COMPLETED.exec(s))) {
    add(0, m[0].length, CLS.doneItem)
    addCaptures(m, add, [CLS.doneBullet, CLS.doneText, CLS.doneMeta])
    return { kind: 'completed', spans }
  }
  if ((m = CANCELLED.exec(s))) {
    add(0, m[0].length, CLS.cancelItem)
    addCaptures(m, add, [CLS.cancelBullet, CLS.cancelText, CLS.cancelMeta])
    return { kind: 'cancelled', spans }
  }
  if ((m = NOTE.exec(s))) {
    add(0, len, CLS.note)
    inline(s, m[0].length, len, NOTE_RULES, add)
    return { kind: 'note', spans }
  }
  if ((m = PENDING.exec(s))) {
    add(0, len, CLS.pending)
    const bulletEnd = m[0].length
    add(bulletEnd - m[1].length, bulletEnd, CLS.pendingBullet)
    inline(s, bulletEnd, len, PENDING_RULES, add)
    return { kind: 'pending', spans }
  }
  if ((m = ARCHIVE.exec(s))) {
    add(0, m[0].length, CLS.archive)
    return { kind: 'archive', spans }
  }
  if ((m = SEPARATOR.exec(s))) {
    add(0, m[0].length, CLS.separator)
    return { kind: 'separator', spans }
  }
  return { kind: 'plain', spans }
}

/** Groups 1-3 or 4-6 of the completed/cancelled regexes, whichever alternative matched. */
function addCaptures(
  m: RegExpExecArray,
  add: (from: number, to: number, cls: string) => void,
  classes: [string, string, string]
) {
  const base = m[1] !== undefined ? 1 : 4
  // Groups are consecutive and end where the match ends, so walk back from the end.
  let end = m.index + m[0].length
  const parts: [number, number, string][] = []
  for (let g = base + 2; g >= base; g--) {
    const text = m[g] ?? ''
    parts.unshift([end - text.length, end, classes[g - base]])
    end -= text.length
  }
  for (const [from, to, cls] of parts) add(from, to, cls)
}

/** Runs a pushed context: earliest match wins, ties go to the rule listed first. */
function inline(
  s: string,
  start: number,
  end: number,
  rules: Rule[],
  add: (from: number, to: number, cls: string) => void
) {
  let pos = start
  while (pos < end) {
    let best: { rule: Rule; m: RegExpExecArray } | null = null
    for (const r of rules) {
      r.re.lastIndex = pos
      const m = r.re.exec(s)
      if (m && m.index < end && (!best || m.index < best.m.index)) best = { rule: r, m }
    }
    if (!best) return
    const { rule: r, m } = best
    const from = m.index
    if (r.kind === 'italic' || r.kind === 'bold') {
      const marker = m[1]
      const close = r.kind === 'italic' ? italicClose(marker) : boldClose(marker)
      close.lastIndex = from + marker.length
      const c = close.exec(s)
      const to = c ? c.index + c[1].length : end
      add(from, to, r.kind === 'italic' ? CLS.italic : CLS.bold)
      add(from, from + marker.length, r.kind === 'italic' ? CLS.italicMark : CLS.boldMark)
      if (c) add(c.index, to, r.kind === 'italic' ? CLS.italicMark : CLS.boldMark)
      pos = Math.max(to, from + 1)
    } else {
      const to = from + m[0].length
      add(from, to, CLS[r.kind])
      pos = Math.max(to, from + 1)
    }
  }
}

/** Kind of every line of a document. */
export function classify(text: string): LineKind[] {
  return text.split('\n').map((line) => parseLine(line.replace(/\r$/, '')).kind)
}
