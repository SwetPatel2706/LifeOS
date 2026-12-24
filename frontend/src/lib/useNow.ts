import { useEffect, useState } from 'react'
import { localParts } from './format'

/** The wall-clock time in the user's timezone, such as 2026-12-24T13:40. Also right after a pause. */
export function useNow(timezone: string): string {
  const read = () => {
    const { day, time } = localParts(new Date().toISOString(), timezone)
    return `${day}T${time}`
  }
  const [now, setNow] = useState(read)
  useEffect(() => {
    const update = () => setNow(read())
    update()
    const timer = setInterval(update, 10_000)
    // Timers sleep in a hidden tab, so look again as soon as it is shown.
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [timezone])
  return now
}
