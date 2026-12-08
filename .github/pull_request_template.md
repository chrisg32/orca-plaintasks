## What this changes

<!-- What it does and why. Link the issue it fixes, e.g. "Fixes #12". -->

## Checks

- [ ] `orca plugin test .` passes
- [ ] `npx tsc -p .` is clean
- [ ] `orca plugin validate .` and `orca plugin check .` report no issues
- [ ] Tried in Orca (`orca plugin dev watch .`); screenshot attached if it changes how todo files look
- [ ] If it changes behaviour that PlainTasks also has, it still matches PlainTasks, or the README says why it differs
- [ ] Regenerated files are rebuilt, not hand-edited (`vendor/codemirror.js`, `editor/themes.ts`, `icon.png`)
