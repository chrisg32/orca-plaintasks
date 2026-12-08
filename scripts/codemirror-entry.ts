// The CodeMirror 6 pieces the editor uses, re-exported from one module so esbuild can bundle
// them into vendor/codemirror.js (unminified). Rebuild with `npm run build:vendor`.
export * from '@codemirror/state'
export * from '@codemirror/view'
export {
  history,
  historyKeymap,
  defaultKeymap,
  indentMore,
  indentLess,
  moveLineUp,
  moveLineDown,
  insertNewlineAndIndent
} from '@codemirror/commands'
export {
  foldGutter,
  foldKeymap,
  foldService,
  codeFolding,
  indentUnit,
  unfoldAll
} from '@codemirror/language'
export { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search'
