import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Task, Written } from '@/lib/api'
import { useActions } from '@/lib/useActions'
import { DEFAULT_MINUTES } from './blocks'
import { MomentInputs } from './MomentInputs'

type Props = {
  task: Task | null
  start: string
  onClose: () => void
  onSaved: (written: Written, start: string) => void
}

/** The way to schedule a task without dragging it. */
export function ScheduleDialog({ task, start, onClose, onSaved }: Props) {
  return (
    <Dialog open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug break-words">Schedule {task?.title}</DialogTitle>
        </DialogHeader>
        {task && <ScheduleForm task={task} start={start} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function ScheduleForm({ task, start, onClose, onSaved }: Props & { task: Task }) {
  const [when, setWhen] = useState(start)
  const [minutes, setMinutes] = useState(String(task.duration_min ?? DEFAULT_MINUTES))
  const [saving, setSaving] = useState(false)
  const { placeTask } = useActions()
  const duration = Number(minutes)
  const valid =
    when.length === 16 && Number.isInteger(duration) && duration >= 1 && duration <= 1440

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    const [planned_date, start_time] = when.split('T')
    const written = await placeTask(task.id, {
      planned_date,
      start_time,
      // Accepting the suggested length does not count as setting one.
      ...(duration !== (task.duration_min ?? DEFAULT_MINUTES) && { duration_min: duration }),
    })
    setSaving(false)
    if (!written) return
    onClose()
    onSaved(written, when)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <MomentInputs label="When" value={when} onChange={setWhen} />
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-xs font-medium text-muted-foreground">Minutes</span>
        <Input
          type="number"
          aria-label="Duration in minutes"
          min={1}
          max={1440}
          className="w-28"
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || saving}>
          Schedule
        </Button>
      </div>
    </form>
  )
}
