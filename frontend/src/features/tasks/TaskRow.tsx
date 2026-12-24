import { FlagIcon, ListChecksIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import type { Task } from '@/lib/api'
import { formatMoment } from '@/lib/format'
import { cn } from '@/lib/utils'
import { priorityLabel, priorityStyle } from './priority'

type Props = {
  task: Task
  today: string
  selected?: boolean
  onToggle: () => void
  onOpen: () => void
}

export function TaskRow({ task, today, selected, onToggle, onOpen }: Props) {
  const done = task.status === 'done'
  return (
    <li
      className={cn(
        'flex items-center gap-1 rounded-md border bg-card pr-3',
        selected && 'border-primary',
      )}
    >
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <Checkbox
          checked={done}
          onCheckedChange={onToggle}
          aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        />
      </label>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span
            className={cn(
              'font-semibold break-words',
              done && 'text-muted-foreground line-through',
            )}
          >
            {task.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground empty:hidden">
            {task.parent_title && <span>In {task.parent_title}</span>}
            {task.planned_date && (
              <span>When {formatMoment(task.planned_date, task.start_time, today)}</span>
            )}
            {task.due_date && (
              <span className={cn(task.overdue && 'font-medium text-destructive')}>
                {task.overdue ? 'Overdue, due' : 'Due'}{' '}
                {formatMoment(task.due_date, task.due_time, today)}
              </span>
            )}
            {task.subtasks_total > 0 && (
              <span className="flex items-center gap-1">
                <ListChecksIcon className="size-3" aria-hidden="true" />
                <span className="sr-only">Subtasks done:</span>
                {task.subtasks_done}/{task.subtasks_total}
              </span>
            )}
          </span>
        </span>
        {task.priority !== 'none' && (
          <Badge variant="secondary" className={priorityStyle[task.priority]}>
            <FlagIcon data-icon="inline-start" aria-hidden="true" />
            {priorityLabel[task.priority]}
          </Badge>
        )}
      </button>
    </li>
  )
}
