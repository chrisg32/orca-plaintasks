# Contributing to PlainTasks for Orca

Thanks for helping! Bug reports, PlainTasks features that are missing, and fixes are all welcome.

## The aim

This plugin is a port of the Sublime Text [PlainTasks](https://github.com/aziz/PlainTasks)
package, so it should look and behave like PlainTasks unless there is a reason not to. When a
change touches something PlainTasks also does, check what PlainTasks does (its `PlainTasks.py`,
`PlainTasks.sublime-syntax` and `.hidden-tmTheme` files) and match it. Where this plugin
deliberately differs, the README says so.

## Set up

You need the [Orca](https://orca.dev) desktop app, which includes the `orca` command, and Node.js.

```sh
git clone https://github.com/chrisg32/orca-plaintasks
cd orca-plaintasks
npm install                     # CodeMirror, TypeScript and esbuild, for development only
orca plugin dev watch . --check # load the plugin into Orca and reload it on every save
```

The first `dev watch` asks you to approve the plugin. Open any `.todo` file (try
`examples/Tutorial.todo`) and it opens in the PlainTasks editor.

## Before you open a pull request

```sh
orca plugin test .       # the tests in editor/*.test.ts
npx tsc -p .             # type-check
orca plugin validate .   # the manifest
orca plugin check .      # the editor loads and its files are all there
```

If your change affects how todo files look, attach a screenshot:
`orca plugin shot . --editor examples/Showcase.todo`.

## How the code is laid out

| File | What it is |
| --- | --- |
| `editor/grammar.ts` | The PlainTasks grammar, ported from `PlainTasks.sublime-syntax` |
| `editor/commands.ts` | The commands (new task, done, cancel, archive, stats, Tab) as pure functions over lines |
| `editor/dates.ts` | Python's `strftime` / `strptime`, for the date format setting |
| `editor/settings.ts` | The settings, their defaults, and the options the commands get |
| `editor/main.ts` | The CodeMirror editor: highlighting, keys, the stats bar, settings and sync |
| `editor/sync.ts` | Syncs the file with Orca, with a line-based three-way merge |
| `editor/theme.ts` | Layout and editor chrome |
| `orca-plugin.json` | The manifest: the editor, the + menu entry and the settings |

Most changes to behaviour belong in `commands.ts` or `grammar.ts`, with a test beside them.

## Generated files: rebuild, don't edit

| File | Rebuild with |
| --- | --- |
| `vendor/codemirror.js` | `npm run build:vendor` (after changing the CodeMirror versions in `package.json`) |
| `editor/themes.ts` | `python3 scripts/build-themes.py` (from `themes/upstream/*.hidden-tmTheme`) |
| `icon.png` | `python3 scripts/make-icon.py` |

The bundle is unminified on purpose: the Orca plugin directory refuses obfuscated code. The colour
schemes keep PlainTasks' colours exactly; to change a colour, change the generator, not the output.

## Licence

By contributing you agree that your contribution is released under the MIT licence in
[LICENSE](LICENSE).
