// The only code that talks to Orca's document API: sends edits, keeps unsaved typing and merges
// writes made outside the editor (an agent or another program changing the file on disk).

/** Any line break: CRLF, LF or a lone CR, as CodeMirror splits lines. */
export const LINE_BREAK = /\r\n?|\n/

/** The most common line break in `text` (CRLF wins ties), or null when it has none. */
export function dominantEol(text: string): '\n' | '\r\n' | '\r' | null {
  let crlf = 0
  let lf = 0
  let cr = 0
  for (const m of text.matchAll(/\r\n?|\n/g)) {
    if (m[0] === '\r\n') crlf++
    else if (m[0] === '\n') lf++
    else cr++
  }
  if (crlf + lf + cr === 0) return null
  if (crlf >= lf && crlf >= cr) return '\r\n'
  return lf >= cr ? '\n' : '\r'
}

type Hunk = { start: number; end: number; lines: string[] }

/** Line hunks turning `base` into `other`: base[start, end) is replaced by `lines`. */
function diff(base: string[], other: string[]): Hunk[] {
  // Trim the common head and tail, then run an LCS over what is left (capped for huge files).
  let head = 0
  while (head < base.length && head < other.length && base[head] === other[head]) head++
  let tail = 0
  while (
    tail < base.length - head &&
    tail < other.length - head &&
    base[base.length - 1 - tail] === other[other.length - 1 - tail]
  )
    tail++
  const a = base.slice(head, base.length - tail)
  const b = other.slice(head, other.length - tail)
  if (a.length === 0 && b.length === 0) return []
  if (a.length * b.length > 4_000_000) return [{ start: head, end: head + a.length, lines: b }]

  const n = a.length
  const m = b.length
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])

  const hunks: Hunk[] = []
  let i = 0
  let j = 0
  let open: Hunk | null = null
  const flush = () => {
    if (open) hunks.push(open)
    open = null
  }
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      flush()
      i++
      j++
    } else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) {
      open ??= { start: head + i, end: head + i, lines: [] }
      open.lines.push(b[j++])
    } else {
      open ??= { start: head + i, end: head + i, lines: [] }
      open.end = head + ++i
    }
  }
  flush()
  return hunks
}

/**
 * Three-way merge by lines. Changes that touch different lines both apply; where both sides
 * changed the same lines differently, the outside version comes first, then yours, so nothing
 * typed is lost.
 */
export function mergeText(base: string, outside: string, mine: string): string {
  if (mine === base) return outside
  if (outside === base || outside === mine) return mine
  const eol = dominantEol(outside) ?? dominantEol(mine) ?? dominantEol(base) ?? '\n'
  const split = (s: string) => s.split(LINE_BREAK)
  const b = split(base)
  const theirs = diff(b, split(outside)).map((h) => ({ ...h, side: 0 }))
  const ours = diff(b, split(mine)).map((h) => ({ ...h, side: 1 }))
  // Pure insertions sort before a change that starts on the same line, so they are written first.
  const isInsert = (h: Hunk) => h.start === h.end
  const all = [...theirs, ...ours].sort(
    (x, y) => x.start - y.start || Number(isInsert(y)) - Number(isInsert(x)) || x.side - y.side
  )
  /** Two hunks conflict when they change the same base lines, when both insert at the same
   *  point, or when one inserts strictly inside the lines the other changes. An insertion right
   *  before (or after) a changed range does not conflict with it. */
  const conflicts = (a: Hunk, b: Hunk) => {
    if (isInsert(a) && isInsert(b)) return a.start === b.start
    if (isInsert(a)) return b.start < a.start && a.start < b.end
    if (isInsert(b)) return a.start < b.start && b.start < a.end
    return a.start < b.end && b.start < a.end
  }

  const out: string[] = []
  let pos = 0
  let k = 0
  while (k < all.length) {
    // Gather every hunk that conflicts with one already in the group.
    let start = all[k].start
    let end = all[k].end
    const group = [all[k++]]
    while (k < all.length && group.some((g) => conflicts(g, all[k]))) {
      end = Math.max(end, all[k].end)
      group.push(all[k++])
    }
    start = Math.min(...group.map((g) => g.start))
    out.push(...b.slice(pos, start))
    const sides = [0, 1].map((side) => {
      const hs = group.filter((g) => g.side === side)
      if (hs.length === 0) return null
      // This side's version of base[start, end).
      const lines: string[] = []
      let p = start
      for (const h of hs) {
        lines.push(...b.slice(p, h.start), ...h.lines)
        p = h.end
      }
      lines.push(...b.slice(p, end))
      return lines
    })
    const [o, m] = sides
    if (o && m) {
      out.push(...o)
      if (o.join('\n') !== m.join('\n')) out.push(...m)
    } else out.push(...(o ?? m)!)
    pos = end
  }
  out.push(...b.slice(pos))
  return out.join(eol)
}

export function start() {
  const document = orca.document
  if (!document) {
    throw new Error('this file runs as a custom editor')
  }
  return document.session<string>({ merge: mergeText, debounceMs: 250 })
}
