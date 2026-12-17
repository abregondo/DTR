/** All times are Philippine Standard Time (Asia/Manila) wall-clock values. */

export const MANILA_TIME_ZONE = 'Asia/Manila'

const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: MANILA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: MANILA_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

/** Today's date in Manila as YYYY-MM-DD. */
export function manilaToday(now: Date = new Date()): string {
  return dateFmt.format(now)
}

/** Current Manila time as HH:MM:SS. */
export function manilaTime(now: Date = new Date()): string {
  return timeFmt.format(now)
}

/** Current Manila time as HH:MM (for <input type="time">). */
export function manilaTimeShort(now: Date = new Date()): string {
  return manilaTime(now).slice(0, 5)
}

/** Display a DB time value ("HH:MM:SS" or "HH:MM") as e.g. "8:30 AM". */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  const [hStr, mStr] = value.split(':')
  const h = Number(hStr)
  const m = Number(mStr ?? 0)
  if (Number.isNaN(h)) return '—'
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

/** Display a date string (YYYY-MM-DD) as e.g. "Dec 17, 2026". */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return '—'
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Weekday name for a YYYY-MM-DD date string. */
export function formatDay(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' })
}

/** First and last day of a YYYY-MM month string. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    from: `${month}-01`,
    to: `${month}-${pad(lastDay)}`,
  }
}

/** Today's month as YYYY-MM. */
export function manilaMonth(now: Date = new Date()): string {
  return manilaToday(now).slice(0, 7)
}

/** Add days to a YYYY-MM-DD string. */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}
