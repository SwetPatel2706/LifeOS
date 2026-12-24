import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAsk } from '@/components/ask'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ApiError, type Priority, type TaskDetail, type TaskFields } from '@/lib/api'
import { useLists, useTask } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { ReminderField } from '../reminders/ReminderField'
import { AddRow } from './AddRow'
import { DraftInput } from './DraftInput'
import { priorityLabel } from './priority'
import { TaskRows } from './TaskRows'
import { useOpenTask } from './useOpenTask'

export function TaskDetailPanel({ id }: { id: number }) {
  const query = useTask(id)
  const { open } = useOpenTask()
  const panel = useRef<HTMLElement>(null)

  // The keyboard follows into the panel, and goes back to where it was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    return () => before?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      // A dialog or menu on top handles its own Escape.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // Leaving the field first saves what was typed.
      ;(document.activeElement as HTMLElement | null)?.blur()
      open(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label="Task details"
      className="fixed inset-0 z-40 flex flex-col gap-4 overflow-y-auto bg-card p-4 md:left-auto md:w-100 md:border-l md:shadow-xl wide:static wide:shrink-0 wide:shadow-none outline-none"
    >
      <div className="flex justify-end">
        <Button variant="ghost" size="icon" onClick={() => open(null)} aria-label="Close task">
          <XIcon />
        </Button>
      </div>
      {/* The last copy stays cached after a delete or undo, so check the latest answer first. */}
      {query.error instanceof ApiError && query.error.status === 404 ? (
        <p className="text-muted-foreground">This task no longer exists.</p>
      ) : (
        <QueryState query={query}>{(task) => <Details key={task.id} task={task} />}</QueryState>
      )}
    </aside>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap gap-2">{children}</div>
    </div>
  )
}

function Details({ task }: { task: TaskDetail }) {
  const lists = useLists().data ?? []
  const actions = useActions()
  const { open } = useOpenTask()
  const [more, setMore] = useState(false)
  const save = (fields: TaskFields) => actions.editTask(task.id, fields)
  const isSubtask = task.parent_id !== null
  const ask = useAsk()

  async function remove() {
    const count = task.subtasks.length
    const also = count ? ` and its ${count} ${count === 1 ? 'subtask' : 'subtasks'}` : ''
    const choice = await ask({
      title: 'Delete task?',
      message: `"${task.title}"${also} will be deleted.`,
      choices: [{ value: 'delete', label: 'Delete task', variant: 'destructive' }],
    })
    if (choice && (await actions.deleteTask(task.id))) open(task.parent_id)
  }

  return (
    <div className="flex flex-col gap-4">
      {task.parent_id !== null && (
        <Button variant="link" className="self-start px-0" onClick={() => open(task.parent_id)}>
          Back to the main task
        </Button>
      )}
      <DraftInput
        aria-label="Title"
        value={task.title}
        maxLength={500}
        required
        onSave={(title) => save({ title })}
        className="font-heading text-xl md:text-xl"
      />
      <Button
        variant={task.status === 'done' ? 'outline' : 'default'}
        onClick={() => void actions.toggleDone(task)}
      >
        {task.status === 'done' ? 'Reopen' : 'Mark as done'}
      </Button>

      <Row label="List">
        <NativeSelect
          aria-label="List"
          className="w-full"
          value={task.list_id}
          disabled={isSubtask}
          onChange={(event) => void save({ list_id: Number(event.target.value) })}
        >
          {lists.map((list) => (
            <NativeSelectOption key={list.id} value={list.id}>
              {list.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Row>
      <Row label="Due">
        <DraftInput
          type="date"
          aria-label="Due date"
          className="flex-1"
          value={task.due_date ?? ''}
          onSave={(value) => save({ due_date: value || null })}
        />
        <DraftInput
          type="time"
          aria-label="Due time"
          className="w-36"
          disabled={!task.due_date}
          value={task.due_time?.slice(0, 5) ?? ''}
          onSave={(value) => save({ due_time: value || null })}
        />
      </Row>
      <Row label="When">
        <DraftInput
          type="date"
          aria-label="Day"
          className="flex-1"
          value={task.planned_date ?? ''}
          onSave={(value) => save({ planned_date: value || null })}
        />
        <DraftInput
          type="time"
          aria-label="Start time"
          className="w-36"
          disabled={!task.planned_date}
          value={task.start_time?.slice(0, 5) ?? ''}
          onSave={(value) => save({ start_time: value || null })}
        />
      </Row>

      {task.status === 'todo' && (
        <Row label="Reminder">
          <ReminderField target={{ task_id: task.id }} />
        </Row>
      )}

      {(more || task.priority !== 'none') && (
        <Row label="Priority">
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Priority"
            value={task.priority}
            onValueChange={(value) => value && void save({ priority: value as Priority })}
          >
            {Object.entries(priorityLabel).map(([value, label]) => (
              <ToggleGroupItem key={value} value={value} className="h-11 md:h-9">
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Row>
      )}
      {(more || task.duration_min !== null) && (
        <Row label="Duration">
          <DraftInput
            type="number"
            aria-label="Duration in minutes"
            min={1}
            max={1440}
            className="w-28"
            value={task.duration_min?.toString() ?? ''}
            onSave={(value) => save({ duration_min: value ? Number(value) : null })}
          />
          <span className="self-center text-xs text-muted-foreground">minutes</span>
        </Row>
      )}
      {(more || task.description) && (
        <Textarea
          key={task.description}
          aria-label="Description"
          placeholder="Description"
          defaultValue={task.description}
          onBlur={(event) =>
            event.target.value !== task.description &&
            void save({ description: event.target.value })
          }
        />
      )}
      {!isSubtask && (more || task.subtasks.length > 0) && (
        <section aria-label="Subtasks" className="flex flex-col gap-2">
          <h2 className="text-xs font-medium text-muted-foreground">Subtasks</h2>
          <TaskRows tasks={task.subtasks} label="Subtask list" hideParent />
          <AddRow
            label="Add a subtask"
            onAdd={(title) => actions.addTask({ title, parent_id: task.id })}
          />
        </section>
      )}

      <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
        {!more && (
          <Button variant="ghost" onClick={() => setMore(true)}>
            <PlusIcon data-icon="inline-start" />
            Add detail
          </Button>
        )}
        <Button
          variant="destructive"
          className="ml-auto"
          onClick={() => void remove()}
        >
          <Trash2Icon data-icon="inline-start" />
          Delete
        </Button>
      </div>
    </div>
  )
}
