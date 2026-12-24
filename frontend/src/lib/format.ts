// Dates from the API are plain calendar days, so they are read and printed as UTC.
const asDay = (date: string) => new Date(`${date}T00:00:00Z`)

const print = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(asDay(date))

/** "Today", "Tomorrow", a weekday within a week, otherwise the date. */
export function formatDay(date: string, today: string): string {
  const days = Math.round((asDay(date).getTime() - asDay(today).getTime()) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days > 1 && days < 7) return print(date, { weekday: 'short' })
  const sameYear = date.slice(0, 4) === today.slice(0, 4)
  return print(date, { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' })
}

export function formatMoment(date: string, time: string | null, today: string): string {
  const day = formatDay(date, today)
  return time ? `${day} ${time.slice(0, 5)}` : day
}

/** A wall-clock moment such as 2026-12-24T10:00:00. */
export function formatAt(moment: string, today: string): string {
  const [day, time] = moment.split('T')
  return formatMoment(day, time, today)
}

export function formatBefore(minutes: number): string {
  if (minutes === 0) return 'At the start'
  if (minutes % 1440 === 0) return minutes === 1440 ? '1 day before' : `${minutes / 1440} days before`
  if (minutes % 60 === 0) return minutes === 60 ? '1 hour before' : `${minutes / 60} hours before`
  return `${minutes} min before`
}

export const formatLongDay = (date: string) =>
  print(date, { weekday: 'long', day: 'numeric', month: 'long' })

export function addDays(date: string, days: number): string {
  const day = asDay(date)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** The Monday of that week. */
export const startOfWeek = (date: string) => addDays(date, -((asDay(date).getUTCDay() + 6) % 7))

/** Adds to a wall-clock time such as 2026-12-24T10:00. */
export const addMinutes = (moment: string, minutes: number) =>
  new Date(asMoment(moment) + minutes * 60_000).toISOString().slice(0, 16)

export const minutesBetween = (start: string, end: string) =>
  (asMoment(end) - asMoment(start)) / 60_000

const asMoment = (moment: string) => Date.parse(`${moment.slice(0, 16)}:00Z`)

/** "11–17 January", with the year when it is not this year. */
export function formatDays(start: string, end: string, today: string): string {
  const sameYear = start.slice(0, 4) === today.slice(0, 4) && end.slice(0, 4) === today.slice(0, 4)
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  }).formatRange(asDay(start), asDay(end))
}

export const formatWeekday = (date: string) => print(date, { weekday: 'short', day: 'numeric' })

export function formatOverlap(conflicts: { title: string; minutes: number }[]): string {
  const [first, ...rest] = conflicts
  const hours = Math.floor(first.minutes / 60)
  const minutes = first.minutes % 60
  const length = [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(' ')
  return `Overlaps ${first.title} by ${length}${rest.length ? ` and ${rest.length} more` : ''}`
}

/** The calendar day and clock time of a timestamp in the user's timezone. */
export function localParts(timestamp: string, timeZone: string): { day: string; time: string } {
  const moment = new Date(timestamp)
  return {
    day: new Intl.DateTimeFormat('en-CA', { timeZone }).format(moment),
    time: new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(
      moment,
    ),
  }
}
