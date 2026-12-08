// PlainTasks for Orca: a CodeMirror 6 editor that draws todo files the way the Sublime Text
// PlainTasks package does and runs its commands.

import {
  Decoration,
  EditorSelection,
  EditorState,
  EditorView,
  Prec,
  Transaction,
  ViewPlugin,
  codeFolding,
  defaultKeymap,
  drawSelection,
  foldGutter,
  foldKeymap,
  foldService,
  highlightActiveLine,
  highlightSelectionMatches,
  highlightSpecialChars,
  history,
  historyKeymap,
  hoverTooltip,
  indentLess,
  indentMore,
  indentUnit,
  keymap,
  moveLineDown,
  moveLineUp,
  search,
  searchKeymap,
  type DecorationSet,
  type EditorStateConfig,
  type KeyBinding,
  type Range,
  type ViewUpdate
} from '../vendor/codemirror.js'
import * as cmd from './commands.ts'
import { parseLine } from './grammar.ts'
import { LINE_BREAK, dominantEol, start } from './sync.ts'
import { DEFAULT_SETTINGS, readSettings, toOptions, type PlainTasksSettings } from './settings.ts'
import { CSS } from './theme.ts'
import { THEMES } from './themes.ts'

// ---- page ---------------------------------------------------------------------------------------

const style = document.createElement('style')
style.textContent = CSS
document.head.append(style)
const host = document.createElement('div')
host.id = 'editor'
const footer = document.createElement('div')
footer.id = 'footer'
const statsEl = document.createElement('span')
statsEl.className = 'stats'
const messageEl = document.createElement('span')
messageEl.className = 'message'
footer.append(statsEl, messageEl)
document.body.append(host, footer)

// ---- settings -----------------------------------------------------------------------------------

let settings: PlainTasksSettings = DEFAULT_SETTINGS
let opts = toOptions(settings)

function applySettings(next: PlainTasksSettings) {
  settings = next
  opts = toOptions(next)
  const theme = THEMES.find((t) => t.id === next.colorScheme) ?? THEMES[0]
  document.documentElement.dataset.ptTheme = theme.id
  document.documentElement.classList.toggle('pt-dark', theme.dark)
}
applySettings(DEFAULT_SETTINGS)

/** Reads the settings Orca stores for the plugin; an older Orca or a missing grant keeps the defaults. */
async function loadSettings(): Promise<void> {
  try {
    applySettings(readSettings((await orca.settings.get()) as Record<string, unknown>))
  } catch {
    applySettings(DEFAULT_SETTINGS)
  }
}

// ---- highlighting -------------------------------------------------------------------------------

const marks = new Map<string, Decoration>()
const INLINE = new Set(['italic', 'italic-mark', 'bold', 'bold-mark', 'url'])
const mark = (cls: string) => {
  let d = marks.get(cls)
  if (!d) {
    const classes = cls.split(' ').map((c) => 'pt-' + c).join(' ')
    marks.set(cls, (d = Decoration.mark({ class: classes })))
  }
  return d
}
const projectLine = Decoration.line({ class: 'pt-project-line' })

function decorate(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos)
      const info = parseLine(line.text)
      if (info.kind === 'project') {
        ranges.push(projectLine.range(line.from))
        // The underline starts at the text, not at the indent.
        const a = line.text.length - line.text.trimStart().length
        const b = line.text.trimEnd().length
        if (b > a) ranges.push(mark('header-text').range(line.from + a, line.from + b))
      }
      // Bold, italic and URLs are coloured by the line they sit in (a note or a pending task).
      const ctx = info.kind === 'note' || info.kind === 'pending' ? ` in-${info.kind}` : ''
      for (const s of info.spans) {
        const cls = INLINE.has(s.cls) ? s.cls + ctx : s.cls
        ranges.push(mark(cls).range(line.from + s.from, line.from + s.to))
      }
      pos = line.to + 1
    }
  }
  return Decoration.set(ranges, true)
}

const highlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = decorate(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged) this.decorations = decorate(u.view)
    }
  },
  { decorations: (v) => v.decorations }
)

// ---- folding by indentation (Sublime's fold buttons) --------------------------------------------

const indentOf = (text: string) => {
  let n = 0
  for (const c of text) {
    if (c === ' ') n++
    else if (c === '\t') n += 2
    else break
  }
  return n
}

const indentFold = foldService.of((state, lineStart) => {
  const line = state.doc.lineAt(lineStart)
  if (!line.text.trim()) return null
  const base = indentOf(line.text)
  let end = -1
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const next = state.doc.line(n)
    if (!next.text.trim()) continue
    if (indentOf(next.text) <= base) break
    end = next.to
  }
  return end > line.to ? { from: line.to, to: end } : null
})

// ---- footer: stats and status messages ----------------------------------------------------------

let statsTimer: ReturnType<typeof setTimeout> | undefined
function refreshStats(state: EditorState) {
  clearTimeout(statsTimer)
  statsTimer = setTimeout(() => {
    statsEl.textContent = cmd.stats(state.doc.toJSON(), opts)
  }, 80)
}

let messageTimer: ReturnType<typeof setTimeout> | undefined
function status(text: string, alert = false) {
  clearTimeout(messageTimer)
  messageEl.textContent = text
  messageEl.classList.toggle('alert', alert)
  messageTimer = setTimeout(() => (messageEl.textContent = ''), 5000)
}

// ---- running commands ---------------------------------------------------------------------------

const toPos = (state: EditorState, offset: number): cmd.Pos => {
  const line = state.doc.lineAt(offset)
  return { line: line.number - 1, ch: offset - line.from }
}

function selections(state: EditorState): cmd.Sel[] {
  return state.selection.ranges.map((r) => ({
    anchor: toPos(state, r.anchor),
    head: toPos(state, r.head)
  }))
}

/**
 * The change that turns the document into `after` (an array of lines), touching only the lines
 * that differ. Whole lines are replaced, so line breaks (LF or CRLF) stay right.
 */
function lineChange(state: EditorState, after: string[]) {
  const before = state.doc.toJSON()
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head++
  let tail = 0
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail++
  const oldEnd = before.length - tail // old lines [head, oldEnd) become new lines [head, newEnd)
  const middle = after.slice(head, after.length - tail)
  const lb = state.lineBreak
  const { doc } = state
  if (head === oldEnd && middle.length === 0) return []
  if (head < oldEnd && middle.length > 0) {
    return [{ from: doc.line(head + 1).from, to: doc.line(oldEnd).to, insert: middle.join(lb) }]
  }
  if (head === oldEnd) {
    // Insert lines before old line `head`, or after the last line.
    return head < before.length
      ? [{ from: doc.line(head + 1).from, insert: middle.join(lb) + lb }]
      : [{ from: doc.length, insert: lb + middle.join(lb) }]
  }
  // Delete old lines [head, oldEnd) with their line breaks.
  if (oldEnd < before.length) return [{ from: doc.line(head + 1).from, to: doc.line(oldEnd + 1).from }]
  if (head > 0) return [{ from: doc.line(head).to, to: doc.length }]
  return [{ from: 0, to: doc.length }]
}

/** Applies a command result as one undoable edit. */
function apply(view: EditorView, result: cmd.Result) {
  const after = result.lines
  // Selection offsets in the new document (a line break counts as one position).
  const starts: number[] = []
  let off = 0
  for (const l of after) {
    starts.push(off)
    off += l.length + 1
  }
  const at = (p: cmd.Pos) => starts[p.line] + Math.min(p.ch, after[p.line].length)
  const ranges = result.selection.map((s) => EditorSelection.range(at(s.anchor), at(s.head)))
  view.dispatch({
    changes: lineChange(view.state, after),
    selection: ranges.length ? EditorSelection.create(ranges) : undefined,
    scrollIntoView: true,
    userEvent: 'input.plaintasks'
  })
  if (result.message) status(result.message, true)
}

const run =
  (fn: (lines: string[], sels: cmd.Sel[], now: Date, o: cmd.Options) => cmd.Result) =>
  (view: EditorView): boolean => {
    if (view.state.readOnly) return false
    apply(view, fn(view.state.doc.toJSON(), selections(view.state), new Date(), opts))
    return true
  }

/** Tab: snippets and dates, else Sublime's plain Tab (two spaces, or indent a selection). */
function tab(view: EditorView): boolean {
  const { state } = view
  if (state.readOnly) return false
  if (state.selection.ranges.some((r) => !r.empty)) return indentMore(view)
  const now = new Date()
  const tr = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.head)
    const action = cmd.tabAction(line.text.slice(0, range.head - line.from), now, opts)
    if (!action) {
      return { changes: { from: range.head, insert: '  ' }, range: EditorSelection.cursor(range.head + 2) }
    }
    const from = range.head - action.replace
    return {
      changes: { from, to: range.head, insert: action.insert },
      range: EditorSelection.cursor(from + action.cursor)
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input' }))
  return true
}

async function openUrl(view: EditorView): Promise<void> {
  const { head } = view.state.selection.main
  const line = view.state.doc.lineAt(head)
  const url = cmd.urlAt(line.text, head - line.from)
  if (!url) {
    status('Looks like there is nothing to open')
    return
  }
  if (!/^(https?:|mailto:)/i.test(url)) {
    status(`Orca can only open http, https and mailto links: ${url}`, true)
    return
  }
  try {
    const r = await orca.host.call('shell.openExternal', { url })
    if (!r.opened) status(`Did not open ${url}`)
  } catch (e) {
    status(`Could not open ${url}: ${(e as Error).message}`, true)
  }
}

const isMac = /Mac|iP(hone|ad|od)/.test(navigator.platform)

const plainTasksKeys: KeyBinding[] = [
  // Cmd+Enter toggles task/text (a deliberate change from upstream); Cmd+I is upstream's new task.
  // Cmd+Enter toggles task/text by default (a deliberate change from upstream, see the
  // cmdEnterToggles setting); Cmd+I is always upstream's new task.
  {
    key: 'Mod-Enter',
    run: run((lines, sels, _now, o) =>
      settings.cmdEnterToggles ? cmd.toggleTask(lines, sels, o) : cmd.newTask(lines, sels, o)
    )
  },
  { key: 'Mod-i', run: run((lines, sels, _now, o) => cmd.newTask(lines, sels, o)) },
  { key: 'Mod-Shift-Enter', run: run(cmd.newTaskWithDate) },
  { key: 'Mod-d', run: run(cmd.toggleDone) },
  // Sublime: ctrl+c on macOS, alt+c on Windows and Linux (ctrl+c copies there).
  { mac: 'Ctrl-c', win: 'Alt-c', linux: 'Alt-c', run: run(cmd.toggleCancelled) },
  { key: 'Mod-Shift-a', run: run((lines, sels, _now, o) => cmd.archive(lines, sels, o)) },
  {
    key: 'Mod-Shift-u',
    run: (view) => {
      void openUrl(view)
      return true
    }
  },
  { key: 'Tab', run: tab, shift: indentLess },
  // Sublime's swap_line_up/down: Cmd+Ctrl+Up/Down on macOS, Ctrl+Shift+Up/Down elsewhere.
  { mac: 'Mod-Ctrl-ArrowUp', win: 'Ctrl-Shift-ArrowUp', linux: 'Ctrl-Shift-ArrowUp', run: moveLineUp },
  { mac: 'Mod-Ctrl-ArrowDown', win: 'Ctrl-Shift-ArrowDown', linux: 'Ctrl-Shift-ArrowDown', run: moveLineDown }
]

// ---- hover menu on a task's bullet (PlainTasksHover) ------------------------------------------------

const HOVER_ITEMS: Record<cmd.HoverAction, { icon: string; label: string; cls: string }> = {
  complete: { icon: '✔', label: 'Toggle complete', cls: 'pt-hover-done' },
  cancel: { icon: '✘', label: 'Toggle cancel', cls: 'pt-hover-cancel' },
  archive: { icon: '📚', label: 'Archive', cls: 'pt-hover-archive' }
}

function runHoverAction(view: EditorView, pos: number, action: cmd.HoverAction) {
  // As upstream: put the cursor where the pointer was, then run the command there.
  view.dispatch({ selection: EditorSelection.cursor(pos) })
  const fns = {
    complete: cmd.toggleDone,
    cancel: cmd.toggleCancelled,
    archive: (lines: string[], sels: cmd.Sel[], _now: Date, o: cmd.Options) => cmd.archive(lines, sels, o, true)
  }
  run(fns[action])(view)
  view.focus()
}

const bulletMenu = hoverTooltip(
  (view, pos) => {
    if (view.state.readOnly) return null
    const line = view.state.doc.lineAt(pos)
    const actions = cmd.hoverActions(line.text, pos - line.from)
    if (!actions) return null
    return {
      pos,
      above: false,
      create() {
        const dom = document.createElement('div')
        dom.className = 'pt-hover'
        for (const action of actions) {
          const item = HOVER_ITEMS[action]
          const row = document.createElement('button')
          row.type = 'button'
          row.className = `pt-hover-item ${item.cls}`
          row.innerHTML = '<span class="pt-hover-icon"></span><span class="pt-hover-label"></span>'
          row.querySelector('.pt-hover-icon')!.textContent = item.icon
          row.querySelector('.pt-hover-label')!.textContent = item.label
          // Keep the editor focused: act on click, never take focus on mousedown.
          row.addEventListener('mousedown', (e) => e.preventDefault())
          row.addEventListener('click', () => runHoverAction(view, pos, action))
          dom.append(row)
        }
        return { dom }
      }
    }
  },
  { hideOnChange: true, hoverTime: 200 }
)

/** Typing `*` or `_` with text selected wraps the selection (bold/italic markers). */
const wrapSelection = EditorView.inputHandler.of((view, _from, _to, text) => {
  if ((text !== '*' && text !== '_') || view.state.selection.ranges.every((r) => r.empty)) return false
  view.dispatch(
    view.state.changeByRange((range) =>
      range.empty
        ? { changes: { from: range.from, insert: text }, range: EditorSelection.cursor(range.from + 1) }
        : {
            changes: [
              { from: range.from, insert: text },
              { from: range.to, insert: text }
            ],
            range: EditorSelection.range(range.from + 1, range.to + 1)
          }
    ),
    { userEvent: 'input' }
  )
  return true
})

// ---- typography: follow Orca's editor font --------------------------------------------------------

let liveView: EditorView | undefined

type Typography = { cssFontFamily: string; fontSize: number; lineHeight?: number }
function applyTypography(t: Typography) {
  const root = document.documentElement.style
  if (t.cssFontFamily) root.setProperty('--pt-font', t.cssFontFamily)
  if (t.fontSize) root.setProperty('--pt-size', `${t.fontSize}px`)
  // Orca's editor line height in pixels when the person set one; 0 means automatic, where todo
  // files keep a Sublime-like 1.3.
  root.setProperty('--pt-line', t.lineHeight && t.lineHeight > 0 ? `${t.lineHeight}px` : '1.3')
  // Line heights changed: let CodeMirror measure again so the fold gutter stays aligned.
  liveView?.requestMeasure()
}

async function followTypography() {
  try {
    if (!orca.host.has || !(await orca.host.has('editor.readTypography'))) return
    applyTypography(await orca.host.call('editor.readTypography'))
    orca.on('editor.typography.changed', (t) => applyTypography(t as Typography))
  } catch {
    // Older Orca: keep the built-in monospace font.
  }
}

// ---- start ----------------------------------------------------------------------------------------

const remote = Transaction.remote

/**
 * CodeMirror splits lines on CRLF, LF and lone CR alike; the file is written back with its most
 * common line break, so a CRLF file stays CRLF. (A file that mixes them is normalised to the most
 * common one on the first edit.)
 */
let eol: string = '\n'
const serialize = (state: EditorState) => state.doc.toJSON().join(eol)

function stateConfig(text: string, readOnly: boolean): EditorStateConfig {
  return {
    doc: text,
    extensions: [
      EditorState.readOnly.of(readOnly),
      EditorState.tabSize.of(2),
      indentUnit.of('  '),
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightSpecialChars(),
      highlightSelectionMatches(),
      EditorState.allowMultipleSelections.of(true),
      codeFolding(),
      foldGutter({ openText: '▾', closedText: '▸' }),
      indentFold,
      search({ top: true }),
      EditorView.lineWrapping,
      highlighter,
      wrapSelection,
      bulletMenu,
      Prec.highest(keymap.of(plainTasksKeys)),
      keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap]),
      EditorView.updateListener.of((u) => {
        if (!u.docChanged) return
        refreshStats(u.state)
        if (!u.transactions.some((t) => t.annotation(remote))) doc.change(serialize(u.state))
      })
    ]
  }
}

// Font and settings first, so the editor is measured once with its final line heights.
await Promise.all([followTypography(), loadSettings()])
const doc = await start()
eol = dominantEol(doc.value) ?? '\n'
const view = new EditorView({ state: EditorState.create(stateConfig(doc.value, doc.readOnly)), parent: host })
liveView = view
statsEl.textContent = cmd.stats(view.state.doc.toJSON(), opts)
view.focus()

// A change in Orca's Settings applies at once: colours, bullets, formats and the stats bar.
try {
  orca.settings.onDidChange(() => {
    void loadSettings().then(() => {
      refreshStats(view.state)
      view.requestMeasure()
    })
  })
} catch {
  // settings unavailable: keep the defaults
}

// The file changed outside (an agent, git, another editor): replace only what differs so the
// cursor and scroll position stay put.
doc.onReplace((text) => {
  if (text === serialize(view.state)) return
  eol = dominantEol(text) ?? eol
  view.dispatch({
    changes: lineChange(view.state, text.split(LINE_BREAK)),
    annotations: [remote.of(true), Transaction.addToHistory.of(false)]
  })
})
