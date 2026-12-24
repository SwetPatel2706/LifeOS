import { ClockIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { PlanRequest, Task } from '@/lib/api'

const choices = [
  { label: '30 min', more_minutes: 30 },
  { label: '1 hour', more_minutes: 60 },
  { label: '2 hours', more_minutes: 120 },
  { label: 'Move to tomorrow', tomorrow: true },
]

/** Always asks how much. The answer gives a plan to review, not a change. */
export function MoreTime({ task, onPlan }: { task: Task; onPlan: (request: PlanRequest) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Need more time for ${task.title}`}>
          <ClockIcon data-icon="inline-start" />
          Need more time
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} aria-label="How much more time?" className="w-64 gap-2">
        <p className="font-semibold">How much more time?</p>
        <div className="flex flex-wrap gap-2">
          {choices.map(({ label, ...request }) => (
            <Button
              key={label}
              variant="outline"
              onClick={() => {
                setOpen(false)
                onPlan({ task_id: task.id, ...request })
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
