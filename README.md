# PlainTasks for Orca

An [Orca](https://orca.dev) editor for plain-text todo lists, made as a drop-in replacement for
the Sublime Text package [PlainTasks](https://github.com/aziz/PlainTasks). It is an unofficial
port, not made or endorsed by the PlainTasks authors. It opens `.todo`,
`.todolist`, `.tasks` and `.taskpaper` files and files named `TODO`. They look like PlainTasks'
default yellow theme, and the PlainTasks shortcuts work on them.

![The PlainTasks tutorial in Orca](docs/screenshots/tutorial.png)

## Features

- **The PlainTasks look.** Projects (lines ending in `:`) get a band and an underline. Pending
  `☐` tasks are black italic, done `✔` tasks green and cancelled `✘` tasks red. Notes are grey.
  `@today`, `@high`, `@low` and `@critical` show as coloured chips, and other `@tags` are bold red.
  `_italic_`, `**bold**`, `<links>`, `--- ✄ ---` separators and the archive line are drawn too. The
  grammar and colours are ported from PlainTasks itself, so files read the same as in Sublime.
- **Stats bar** at the bottom: `4/10 done (40%) ■■■■□□□□□□ Last task @done (26-12-08 14:05)`.
- **Commands** with PlainTasks' shortcuts (below): new task, done, cancelled, archive, open link,
  Tab snippets and moving lines.
- **Hover menu** on a task's bullet, as in PlainTasks: toggle complete, toggle cancel, and archive
  just that task.
- **Folding** by indentation, from the triangles in the gutter.
- **New Todo List** in Orca's + menu and command palette: a new `.todo` file that opens in PlainTasks.
- **Works with agents.** Orca saves and reloads the file. If an agent changes the file while you
  have unsaved edits, both sets of changes are kept.

| Before | After Cmd+D on two tasks, then Cmd+Shift+A |
| --- | --- |
| ![Before](docs/screenshots/showcase-before.png) | ![After](docs/screenshots/showcase-after.png) |

## Shortcuts

| macOS | Windows / Linux | Does |
| --- | --- | --- |
| ⌘ Enter | Ctrl+Enter | Toggle task: turns the line into a task, or a task line back into plain text (see below) |
| ⌘ I | Ctrl+I | New task: after a task, under a project (indented), or turns the current line into a task |
| ⌘ Shift Enter | Ctrl+Shift+Enter | New task with `@created(date)` |
| ⌘ D | Ctrl+D | Toggle done: adds `@done (date)`, and `@lasted(…)` when the task has `@started`; on a project, `@total(…)` of the times below it |
| Ctrl C | Alt+C | Toggle cancelled: adds `@cancelled (date)`, and `@wasted(…)` when the task has `@started` |
| ⌘ Shift A | Ctrl+Shift+A | Archive done and cancelled tasks, with their notes, under `Archive:` with `@project(Parent / Sub)`, newest first |
| ⌘ Shift U | Ctrl+Shift+U | Open the link under the cursor (`<https://…>` or a bare `www.…` / `https://…` link) |
| ⌘ Ctrl ↑ / ↓ | Ctrl+Shift+↑ / ↓ | Move the line up or down |
| Tab | Tab | Snippets: `c` `h` `l` `t` become `@critical` `@high` `@low` `@today`; `s` `tg` `cr` become `@started` `@toggle` `@created`, and Tab again adds the date; `d` becomes `@due( )`; `--` at the start of a line becomes a separator. Otherwise Tab adds two spaces |
| `*` or `_` with text selected | same | Wraps the selection, for bold or italic |
| ⌘ Z, ⌘ F, ⌘ S | Ctrl+Z, Ctrl+F, Ctrl+S | Undo, find, and Orca's save |

Dates use PlainTasks' default format, `(yy-mm-dd HH:MM)`.

**One deliberate difference:** in PlainTasks, ⌘ Enter on a task line adds a new task after it. Here
⌘ Enter on a task line turns it back into plain text (the bullet goes; indent, text and tags
stay), so ⌘ Enter toggles a line between task and text. On any other line it behaves as in
PlainTasks. ⌘ I keeps PlainTasks' behaviour everywhere, so it is the key for "add a task after this
one".

## Settings

Orca's Settings → Plugins → PlainTasks for Orca has PlainTasks' own settings. Changes apply at
once to open todo tabs.

| Setting | Default | What it does |
| --- | --- | --- |
| Colour scheme | PlainTasks (yellow) | PlainTasks' eight schemes: yellow, Dark, Gray, Eighties, Eighties Dark, Monokai, Solarized Light, Solarized Dark |
| Open / done / cancelled bullet | `☐` `✔` `✘` | The bullets new and marked tasks get. Every PlainTasks bullet is still read as a task |
| ⌘Enter toggles a line between task and text | on | Off: ⌘Enter adds a task after the current one, as in PlainTasks |
| Stats bar format | `$n/$a done ($percent%) $progress Last task @done $last` | Also `$o` pending, `$d` done, `$c` cancelled |
| Leave archived tasks out of the stats | off | Count only tasks above the archive |
| Show the progress bar in the stats | on | The `■■□□` bar for `$progress` |
| Archive project name | `Archive:` | The project ⌘⇧A moves tasks under |
| Newest archived tasks on top | on | Off: oldest first |
| Add @project(...) after archived tasks | on | Off: `✔ Project: task` |
| Date format | `(%y-%m-%d %H:%M)` | Python strftime directives `%Y %y %m %d %H %I %M %S %p %b %B %a %A %j`. Keep the parentheses so `@lasted`, the archive sort and `$last` can read dates back. The archive is sorted only by a year-month-day format, as in PlainTasks |
| Add @done and @cancelled tags | on | Off: only the date is added |
| Show @lasted and @wasted as decimal hours | off | `2.50` instead of `2:30` |
| TaskPaper compatible | off | `-` for every bullet, a tab before tasks, `@done(date)` with no space |

![The eight colour schemes](docs/screenshots/colour-schemes.png)

The schemes keep PlainTasks' colours exactly, including its quirks: links use the same dark blue
in every scheme, which is hard to read on the dark ones.

## Install

[**Open in Orca**](https://orca.dev/plugins/chrisg32.plaintasks?catalog=community), or in Orca open
Settings → Plugins and search for **PlainTasks for Orca**.

Orca asks you to approve it: it runs its own editor in a sandboxed frame and asks only to read and
change its own settings. Todo files then open in PlainTasks. The **Source** toggle on the tab
switches to Orca's normal text editor. The editor needs the Orca desktop app; browser clients open
the file as plain text.

To run it from a clone instead (for development), see [CONTRIBUTING.md](CONTRIBUTING.md).

## Known limitations

Compared with PlainTasks in Sublime Text, this plugin does not have:

- **File links** (`.\file\`, `[[path]]`, `[](path)`, `Ctrl+O`). An Orca editor never learns the
  path of the file it shows, so it cannot resolve them.
- **Non-web links.** Orca opens only `http`, `https` and `mailto` links, so `<skype:nickname>` and
  similar show a message instead.
- **Org-mode archive** (`⌘ Shift O`, writing `name_archive.todo`). An editor cannot write other
  files.
- **Go to tag** (`⌘ Shift R`): not built yet. Orca keeps that chord to reload its window.
- **Filter by tags** and **fold to due tasks**, the PlainTasks fold commands.
- **`@due` features**: short-date expansion (`@due(+2w)`), past-due and due-soon highlighting,
  and sorting by due date and priority (`F5` / `F7`).
- **Archive to file** in the bullet's hover menu (it writes another file).
- **Settings** for features that are not here yet (due dates, past-due highlighting), and
  Sublime's own editor settings (font, tab size, line numbers), which follow Orca instead.
- Spell check, HTML export, and copying the stats to the clipboard.
- **Exotic Unicode.** The grammar matches Sublime's except where JavaScript and Oniguruma disagree
  on what `\w` and whitespace are: a line starting with `Ⅳ`, `²` or `½` before a colon is not a
  project, and a leading U+FEFF (byte-order mark) is treated as whitespace.
- **Mixed line endings.** A file that mixes CRLF and LF is saved with whichever is more common the
  first time you edit it. (A file with one kind keeps it.)

## Development

The editor is plain TypeScript that Orca loads as written; there is no build step for it.

```sh
npm install                 # CodeMirror, TypeScript and esbuild, for development only
orca plugin dev watch .     # load it and reload on save
orca plugin test .          # grammar, command, stats and sync tests
npx tsc -p .                # type-check
orca plugin validate .
```

- `editor/grammar.ts`: the PlainTasks grammar, ported from `PlainTasks.sublime-syntax`
- `editor/commands.ts`: the commands as pure functions over lines, ported from `PlainTasks.py`
- `editor/theme.ts`: the `tasks.hidden-tmTheme` colours
- `editor/main.ts`: the CodeMirror editor, keys and stats bar
- `editor/sync.ts`: syncs the file with Orca, with a line-based three-way merge
- `vendor/codemirror.js`: CodeMirror 6, bundled unminified by `npm run build:vendor`

## License

MIT, see [LICENSE](LICENSE).

### Third-party notices

This plugin copies the grammar, the default colour theme, the command behaviour and the tutorial
file (`examples/Tutorial.todo`) from PlainTasks:

> PlainTasks: https://github.com/aziz/PlainTasks
>
> The MIT License (MIT)
>
> Copyright (c) 2012-2013 Allen Bargi
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software
> and associated documentation files (the "Software"), to deal in the Software without
> restriction, including without limitation the rights to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
> Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or
> substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
> BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
> NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
> DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

`vendor/codemirror.js` bundles [CodeMirror 6](https://codemirror.net) (`@codemirror/*`,
`@lezer/*`, `@marijn/find-cluster-break`, `style-mod`, `w3c-keyname`, `crelt`), MIT licensed, Copyright (C) 2018-2021 by Marijn
Haverbeke and others.
