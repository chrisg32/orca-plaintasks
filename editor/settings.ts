// The plugin's settings (contributes.settings in orca-plugin.json), their defaults, and the options
// the commands use. Defaults are upstream's PlainTasks (OSX).sublime-settings.

export const OPEN_BULLETS = ['☐', '-', '❍', '❑', '■', '□', '▪', '▫', '–', '—', '≡', '→', '›', '[ ]']
export const DONE_BULLETS = ['✔', '+', '✓', '√', '[x]']
export const CANCELLED_BULLETS = ['✘', 'x', '[-]', '❌']

/** What a person can set in Orca's Settings, keyed as in orca-plugin.json. */
export type PlainTasksSettings = {
  colorScheme: string
  openBullet: string
  doneBullet: string
  cancelledBullet: string
  cmdEnterToggles: boolean
  statsFormat: string
  statsIgnoreArchive: boolean
  statsShowProgress: boolean
  archiveName: string
  archiveNewestFirst: boolean
  archiveProjectAfter: boolean
  dateFormat: string
  doneTag: boolean
  decimalMinutes: boolean
  taskpaperCompatible: boolean
}

export const DEFAULT_SETTINGS: PlainTasksSettings = {
  colorScheme: 'default',
  openBullet: '☐',
  doneBullet: '✔',
  cancelledBullet: '✘',
  cmdEnterToggles: true,
  statsFormat: '$n/$a done ($percent%) $progress Last task @done $last',
  statsIgnoreArchive: false,
  statsShowProgress: true,
  archiveName: 'Archive:',
  archiveNewestFirst: true,
  archiveProjectAfter: true,
  dateFormat: '(%y-%m-%d %H:%M)',
  doneTag: true,
  decimalMinutes: false,
  taskpaperCompatible: false
}

/** Settings as Orca returns them, with anything missing or of the wrong type at its default. */
export function readSettings(raw: Record<string, unknown> | null | undefined): PlainTasksSettings {
  const out = { ...DEFAULT_SETTINGS }
  if (!raw) return out
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof PlainTasksSettings)[]) {
    const value = raw[key]
    if (typeof value === typeof DEFAULT_SETTINGS[key]) {
      ;(out as Record<string, unknown>)[key] = value
    }
  }
  // Empty text fields fall back to the defaults rather than producing broken output.
  for (const key of ['statsFormat', 'archiveName', 'dateFormat'] as const) {
    if (!out[key].trim()) out[key] = DEFAULT_SETTINGS[key]
  }
  if (!OPEN_BULLETS.includes(out.openBullet)) out.openBullet = DEFAULT_SETTINGS.openBullet
  if (!DONE_BULLETS.includes(out.doneBullet)) out.doneBullet = DEFAULT_SETTINGS.doneBullet
  if (!CANCELLED_BULLETS.includes(out.cancelledBullet)) out.cancelledBullet = DEFAULT_SETTINGS.cancelledBullet
  return out
}

/** Everything the commands need, after applying TaskPaper compatibility (PlainTasksBase.run). */
export type Options = {
  openBullet: string
  doneBullet: string
  cancelledBullet: string
  /** before_tasks_bullet_margin spaces, or a tab in TaskPaper mode */
  beforeBullet: string
  /** tasks_bullet_space */
  bulletSpace: string
  /** before_date_space: between `@done` and the date */
  beforeDate: string
  doneTag: string
  cancelledTag: string
  dateFormat: string
  decimalMinutes: boolean
  archiveName: string
  archiveSeparator: string
  newestFirst: boolean
  projectAfter: boolean
  separatorSnippet: string
  statsFormat: string
  statsIgnoreArchive: boolean
  statsShowProgress: boolean
  barFull: string
  barEmpty: string
}

export function toOptions(s: PlainTasksSettings = DEFAULT_SETTINGS): Options {
  const taskpaper = s.taskpaperCompatible
  const tags = s.doneTag || taskpaper
  return {
    openBullet: taskpaper ? '-' : s.openBullet,
    doneBullet: taskpaper ? '-' : s.doneBullet,
    cancelledBullet: taskpaper ? '-' : s.cancelledBullet,
    beforeBullet: taskpaper ? '\t' : ' ',
    bulletSpace: ' ',
    beforeDate: taskpaper ? '' : ' ',
    doneTag: tags ? '@done' : '',
    cancelledTag: tags ? '@cancelled' : '',
    dateFormat: s.dateFormat,
    decimalMinutes: s.decimalMinutes,
    archiveName: s.archiveName,
    archiveSeparator: '＿'.repeat(19),
    newestFirst: s.archiveNewestFirst,
    projectAfter: s.archiveProjectAfter,
    separatorSnippet: '--- ✄ -----------------------',
    statsFormat: s.statsFormat,
    statsIgnoreArchive: s.statsIgnoreArchive,
    statsShowProgress: s.statsShowProgress,
    barFull: '■',
    barEmpty: '□'
  }
}

export const DEFAULT_OPTIONS: Options = toOptions()
