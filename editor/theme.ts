// Layout and editor chrome. The PlainTasks colours themselves come from editor/themes.ts, which is
// generated from the upstream colour schemes (https://github.com/aziz/PlainTasks, MIT, Copyright
// 2012-2013 Allen Bargi) and sets the --pt-* variables used here for the chosen scheme. The todo
// canvas deliberately ignores Orca's theme colours, as PlainTasks ignores Sublime's colour scheme;
// only the font follows Orca.

import { THEME_CSS } from './themes.ts'

const LAYOUT = String.raw`
:root {
  --pt-font: ui-monospace, Menlo, Monaco, Consolas, monospace;
  --pt-size: 13px;
  --pt-line: 1.3;
  --pt-chrome: color-mix(in srgb, var(--pt-bg) 90%, var(--pt-ink));
  --pt-chrome-border: color-mix(in srgb, var(--pt-bg) 85%, var(--pt-ink));
  --pt-chrome-text: color-mix(in srgb, var(--pt-ink) 65%, var(--pt-bg));
}
html, body { margin: 0; height: 100%; background: var(--pt-bg); }
body { display: flex; flex-direction: column; overflow: hidden; }
#editor { flex: 1 1 auto; min-height: 0; }

/* "body .cm-editor" outranks CodeMirror's own base theme (".ͼ2 .cm-…"). */
body .cm-editor { height: 100%; background: var(--pt-bg); color: var(--pt-fg); font-size: var(--pt-size); }
body .cm-editor.cm-focused { outline: none; }
body .cm-editor .cm-scroller { font-family: var(--pt-font); line-height: var(--pt-line); }
body .cm-editor .cm-content { padding: 6px 0 40vh; caret-color: var(--pt-caret); }
body .cm-editor .cm-line { padding: 0 12px 0 2px; }
body .cm-editor .cm-cursor, body .cm-editor .cm-dropCursor { border-left: 1.5px solid var(--pt-caret); }
body .cm-editor .cm-activeLine { background-color: var(--pt-line-highlight); }
body .cm-editor .cm-selectionBackground,
body .cm-editor.cm-focused .cm-selectionBackground,
body .cm-editor .cm-content ::selection { background: var(--pt-selection); }
body .cm-editor .cm-selectionMatch { background: color-mix(in srgb, var(--pt-ink) 7%, transparent); }
body .cm-editor .cm-specialChar, body .cm-editor .cm-trailingSpace { color: var(--pt-invisibles); }

/* gutter: no line numbers, fold buttons only (Sublime: line_numbers false, fold_buttons true) */
body .cm-editor .cm-gutters { background: var(--pt-bg); border: none; color: var(--pt-chrome-text); }
body .cm-editor .cm-foldGutter .cm-gutterElement { padding: 0 2px 0 6px; cursor: pointer; font-size: 0.85em; }
body .cm-editor .cm-foldGutter .cm-gutterElement span { opacity: 0.75; }
body .cm-editor .cm-foldGutter .cm-gutterElement:hover span { opacity: 1; color: var(--pt-ink); }
body .cm-editor .cm-foldPlaceholder {
  background: color-mix(in srgb, var(--pt-ink) 8%, transparent); border: none;
  color: var(--pt-chrome-text); padding: 0 4px; margin: 0 2px; border-radius: 3px;
}
body .cm-editor .cm-activeLineGutter { background: transparent; }
body .cm-editor .cm-panels { background: var(--pt-chrome); color: var(--pt-ink); border-color: var(--pt-chrome-border); }
body .cm-editor .cm-panel.cm-search { font: 12px var(--pt-font); padding: 4px 8px; }
body .cm-editor .cm-panel.cm-search input,
body .cm-editor .cm-panel.cm-search button {
  font: inherit; color: var(--pt-ink); background: color-mix(in srgb, var(--pt-bg) 70%, transparent);
  border: 1px solid var(--pt-chrome-border); border-radius: 3px; padding: 1px 6px; margin: 2px 4px 2px 0;
}
body .cm-editor .cm-panel.cm-search input.cm-textfield { width: 16em; }
body .cm-editor .cm-panel.cm-search button:hover { background: var(--pt-bg); }
body .cm-editor .cm-panel.cm-search label { font-size: 11px; color: var(--pt-chrome-text); margin-right: 6px; }
body .cm-editor .cm-panel.cm-search button[name=close] {
  background: transparent; border: none; color: var(--pt-chrome-text); font-size: 16px; padding: 0 4px;
}
body .cm-editor .cm-searchMatch { background: #EADD4E99; outline: 1px solid color-mix(in srgb, var(--pt-ink) 15%, transparent); }
body .cm-editor .cm-searchMatch-selected { background: #FF7F0066; }

/* Project header: keyword.control.header.todo. The scope includes the line break, so Sublime
   paints its background across the whole line: a band. */
.pt-project-line { background-image: linear-gradient(var(--pt-band), var(--pt-band)); }
.pt-header-text { text-decoration-thickness: 1px; text-underline-offset: 3px; }

/* Hover menu on a bullet, like PlainTasks' popup: the page colour lightened, coloured actions. */
body .cm-editor .cm-tooltip.cm-tooltip-hover {
  background: color-mix(in srgb, var(--pt-bg) 75%, #ffffff); color: var(--pt-ink);
  border: 1px solid var(--pt-chrome-border); border-radius: 4px; padding: 4px 2px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
}
html.pt-dark body .cm-editor .cm-tooltip.cm-tooltip-hover { background: color-mix(in srgb, var(--pt-bg) 85%, #ffffff); }
.pt-hover { display: flex; flex-direction: column; font: var(--pt-size) var(--pt-font); }
.pt-hover-item {
  all: unset; display: flex; align-items: baseline; gap: 0.6em; padding: 0.3em 0.8em;
  cursor: pointer; border-radius: 3px; white-space: nowrap;
}
.pt-hover-item:hover { background: color-mix(in srgb, var(--pt-ink) 8%, transparent); }
.pt-hover-icon { font-weight: bold; font-size: 1.15em; width: 1.2em; text-align: center; }
.pt-hover-done { color: #00723e; }
.pt-hover-cancel { color: #b60101; }
.pt-hover-archive { color: #2a5d9f; }
html.pt-dark .pt-hover-done { color: #4caf73; }
html.pt-dark .pt-hover-cancel { color: #e5534b; }
html.pt-dark .pt-hover-archive { color: #6aa0e0; }

/* Stats bar, in place of Sublime's status bar text */
#footer {
  flex: 0 0 auto; display: flex; gap: 16px; align-items: center; justify-content: space-between;
  padding: 3px 12px; min-height: 18px; white-space: nowrap; overflow: hidden;
  font: 12px/18px var(--pt-font); color: var(--pt-chrome-text); background: var(--pt-chrome);
  border-top: 1px solid var(--pt-chrome-border); user-select: text;
}
#footer .message { color: var(--pt-chrome-text); overflow: hidden; text-overflow: ellipsis; }
#footer .message.alert { color: #d22; }
`

export const CSS = LAYOUT + THEME_CSS
