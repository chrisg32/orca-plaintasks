// PlainTasks' default "tasks.hidden-tmTheme" (the yellow notebook look), as CSS.
// Colours are copied verbatim from upstream (https://github.com/aziz/PlainTasks, MIT,
// Copyright 2012-2013 Allen Bargi). The todo canvas deliberately ignores Orca's theme colours,
// like PlainTasks ignores Sublime's colour scheme; only the font follows Orca.

export const CSS = String.raw`
:root {
  --pt-font: ui-monospace, Menlo, Monaco, Consolas, monospace;
  --pt-size: 13px;
  --pt-line: 1.6;
  color-scheme: light;
}
html, body { margin: 0; height: 100%; background: #efe9b7; }
body { display: flex; flex-direction: column; overflow: hidden; }
#editor { flex: 1 1 auto; min-height: 0; }

/* "body .cm-editor" outranks CodeMirror's own base theme (".ͼ2 .cm-…"). */
body .cm-editor { height: 100%; background: #efe9b7; color: #00000050; font-size: var(--pt-size); }
body .cm-editor.cm-focused { outline: none; }
body .cm-editor .cm-scroller { font-family: var(--pt-font); line-height: var(--pt-line); }
body .cm-editor .cm-content { padding: 6px 0 40vh; caret-color: #000000; }
body .cm-editor .cm-line { padding: 0 12px 0 2px; }
body .cm-editor .cm-cursor, body .cm-editor .cm-dropCursor { border-left: 1.5px solid #000000; }
body .cm-editor .cm-activeLine { background-color: #F7DC8688; }
body .cm-editor .cm-selectionBackground,
body .cm-editor.cm-focused .cm-selectionBackground,
body .cm-editor .cm-content ::selection { background: #00000029; }
body .cm-editor .cm-selectionMatch { background: #0000000f; }
body .cm-editor .cm-specialChar, body .cm-editor .cm-trailingSpace { color: #00000040; }

/* gutter: no line numbers, fold buttons only (Sublime: line_numbers false, fold_buttons true) */
body .cm-editor .cm-gutters { background: #efe9b7; border: none; color: #00000050; }
body .cm-editor .cm-foldGutter .cm-gutterElement { padding: 0 2px 0 6px; cursor: pointer; font-size: 0.85em; }
body .cm-editor .cm-foldGutter .cm-gutterElement span { opacity: 0.75; }
body .cm-editor .cm-foldGutter .cm-gutterElement:hover span { opacity: 1; color: #000000; }
body .cm-editor .cm-foldPlaceholder { background: #00000014; border: none; color: #00000080; padding: 0 4px; margin: 0 2px; border-radius: 3px; }
body .cm-editor .cm-activeLineGutter { background: transparent; }
body .cm-editor .cm-panels { background: #e4dda6; color: #000000; border-color: #0000001a; }
body .cm-editor .cm-panel.cm-search { font: 12px var(--pt-font); padding: 4px 8px; }
body .cm-editor .cm-panel.cm-search input,
body .cm-editor .cm-panel.cm-search button {
  font: inherit; color: #000000; background: #f5f0c8; border: 1px solid #00000033;
  border-radius: 3px; padding: 1px 6px; margin: 2px 4px 2px 0;
}
body .cm-editor .cm-panel.cm-search input.cm-textfield { width: 16em; }
body .cm-editor .cm-panel.cm-search button:hover { background: #fffbe0; }
body .cm-editor .cm-panel.cm-search label { font-size: 11px; color: #00000099; margin-right: 6px; }
body .cm-editor .cm-panel.cm-search button[name=close] {
  background: transparent; border: none; color: #00000080; font-size: 16px; padding: 0 4px;
}
body .cm-editor .cm-searchMatch { background: #EADD4E99; outline: 1px solid #00000022; }
body .cm-editor .cm-searchMatch-selected { background: #FF7F0066; }

/* Project header: keyword.control.header.todo. The scope includes the line break, so Sublime
   paints its background across the whole line: a band. */
.pt-project-line { background-image: linear-gradient(#00000010, #00000010); }
.pt-header { color: #bc644a; font-weight: bold; }
.pt-header-text { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }

/* meta.item.todo.completed gets the "meta" rule (italic, default foreground) */
.pt-done-item { font-style: italic; }
.pt-done-bullet { color: #00723e; font-weight: bold; font-style: normal; }
.pt-done-text { color: #00000090; font-style: italic; }
.pt-done-meta { color: #00000050; font-style: normal; }

.pt-cancel-item { color: #68654F; font-style: italic; }
.pt-cancel-bullet { color: #b60101; font-style: normal; }
.pt-cancel-meta { color: #00000050; font-style: normal; }

.pt-pending { color: #000000; font-style: italic; }
.pt-pending-bullet { color: #00000066; font-style: normal; }

.pt-note { color: #858266; }

/* meta.punctuation.(archive|separator).todo also get the theme's "meta" rule: italic */
.pt-archive, .pt-separator { color: #00000044; font-style: italic; }

.pt-italic { font-style: italic; }
.pt-italic-mark { color: #ded9a6; }
.pt-bold { font-weight: bold; }
.pt-bold-mark { color: #ded9a6; font-weight: normal; }

.pt-url { color: #003e7290; font-weight: bold; }
/* meta.tag.todo: bold, not italic (its rule replaces the item's font style) */
.pt-tag { color: #A02E2B99; font-weight: bold; font-style: normal; }
.pt-today, .pt-high, .pt-low, .pt-critical { font-weight: bold; font-style: normal; }
.pt-today { color: #000000; background: #EADD4E; }
.pt-high { color: #000000; background: #FF7F00; }
.pt-low { color: #ffffff; background: #222222; }
.pt-critical { color: #000000; background: #FF0000; }

/* Stats bar, in place of Sublime's status bar text */
#footer {
  flex: 0 0 auto; display: flex; gap: 16px; align-items: center; justify-content: space-between;
  padding: 3px 12px; min-height: 18px; white-space: nowrap; overflow: hidden;
  font: 12px/18px var(--pt-font); color: #00000099; background: #e4dda6;
  border-top: 1px solid #0000001a; user-select: text;
}
#footer .message { color: #00000099; overflow: hidden; text-overflow: ellipsis; }
#footer .message.alert { color: #b60101; }
`
