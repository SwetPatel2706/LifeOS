import { XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useMeta, useReminders } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { ReminderCard } from './ReminderCard'

/** Shows each reminder once when it comes due, also when that was while the app was closed. */
export function ReminderPopup({ besidePanel }: { besidePanel: boolean }) {
  const reminders = useReminders().data
  const today = useMeta().data?.today
  const [popped, setPopped] = useState<number[]>([])

  useEffect(() => {
    const fresh = reminders?.filter((each) => each.new).map((each) => each.id) ?? []
    if (!fresh.length) return
    // oxlint-disable-next-line react-hooks/set-state-in-effect
    setPopped((before) => [...new Set([...before, ...fresh])])
    // If this fails, the reminder only pops up again.
    api.remindersShown(fresh).catch(() => {})
  }, [reminders])

  const showing = reminders?.filter((each) => each.due && popped.includes(each.id)) ?? []
  const [first] = showing
  return (
    <div
      role="alert"
      aria-label="Reminder"
      className={cn(
        'fixed inset-x-4 top-18 z-50 md:top-auto md:right-6 md:bottom-6 md:left-auto md:w-90',
        besidePanel && 'md:right-106',
        !first && 'hidden',
      )}
    >
      {first && today && (
        <div className="flex flex-col gap-2 rounded-md border border-l-4 border-l-warning bg-card p-4 shadow-lg">
          <ReminderCard
            key={first.id}
            reminder={first}
            today={today}
            onLeave={() => setPopped([])}
            corner={
              <Button
                variant="ghost"
                size="icon"
                className="-mt-2 -mr-2"
                aria-label={`Hide reminder: ${first.title}`}
                onClick={() => setPopped(popped.filter((id) => id !== first.id))}
              >
                <XIcon />
              </Button>
            }
          />
          {showing.length > 1 && (
            <p className="text-xs text-muted-foreground">
              And {showing.length - 1} more under the bell.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
