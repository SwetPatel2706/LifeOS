import { BellIcon, BellRingIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ReminderTarget } from '@/lib/api'
import { formatAt } from '@/lib/format'
import { useMeta, useReminders } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { MomentInputs } from '../calendar/MomentInputs'

/** The bell of one task or event: on at the default time, off, or at a chosen time. */
export function ReminderField({ target }: { target: ReminderTarget }) {
  const { setReminder, removeReminder } = useActions()
  const today = useMeta().data?.today ?? ''
  const reminders = useReminders()
  const [choosing, setChoosing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reminder = reminders.data?.find((each) =>
    'task_id' in target ? each.task_id === target.task_id : each.event_id === target.event_id,
  )

  async function set(moment?: string) {
    setBusy(true)
    const result = await setReminder(target, moment)
    setBusy(false)
    if (result === 'choose') setChoosing(`${today}T`)
    if (result === 'set') setChoosing(null)
  }

  async function toggle() {
    if (!reminder) return set()
    setBusy(true)
    await removeReminder(reminder.id)
    setBusy(false)
  }

  if (choosing !== null) {
    return (
      <div className="flex w-full flex-col gap-2">
        <MomentInputs label="Remind" value={choosing} onChange={setChoosing} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setChoosing(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={choosing.length < 16 || busy}
            onClick={() => void set(choosing)}
          >
            Set reminder
          </Button>
        </div>
      </div>
    )
  }

  const Icon = reminder ? BellRingIcon : BellIcon
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        aria-pressed={!!reminder}
        aria-label={reminder && `Reminder ${formatAt(reminder.remind_at, today)}`}
        disabled={busy || !reminders.data}
        className={reminder && 'border-primary bg-primary-container'}
        onClick={() => void toggle()}
      >
        <Icon data-icon="inline-start" className={reminder && 'text-primary'} />
        {reminder ? formatAt(reminder.remind_at, today) : 'Remind me'}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setChoosing(reminder?.remind_at.slice(0, 16) ?? `${today}T`)}
      >
        {reminder ? 'Change time' : 'Choose a time'}
      </Button>
    </div>
  )
}
