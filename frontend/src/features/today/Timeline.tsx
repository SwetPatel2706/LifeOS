import { CheckIcon, FlagIcon, MapPinIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { PlanRequest, Task } from '@/lib/api'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Block } from '../calendar/blocks'
import { priorityLabel, priorityStyle } from '../tasks/priority'
import { MoreTime } from './MoreTime'
import { isCurrent, nowIndex } from './state'

type Props = {
  blocks: Block[]
  now: string
  onOpen: (block: Block) => void
  onToggle: (task: Task) => void
  onPlan: (request: PlanRequest) => void
}

const row = '@xl:grid @xl:grid-cols-[6.5rem_minmax(0,1fr)] @xl:gap-3'

/** Today's events and timed tasks, in order, with a line at the current time. */
export function Timeline({ blocks, ...props }: Props) {
  const line = nowIndex(blocks, props.now)
  return (
    <ol aria-label="Timeline" className="@container flex flex-col gap-2">
      {blocks.slice(0, line).map((block) => (
        <Row key={block.key} block={block} {...props} />
      ))}
      <NowLine now={props.now} />
      {blocks.slice(line).map((block) => (
        <Row key={block.key} block={block} {...props} />
      ))}
    </ol>
  )
}

function NowLine({ now }: { now: string }) {
  return (
    <li className={cn('flex items-center gap-2 py-1 text-xs font-medium text-primary', row)}>
      <span className="shrink-0 tabular-nums @xl:text-right">Now · {now.slice(11)}</span>
      <span className="flex flex-1 items-center" aria-hidden="true">
        <span className="size-2 shrink-0 rounded-full bg-primary" />
        <span className="h-px flex-1 bg-primary" />
      </span>
    </li>
  )
}

/** The day is added only when it is not today, for something that runs past midnight. */
function clock(moment: string, today: string) {
  const [day, time] = moment.split('T')
  return day === today ? time : `${formatDay(day, today)} ${time}`
}

function Row({ block, now, onOpen, onToggle, onPlan }: Omit<Props, 'blocks'> & { block: Block }) {
  const { task, event } = block
  const today = now.slice(0, 10)
  const current = isCurrent(block, now)
  const time = `${clock(block.start, today)}–${clock(block.end, today)}`
  return (
    <li className={row} aria-current={current ? 'time' : undefined}>
      <span
        className={cn(
          'hidden pt-4 text-right text-xs text-muted-foreground tabular-nums @xl:block',
          current && 'font-medium text-primary',
        )}
      >
        {time}
      </span>
      <div
        data-block={block.key}
        className={cn(
          'flex min-w-0 flex-col rounded-md border',
          event ? 'border-primary/20 bg-primary-container' : 'bg-card',
          current && 'border-primary ring-1 ring-primary',
          block.done && 'opacity-60',
        )}
      >
        <div className={cn('flex items-center gap-1 pr-3', event && 'pl-3')}>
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
              <span className="text-xs text-muted-foreground tabular-nums @xl:hidden">{time}</span>
              <span className={cn('font-semibold break-words', block.done && 'line-through')}>
                {block.title}
              </span>
              <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground empty:hidden">
                {current && <span className="font-medium text-primary">Now</span>}
                {event?.location && (
                  <span className="flex min-w-0 items-center gap-1 break-words">
                    <MapPinIcon className="size-3 shrink-0" aria-hidden="true" />
                    {event.location}
                  </span>
                )}
                {task?.parent_title && <span>In {task.parent_title}</span>}
                {task?.due_date && (
                  <span className={cn(task.overdue && 'font-medium text-destructive')}>
                    {task.overdue ? 'Overdue, due' : 'Due'}{' '}
                    {formatDay(task.due_date, today)} {task.due_time?.slice(0, 5)}
                  </span>
                )}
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
        </div>
        {current && (
          <div className="flex flex-wrap gap-2 pr-3 pb-3 pl-11">
            <Button size="sm" aria-label={`Done: ${block.title}`} onClick={() => onToggle(block.task)}>
              <CheckIcon data-icon="inline-start" />
              Done
            </Button>
            <MoreTime task={block.task} onPlan={onPlan} />
          </div>
        )}
      </div>
    </li>
  )
}
