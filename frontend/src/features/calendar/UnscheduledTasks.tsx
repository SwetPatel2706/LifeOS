import { CalendarPlusIcon } from 'lucide-react'
import { Draggable } from '@fullcalendar/react/interaction'
import { useEffect, useRef } from 'react'
import { QueryState } from '@/components/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Task } from '@/lib/api'
import { formatMoment } from '@/lib/format'
import { useTasks } from '@/lib/queries'
import { priorityLabel, priorityStyle } from '../tasks/priority'
import { DEFAULT_MINUTES } from './blocks'

type Props = {
  today: string
  draggable?: boolean
  onOpen: (task: Task) => void
  onSchedule: (task: Task) => void
}

export function UnscheduledTasks({ today, draggable = false, onOpen, onSchedule }: Props) {
  const query = useTasks({ view: 'unscheduled' })
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!draggable || !box.current) return
    const drag = new Draggable(box.current, {
      itemSelector: '[data-task]',
      eventData: (element) => ({
        title: element.dataset.title,
        duration: { minutes: Number(element.dataset.minutes) },
        extendedProps: { taskId: Number(element.dataset.task) },
      }),
    })
    return () => drag.destroy()
  }, [draggable])

  return (
    <div ref={box}>
      <QueryState query={query}>
        {(tasks) =>
          tasks.length ? (
            <ul aria-label="Unscheduled tasks" className="flex flex-col gap-2">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  data-task={task.id}
                  data-title={task.title}
                  data-minutes={task.duration_min ?? DEFAULT_MINUTES}
                  className={`flex items-center gap-1 rounded-md border bg-card pl-3 ${draggable ? 'cursor-grab' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => onOpen(task)}
                    className="flex min-h-14 min-w-0 flex-1 flex-col items-start justify-center gap-1 py-2 text-left"
                  >
                    <span className="max-w-full font-semibold break-words">{task.title}</span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground empty:hidden">
                      {task.priority !== 'none' && (
                        <Badge variant="secondary" className={priorityStyle[task.priority]}>
                          {priorityLabel[task.priority]}
                        </Badge>
                      )}
                      {task.planned_date && (
                        <span>When {formatMoment(task.planned_date, null, today)}</span>
                      )}
                      {task.due_date && (
                        <span className={task.overdue ? 'font-medium text-destructive' : ''}>
                          Due {formatMoment(task.due_date, task.due_time, today)}
                        </span>
                      )}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Schedule ${task.title}`}
                    title="Schedule"
                    onClick={() => onSchedule(task)}
                  >
                    <CalendarPlusIcon />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Every open task has a time.</p>
          )
        }
      </QueryState>
    </div>
  )
}
