import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { PlanRequest, Task } from '@/lib/api'
import { MoreTime } from './MoreTime'
import type { TaskBlock } from './state'

type Props = {
  blocks: TaskBlock[]
  onDone: (task: Task) => void
  onPlan: (request: PlanRequest) => void
}

export function SlippedBanner({ blocks, onDone, onPlan }: Props) {
  return (
    <section
      role="status"
      aria-label="Your plan slipped"
      className="flex flex-col gap-3 rounded-md border border-warning/30 bg-warning-container p-4"
    >
      <h2 className="flex items-center gap-2 font-semibold text-on-warning-container">
        <TriangleAlertIcon className="size-4" aria-hidden="true" />
        Your plan slipped
      </h2>
      <ul className="flex flex-col gap-3">
        {blocks.map(({ key, title, end, task }) => (
          <li key={key} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              <span className="font-medium">{title}</span> was planned until {end.slice(11)}
            </span>
            <span className="flex flex-wrap gap-2">
              <Button size="sm" aria-label={`Done: ${title}`} onClick={() => onDone(task)}>
                <CheckIcon data-icon="inline-start" />
                Done
              </Button>
              <MoreTime task={task} onPlan={onPlan} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
