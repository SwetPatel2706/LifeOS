import { BellIcon } from 'lucide-react'
import { useState } from 'react'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Reminder } from '@/lib/api'
import { useMeta, useReminders } from '@/lib/queries'
import { ReminderCard } from './ReminderCard'

export function ReminderBell() {
  const query = useReminders()
  const today = useMeta().data?.today
  const [open, setOpen] = useState(false)
  const count = query.data?.filter((each) => each.due).length ?? 0

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative"
          aria-label={count ? `Reminders, ${count} due` : 'Reminders'}
        >
          <BellIcon />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] text-white tabular-nums"
            >
              {count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Reminders"
        collisionPadding={16}
        className="max-h-[min(var(--radix-popover-content-available-height),36rem)] w-[calc(100vw-2rem)] max-w-104 gap-4 overflow-y-auto p-4"
      >
        <h2 className="font-heading text-xl">Reminders</h2>
        <QueryState query={query}>
          {(reminders) =>
            reminders.length && today ? (
              <>
                <Section
                  title="Due now"
                  reminders={reminders.filter((each) => each.due)}
                  today={today}
                  onLeave={() => setOpen(false)}
                />
                <Section
                  title="Upcoming"
                  reminders={reminders.filter((each) => !each.due)}
                  today={today}
                  onLeave={() => setOpen(false)}
                />
              </>
            ) : (
              <p className="text-muted-foreground">
                No reminders. Set one from a task or an event.
              </p>
            )
          }
        </QueryState>
      </PopoverContent>
    </Popover>
  )
}

function Section({
  title,
  reminders,
  today,
  onLeave,
}: {
  title: string
  reminders: Reminder[]
  today: string
  onLeave: () => void
}) {
  if (!reminders.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <ul aria-label={title} className="flex flex-col gap-2">
        {reminders.map((reminder) => (
          <li key={reminder.id} className="rounded-md border p-3">
            <ReminderCard reminder={reminder} today={today} onLeave={onLeave} />
          </li>
        ))}
      </ul>
    </section>
  )
}
