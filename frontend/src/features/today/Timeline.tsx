import { FlagIcon, MapPinIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import type { Task } from '@/lib/api'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Block } from '../calendar/blocks'
import { priorityLabel, priorityStyle } from '../tasks/priority'

type Props = {
  blocks: Block[]
  today: string
  onOpen: (block: Block) => void
  onToggle: (task: Task) => void
}

/** Today's events and timed tasks, in order. */
export function Timeline({ blocks, today, onOpen, onToggle }: Props) {
  return (
    <ol aria-label="Timeline" className="flex flex-col gap-2">
      {blocks.map((block) => (
        <Row key={block.key} block={block} today={today} onOpen={onOpen} onToggle={onToggle} />
      ))}
    </ol>
  )
}

/** The day is added only when it is not today, for something that runs past midnight. */
function clock(moment: string, today: string) {
  const [day, time] = moment.split('T')
  return day === today ? time : `${formatDay(day, today)} ${time}`
}

function Row({ block, today, onOpen, onToggle }: Omit<Props, 'blocks'> & { block: Block }) {
  const { task, event } = block
  return (
    <li
      data-block={block.key}
      className={cn(
        'flex items-center gap-1 rounded-md border pr-3',
        event ? 'border-primary/20 bg-primary-container pl-3' : 'bg-card',
        block.done && 'opacity-60',
      )}
    >
      {task && (
        <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <Checkbox
            checked={block.done}
            onCheckedChange={() => onToggle(task)}
            aria-label={`${block.done ? 'Reopen' : 'Complete'} ${block.title}`}
          />
        </label>
      )}
      <button
        type="button"
        onClick={() => onOpen(block)}
        className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground tabular-nums">
            {clock(block.start, today)}–{clock(block.end, today)}
          </span>
          <span className={cn('font-semibold break-words', block.done && 'line-through')}>
            {block.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground empty:hidden">
            {event?.location && (
              <span className="flex min-w-0 items-center gap-1 break-words">
                <MapPinIcon className="size-3 shrink-0" aria-hidden="true" />
                {event.location}
              </span>
            )}
            {task?.parent_title && <span>In {task.parent_title}</span>}
            {block.overlaps && (
              <span className="flex items-center gap-1 text-warning">
                <TriangleAlertIcon className="size-3" aria-hidden="true" />
                Overlaps
              </span>
            )}
          </span>
        </span>
        {event && <span className="text-xs font-medium text-primary">Event</span>}
        {task && task.priority !== 'none' && (
          <Badge variant="secondary" className={priorityStyle[task.priority]}>
            <FlagIcon data-icon="inline-start" aria-hidden="true" />
            {priorityLabel[task.priority]}
          </Badge>
        )}
      </button>
    </li>
  )
}
