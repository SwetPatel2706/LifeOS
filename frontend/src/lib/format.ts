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

export const formatLongDay = (date: string) =>
  print(date, { weekday: 'long', day: 'numeric', month: 'long' })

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
