import { SparklesIcon, TriangleAlertIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Plan, PlanBlock, PlanLeft, PlanMove } from '@/lib/api'
import { formatMoment } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  plan: Plan
  today: string
  /** The day changed while the last plan was open, so this is another one. */
  renewed: boolean
  onClose: () => void
  onApply: (tomorrow: number[]) => Promise<void>
}

const labels: Record<string, string> = {
  placed: 'New',
  moved: 'Moved',
  extended: 'Longer',
  postponed: 'Tomorrow',
}
const span = ({ start, end }: { start: string; end: string }) =>
  `${start.slice(11, 16)}–${end.slice(11, 16)}`

/** Shows the day as it is and as it would be. Nothing is saved until Apply is pressed. */
export function PlanDialog({ plan, today, renewed, onClose, onApply }: Props) {
  const [tomorrow, setTomorrow] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const nothing = plan.id === null
  // An untimed task without a place stays as it is, unless it goes to tomorrow.
  const loses = plan.left.filter((item) => wasTimed(plan, item))
  const changes = new Set([...plan.moves, ...loses].map((item) => item.task_id).concat(tomorrow)).size

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2 pr-8 leading-snug break-words">
            <SparklesIcon className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden="true" />
            <span className="min-w-0">{plan.title}</span>
          </DialogTitle>
          <DialogDescription>{plan.reason}</DialogDescription>
        </DialogHeader>
        {renewed && (
          <p role="status" className="rounded-md bg-warning-container p-3 text-on-warning-container">
            Your day changed in the meantime, so this is a new plan.
          </p>
        )}
        {!!plan.moves.length && (
          <>
            <div className="hidden grid-cols-2 gap-4 md:grid">
              <Column title="Current" blocks={plan.current} />
              <Column title="Proposed" blocks={plan.proposed} />
            </div>
            <ul aria-label="Changes" className="flex flex-col gap-2 md:hidden">
              {plan.moves.map((move) => (
                <Change key={move.task_id} move={move} />
              ))}
            </ul>
            {plan.moves
              .filter((move) => move.late)
              .map((move) => (
                <Warning key={move.task_id}>
                  {move.title} would {move.after_slot ? 'end after' : 'miss'} its deadline,{' '}
                  {due(move, today)}.
                </Warning>
              ))}
          </>
        )}
        {plan.left.map((item) => (
          <Left
            key={item.task_id}
            item={item}
            today={today}
            tomorrow={tomorrow.includes(item.task_id)}
            onChange={(move) =>
              setTomorrow((ids) =>
                move ? [...ids, item.task_id] : ids.filter((id) => id !== item.task_id),
              )
            }
          />
        ))}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {nothing ? 'Close' : 'Keep current plan'}
          </Button>
          {!nothing && (
            <Button
              disabled={saving || !changes}
              onClick={() => {
                setSaving(true)
                void onApply(tomorrow).finally(() => setSaving(false))
              }}
            >
              Apply {changes} {changes === 1 ? 'change' : 'changes'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

const wasTimed = (plan: Plan, item: PlanLeft) =>
  plan.current.some((block) => block.kind === 'task' && block.id === item.task_id)

const due = (item: PlanLeft | PlanMove, today: string) =>
  formatMoment(item.due_date!, item.due_time, today)

function Column({ title, blocks }: { title: string; blocks: PlanBlock[] }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <ul className="flex flex-col gap-2">
        {blocks.map((block) => (
          <li
            key={`${block.kind}-${block.id}`}
            className={cn(
              'flex flex-col rounded-md border px-3 py-2',
              block.kind === 'event' && 'border-primary/20 bg-primary-container',
              block.change && 'border-dashed border-ai bg-ai-container',
            )}
          >
            <span className="font-medium break-words">{block.title}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {span(block)}
              {block.kind === 'event' && ' · Fixed'}
              {block.change && <span className="text-ai"> · {labels[block.change]}</span>}
            </span>
          </li>
        ))}
        {!blocks.length && <li className="text-muted-foreground">Nothing</li>}
      </ul>
    </section>
  )
}

function Change({ move }: { move: PlanMove }) {
  const after = move.after_slot ? span(move.after_slot) : 'Tomorrow, no time'
  return (
    <li className="flex flex-col rounded-md border border-dashed border-ai bg-ai-container px-3 py-2">
      <span className="font-medium break-words">{move.title}</span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {move.before_slot && move.change !== 'placed' && `${span(move.before_slot)} → `}
        {after}
        <span className="text-ai"> · {labels[move.change]}</span>
      </span>
    </li>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 text-warning">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

function Left({
  item,
  today,
  tomorrow,
  onChange,
}: {
  item: PlanLeft
  today: string
  tomorrow: boolean
  onChange: (tomorrow: boolean) => void
}) {
  const late = tomorrow ? item.late_tomorrow : item.late
  return (
    <section
      aria-label={`${item.title} does not fit`}
      className="flex flex-col gap-3 rounded-md border border-warning/30 bg-warning-container p-3"
    >
      <Warning>
        {item.title} does not fit today.{item.due_date && ` Due ${due(item, today)}.`}
        {late && ' It would miss its deadline.'}
      </Warning>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label={`What to do with ${item.title}`}
        value={tomorrow ? 'tomorrow' : 'leave'}
        onValueChange={(value) => value && onChange(value === 'tomorrow')}
        className="flex-wrap"
      >
        <ToggleGroupItem value="tomorrow" className="bg-card">
          Move to tomorrow
        </ToggleGroupItem>
        <ToggleGroupItem value="leave" className="bg-card">
          Leave unscheduled
        </ToggleGroupItem>
      </ToggleGroup>
    </section>
  )
}
