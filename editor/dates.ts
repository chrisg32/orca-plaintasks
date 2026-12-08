// Python's strftime / strptime for PlainTasks' `date_format` setting (default "(%y-%m-%d %H:%M)").
// Supported directives: %Y %y %m %d %H %I %M %S %p %b %B %a %A %j %%. Names are English, as in the
// C locale. Parsed dates are wall-clock times stored as UTC, because Python subtracts naive
// datetimes: a daylight-saving change between two dates must not add or remove an hour.

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** `date` (local time) formatted with a Python strftime format. */
export function strftime(date: Date, format: string): string {
  return format.replace(/%(.)/g, (whole, d: string) => {
    const h = date.getHours()
    switch (d) {
      case 'Y':
        return String(date.getFullYear())
      case 'y':
        return pad(date.getFullYear() % 100)
      case 'm':
        return pad(date.getMonth() + 1)
      case 'd':
        return pad(date.getDate())
      case 'H':
        return pad(h)
      case 'I':
        return pad(h % 12 || 12)
      case 'M':
        return pad(date.getMinutes())
      case 'S':
        return pad(date.getSeconds())
      case 'p':
        return h < 12 ? 'AM' : 'PM'
      case 'b':
        return MONTHS[date.getMonth()].slice(0, 3)
      case 'B':
        return MONTHS[date.getMonth()]
      case 'a':
        return DAYS[date.getDay()].slice(0, 3)
      case 'A':
        return DAYS[date.getDay()]
      case 'j': {
        const start = new Date(date.getFullYear(), 0, 1)
        const day = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(start.getFullYear(), 0, 1)) / 86400000) + 1
        return pad(day, 3)
      }
      case '%':
        return '%'
      default:
        return whole
    }
  })
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

type Field = 'Y' | 'y' | 'm' | 'd' | 'H' | 'I' | 'M' | 'S' | 'p' | 'b' | 'B' | 'a' | 'A' | 'j'

const PATTERNS: Record<Field, string> = {
  Y: '(\\d{4})',
  y: '(\\d{2})',
  m: '(\\d{1,2})',
  d: '(\\d{1,2})',
  H: '(\\d{1,2})',
  I: '(\\d{1,2})',
  M: '(\\d{1,2})',
  S: '(\\d{1,2})',
  p: '(am|pm)',
  b: `(${MONTHS.map((m) => m.slice(0, 3)).join('|')})`,
  B: `(${MONTHS.join('|')})`,
  a: `(${DAYS.map((d) => d.slice(0, 3)).join('|')})`,
  A: `(${DAYS.join('|')})`,
  j: '(\\d{1,3})'
}

const compiled = new Map<string, { re: RegExp; fields: Field[] }>()

function compile(format: string) {
  let c = compiled.get(format)
  if (c) return c
  const fields: Field[] = []
  let source = ''
  for (let i = 0; i < format.length; i++) {
    const ch = format[i]
    if (ch === '%' && i + 1 < format.length) {
      const d = format[++i]
      if (d === '%') source += '%'
      else if (d in PATTERNS) {
        fields.push(d as Field)
        source += PATTERNS[d as Field]
      } else source += escape('%' + d)
    } else if (/\s/.test(ch)) {
      // Python: whitespace in the format matches any run of whitespace.
      while (i + 1 < format.length && /\s/.test(format[i + 1])) i++
      source += '\\s+'
    } else source += escape(ch)
  }
  c = { re: new RegExp(`^${source}$`, 'i'), fields }
  compiled.set(format, c)
  return c
}

/** Python's datetime.strptime(text, format), or null where it would raise ValueError. */
export function strptime(text: string, format: string): Date | null {
  const { re, fields } = compile(format)
  const m = re.exec(text)
  if (!m) return null
  let year = 1900
  let month = 1
  let day = 1
  let hour = 0
  let minute = 0
  let second = 0
  let pm: boolean | null = null
  let hour12: number | null = null
  let yday: number | null = null
  const lower = (list: string[]) => list.map((x) => x.toLowerCase())
  fields.forEach((f, i) => {
    const v = m[i + 1]
    switch (f) {
      case 'Y':
        year = Number(v)
        break
      case 'y': {
        // POSIX: 69-99 are the 1900s, 00-68 the 2000s
        const y = Number(v)
        year = y < 69 ? 2000 + y : 1900 + y
        break
      }
      case 'm':
        month = Number(v)
        break
      case 'd':
        day = Number(v)
        break
      case 'H':
        hour = Number(v)
        break
      case 'I':
        hour12 = Number(v)
        break
      case 'M':
        minute = Number(v)
        break
      case 'S':
        second = Number(v)
        break
      case 'p':
        pm = v.toLowerCase() === 'pm'
        break
      case 'b':
        month = lower(MONTHS.map((x) => x.slice(0, 3))).indexOf(v.toLowerCase()) + 1
        break
      case 'B':
        month = lower(MONTHS).indexOf(v.toLowerCase()) + 1
        break
      case 'j':
        yday = Number(v)
        break
    }
  })
  if (hour12 !== null) {
    if (hour12 < 1 || hour12 > 12) return null
    hour = (hour12 % 12) + (pm ? 12 : 0)
  }
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 61) return null
  if (yday !== null) {
    if (yday < 1 || yday > 366) return null
    const date = new Date(Date.UTC(year, 0, yday, hour, minute, second))
    return date.getUTCFullYear() === year ? date : null
  }
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, Math.min(second, 59)))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}
