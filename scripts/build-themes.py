"""Builds editor/themes.ts from PlainTasks' colour schemes (themes/upstream/*.hidden-tmTheme).

Run: python3 -I scripts/build-themes.py

Each styled piece of a todo line has a TextMate scope stack (the same scopes
PlainTasks.sublime-syntax assigns). For every theme the script resolves foreground, background and
font style for each stack the way Sublime does: per property, the rule whose selector matches the
deepest scope in the stack wins, then the longer (more specific) selector, then the later rule.
The result is plain CSS, one block per theme, keyed by html[data-pt-theme="<id>"].

The upstream theme files are MIT licensed, Copyright (c) 2012-2013 Allen Bargi.
"""

import plistlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "themes" / "upstream"
OUT = ROOT / "editor" / "themes.ts"

# id, title, upstream file
THEMES = [
    ("default", "PlainTasks (yellow)", "tasks"),
    ("dark", "Dark", "tasks-dark"),
    ("gray", "Gray", "tasks-gray"),
    ("eighties-colored", "Eighties", "tasks-eighties-colored"),
    ("eighties-dark", "Eighties Dark", "tasks-eighties-dark"),
    ("monokai", "Monokai", "tasks-monokai"),
    ("solarized-light", "Solarized Light", "tasks-solarized-light"),
    ("solarized-dark", "Solarized Dark", "tasks-solarized-dark"),
]

T = "text.todo"
DONE = f"{T} meta.item.todo.completed"
CANC = f"{T} meta.item.todo.cancelled"
PEND = f"{T} meta.item.todo.pending"
NOTE = f"{T} notes.todo"

# CSS selector (inside the theme block) -> scope stack, as PlainTasks.sublime-syntax nests them.
PIECES = {
    ".pt-header": f"{T} keyword.control.header.todo",
    ".pt-done-item": DONE,
    ".pt-done-bullet": f"{DONE} punctuation.definition.bullet.completed.todo",
    ".pt-done-text": f"{DONE} comment.line.completed.todo",
    ".pt-done-meta": f"{DONE} meta.tag.todo.completed",
    ".pt-cancel-item": CANC,
    ".pt-cancel-bullet": f"{CANC} punctuation.definition.bullet.cancelled.todo",
    ".pt-cancel-text": f"{CANC} text.cancelled.todo",
    ".pt-cancel-meta": f"{CANC} meta.tag.todo.cancelled",
    ".pt-note": NOTE,
    ".pt-pending": PEND,
    ".pt-pending-bullet": f"{PEND} punctuation.definition.bullet.pending.todo",
    ".pt-archive": f"{T} meta.punctuation.archive.todo",
    ".pt-separator": f"{T} meta.punctuation.separator.todo",
    ".pt-tag": f"{PEND} meta.tag.todo",
    ".pt-today": f"{PEND} string.other.tag.todo.today",
    ".pt-high": f"{PEND} string.other.tag.todo.high",
    ".pt-low": f"{PEND} string.other.tag.todo.low",
    ".pt-critical": f"{PEND} string.other.tag.todo.critical",
}
# Bold, italic and URLs appear in notes and in pending tasks; their colours depend on which.
for ctx, stack in (("note", NOTE), ("pending", PEND)):
    PIECES[f".pt-italic.pt-in-{ctx}"] = f"{stack} todo.italic"
    PIECES[f".pt-italic-mark.pt-in-{ctx}"] = f"{stack} todo.italic punctuation.definition.italic"
    PIECES[f".pt-bold.pt-in-{ctx}"] = f"{stack} todo.bold"
    PIECES[f".pt-bold-mark.pt-in-{ctx}"] = f"{stack} todo.bold punctuation.definition.bold"
    PIECES[f".pt-url.pt-in-{ctx}"] = f"{stack} todo.url"


def atom_matches(part: str, scope: str) -> bool:
    return scope == part or scope.startswith(part + ".")


def score(selector: str, stack: list[str]):
    """Sublime-style match score of one selector against a scope stack, or None."""
    best = None
    for alternative in selector.split(","):
        parts = alternative.split()
        if not parts:
            continue
        depth = -1
        ok = True
        for part in parts:
            # each part must match a scope deeper than the previous part's
            found = next((i for i in range(depth + 1, len(stack)) if atom_matches(part, stack[i])), None)
            if found is None:
                ok = False
                break
            depth = found
        if ok:
            s = (depth, len(parts[-1].split(".")), len(parts))
            best = s if best is None or s > best else best
    return best


def resolve(rules, stack: str):
    atoms = stack.split()
    result = {}
    for prop in ("foreground", "background", "fontStyle"):
        best = None
        for rule in rules:
            if prop not in rule["settings"] or "scope" not in rule:
                continue
            s = score(rule["scope"], atoms)
            if s is not None and (best is None or s >= best[0]):
                best = (s, rule["settings"][prop])
        if best is not None:
            result[prop] = best[1]
    return result


def css_color(value: str) -> str:
    return value.strip()


def luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")[:6]
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def declarations(props, *, underline=True, background=True):
    style = props.get("fontStyle")
    words = (style or "").split() if style is not None else None
    out = []
    if "foreground" in props:
        out.append(f"color: {css_color(props['foreground'])}")
    if background and "background" in props:
        out.append(f"background-color: {css_color(props['background'])}")
    if words is not None:
        out.append(f"font-style: {'italic' if 'italic' in words else 'normal'}")
        out.append(f"font-weight: {'bold' if 'bold' in words else 'normal'}")
        if underline:
            out.append(f"text-decoration: {'underline' if 'underline' in words else 'none'}")
    return out


def build_theme(theme_id: str, title: str, path: Path) -> tuple[str, bool]:
    data = plistlib.loads(path.read_bytes())
    rules = data["settings"]
    globals_ = next((r["settings"] for r in rules if "scope" not in r), {})
    bg = globals_.get("background", "#ffffff")
    dark = luminance(bg) < 0.5
    sel = f'html[data-pt-theme="{theme_id}"]'
    lines = [f"/* {title}: {path.name} */"]
    variables = {
        "--pt-bg": bg,
        "--pt-fg": globals_.get("foreground", "#000000"),
        "--pt-caret": globals_.get("caret", globals_.get("foreground", "#000000")),
        "--pt-selection": globals_.get("selection", "#00000029"),
        "--pt-line-highlight": globals_.get("lineHighlight", "transparent"),
        "--pt-invisibles": globals_.get("invisibles", globals_.get("foreground", "#00000040")),
    }
    header = resolve(rules, PIECES[".pt-header"])
    variables["--pt-band"] = header.get("background", "transparent")
    # Solid ink for the editor's own chrome (stats bar, find panel, fold markers).
    variables["--pt-ink"] = "#ffffff" if dark else "#000000"
    body = "; ".join(f"{k}: {css_color(v)}" for k, v in variables.items())
    lines.append(f"{sel} {{ {body}; color-scheme: {'dark' if dark else 'light'}; }}")
    for css, stack in PIECES.items():
        props = resolve(rules, stack)
        if css == ".pt-header":
            # The header's background is drawn as a full-width band; its underline only under the text.
            decl = declarations(props, underline=False, background=False)
            under = "underline" in (props.get("fontStyle") or "").split()
            lines.append(f"{sel} .pt-header-text {{ text-decoration: {'underline' if under else 'none'}; }}")
        else:
            decl = declarations(props)
        if decl:
            lines.append(f"{sel} {css} {{ {'; '.join(decl)}; }}")
    return "\n".join(lines), dark


def main():
    blocks = []
    meta = []
    for theme_id, title, file in THEMES:
        css, dark = build_theme(theme_id, title, SRC / f"{file}.hidden-tmTheme")
        blocks.append(css)
        meta.append((theme_id, title, dark))
    entries = ",\n".join(
        f"  {{ id: '{i}', title: '{t}', dark: {'true' if d else 'false'} }}" for i, t, d in meta
    )
    ts = f"""// Generated by scripts/build-themes.py from themes/upstream/*.hidden-tmTheme; do not edit.
// PlainTasks colour schemes (https://github.com/aziz/PlainTasks, MIT, Copyright 2012-2013 Allen Bargi).

export type ThemeInfo = {{ id: string; title: string; dark: boolean }}

export const THEMES: ThemeInfo[] = [
{entries}
]

export const THEME_CSS = String.raw`
{chr(10).join(blocks)}
`
"""
    OUT.write_text(ts)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(THEMES)} themes)")


if __name__ == "__main__":
    main()
