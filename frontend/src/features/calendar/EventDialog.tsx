import { useState, type FormEvent } from 'react'
import { useAsk } from '@/components/ask'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { CalendarEvent, Written } from '@/lib/api'
import { addMinutes, formatBefore, minutesBetween } from '@/lib/format'
import { useSettings } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { ReminderField } from '../reminders/ReminderField'
import { MomentInputs } from './MomentInputs'

export type EventDraft = Omit<CalendarEvent, 'id'> & { id?: number }

type Props = {
  draft: EventDraft | null
  onClose: () => void
  onSaved: (written: Written) => void
}

export function EventDialog({ draft, onClose, onSaved }: Props) {
  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{draft?.id ? 'Event' : 'New event'}</DialogTitle>
        </DialogHeader>
        {draft && <EventForm draft={draft} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function EventForm({ draft, onClose, onSaved }: Props & { draft: EventDraft }) {
  const [title, setTitle] = useState(draft.title)
  const [start, setStart] = useState(draft.start_at.slice(0, 16))
  const [end, setEnd] = useState(draft.end_at.slice(0, 16))
  const [location, setLocation] = useState(draft.location)
  const [description, setDescription] = useState(draft.description)
  const [remind, setRemind] = useState(false)
  const settings = useSettings().data
  const [saving, setSaving] = useState(false)
  const { addEvent, editEvent, deleteEvent } = useActions()
  const ask = useAsk()
  const complete = start.length === 16 && end.length === 16
  const backwards = complete && end <= start

  /** Moving the start keeps the length. */
  function moveStart(next: string) {
    if (next.length === 16 && complete && !backwards) {
      setEnd(addMinutes(next, minutesBetween(start, end)))
    }
    setStart(next)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !complete || backwards || saving) return
    setSaving(true)
    const fields = { title: title.trim(), start_at: start, end_at: end, location, description }
    const written = await (draft.id ? editEvent(draft.id, fields) : addEvent({ ...fields, remind }))
    setSaving(false)
    if (!written) return
    onClose()
    onSaved(written)
  }

  async function remove(id: number) {
    const choice = await ask({
      title: 'Delete event?',
      message: `"${draft.title}" will be deleted.`,
      choices: [{ value: 'delete', label: 'Delete event', variant: 'destructive' }],
    })
    if (choice && (await deleteEvent(id))) onClose()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Input
        aria-label="Event title"
        placeholder="Title"
        maxLength={500}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        autoFocus={!draft.id}
      />
      <MomentInputs label="Starts" value={start} onChange={moveStart} />
      <MomentInputs label="Ends" value={end} onChange={setEnd} />
      {backwards && (
        <p role="alert" className="text-xs text-destructive">
          The end must be after the start.
        </p>
      )}
      <Input
        aria-label="Location"
        placeholder="Location"
        maxLength={200}
        value={location}
        onChange={(event) => setLocation(event.target.value)}
      />
      <Textarea
        aria-label="Event description"
        placeholder="Description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      {draft.id === undefined ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 md:min-h-9">
          <Checkbox checked={remind} onCheckedChange={(checked) => setRemind(checked === true)} />
          Remind me
          {settings && (
            <span className="text-xs text-muted-foreground">
              {formatBefore(settings.default_reminder_min)}
            </span>
          )}
        </label>
      ) : (
        <ReminderField target={{ event_id: draft.id }} />
      )}
      <div className="flex justify-end gap-2">
        {draft.id !== undefined && (
          <Button
            variant="destructive"
            className="mr-auto"
            onClick={() => void remove(draft.id!)}
            type="button"
          >
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!title.trim() || !complete || backwards || saving}>
          Save
        </Button>
      </div>
    </form>
  )
}
