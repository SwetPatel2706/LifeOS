import { BellRingIcon, CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import type { Reminder, Snooze } from '@/lib/api'
import { formatAt } from '@/lib/format'
import { useActions } from '@/lib/useActions'
import { useOpenTask } from '../tasks/useOpenTask'

const snoozes: { until: Snooze; label: string; name: string }[] = [
  { until: '10min', label: '10 min', name: 'for 10 minutes' },
  { until: '1hour', label: '1 hour', name: 'for 1 hour' },
  { until: 'tomorrow', label: 'Tomorrow', name: 'until tomorrow' },
]

/** What a reminder is about, and what can be done with it. */
export function ReminderCard({
  reminder,
  today,
  onLeave,
  corner,
}: {
  reminder: Reminder
  today: string
  /** Called when opening the item leads away from here. */
  onLeave: () => void
  corner?: ReactNode
}) {
  const { finishReminder, snoozeReminder } = useActions()
  const { open } = useOpenTask()
  const navigate = useNavigate()
  const { id, title, due, task_id, event_id, starts_at } = reminder
  const about = starts_at ? `Event ${formatAt(starts_at, today)}` : reminder.list_name

  function show() {
    onLeave()
    if (task_id) open(task_id)
    else void navigate(`/calendar?date=${starts_at!.slice(0, 10)}&event=${event_id}`)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        {due && <BellRingIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="font-semibold break-words">{title}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            <span className={due ? 'font-medium text-warning' : undefined}>
              {due ? 'Due ' : reminder.snoozed ? 'Snoozed until ' : ''}
              {formatAt(reminder.remind_at, today)}
            </span>
            {about && ` · ${about}`}
          </p>
        </div>
        {corner}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={due ? 'default' : 'outline'}
          aria-label={`Done: ${title}`}
          onClick={() => void finishReminder(reminder)}
        >
          <CheckIcon data-icon="inline-start" />
          Done
        </Button>
        <Button size="sm" variant="outline" aria-label={`Open ${title}`} onClick={show}>
          Open
        </Button>
        {due && (
          <div role="group" aria-label={`Snooze ${title}`} className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Snooze</span>
            {snoozes.map(({ until, label, name }) => (
              <Button
                key={until}
                size="sm"
                variant="outline"
                aria-label={`Snooze ${name}: ${title}`}
                onClick={() => void snoozeReminder(id, until)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
