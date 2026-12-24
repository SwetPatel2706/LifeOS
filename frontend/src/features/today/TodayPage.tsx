import { PlusIcon, SparklesIcon, SunIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import type { Meta, Plan, PlanRequest } from '@/lib/api'
import { addDays, formatLongDay } from '@/lib/format'
import { useCalendar, useLists, useMeta, useTasks } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { useNow } from '@/lib/useNow'
import { inOrder, toBlocks } from '../calendar/blocks'
import { ConflictPopover, type Clash } from '../calendar/ConflictPopover'
import { EventDialog, type EventDraft } from '../calendar/EventDialog'
import { AddRow } from '../tasks/AddRow'
import { EmptyNote } from '../tasks/EmptyNote'
import { TaskRows } from '../tasks/TaskRows'
import { useOpenTask } from '../tasks/useOpenTask'
import { PlanDialog } from './PlanDialog'
import { SlippedBanner } from './SlippedBanner'
import { slipped } from './state'
import { Timeline } from './Timeline'

export function TodayPage() {
  return <QueryState query={useMeta()}>{(meta) => <Today meta={meta} />}</QueryState>
}

function FirstRun({ onAdd }: { onAdd: () => void }) {
  return (
    <section
      aria-label="Getting started"
      className="flex flex-col items-center gap-4 rounded-md border bg-card px-6 py-12 text-center"
    >
      <SunIcon className="size-6 text-primary" aria-hidden="true" />
      <p className="max-w-sm text-muted-foreground">
        Nothing here yet. Add your first task, and it appears in today's plan.
      </p>
      <Button onClick={onAdd}>
        <PlusIcon data-icon="inline-start" />
        Add your first task
      </Button>
      <Button variant="link" asChild>
        <Link to="/settings">Set your working hours</Link>
      </Button>
    </section>
  )
}

const counted = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function Today({ meta: { today, timezone, counts } }: { meta: Meta }) {
  const now = useNow(timezone)
  const calendar = useCalendar(today, addDays(today, 1))
  const planned = useTasks({ view: 'today' })
  const attention = useTasks({ view: 'attention' })
  const { addTask, toggleDone, moveToNextSlot, proposePlan, applyPlan } = useActions()
  const { open } = useOpenTask()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState<EventDraft | null>(null)
  const [clash, setClash] = useState<Clash | null>(null)
  const [planning, setPlanning] = useState(false)
  const [review, setReview] = useState<{ request: PlanRequest; plan: Plan; renewed: boolean } | null>(null)

  const blocks = calendar.data ? inOrder(toBlocks(calendar.data)) : []
  const late = slipped(blocks, now)
  const anytime = planned.data?.filter((task) => task.start_time === null) ?? []
  const loaded = calendar.data && planned.data
  const lists = useLists().data
  const firstRun = lists?.every((list) => list.total_count === 0)
  const summary = loaded && [
    counted(calendar.data.events.length, 'event'),
    counted(planned.data.length, 'task'),
    ...(counts.overdue ? [`${counts.overdue} overdue`] : []),
  ]

  async function plan(request: PlanRequest, renewed = false) {
    setPlanning(true)
    const found = await proposePlan(request)
    setPlanning(false)
    setReview(found && { request, plan: found, renewed })
  }

  async function apply(tomorrow: number[]) {
    if (!review) return
    const result = await applyPlan(review.plan, tomorrow)
    if (result === 'applied') setReview(null)
    if (result === 'changed') await plan(review.request, true)
  }

  return (
    <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-heading text-3xl font-medium">{formatLongDay(today)}</h1>
          <p className="min-h-5 text-muted-foreground tabular-nums">{summary && summary.join(', ')}</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto">
          <Button
            variant="outline"
            className="border-ai/30 bg-ai-container hover:bg-ai/10"
            disabled={planning}
            onClick={() => void plan({})}
          >
            <SparklesIcon data-icon="inline-start" className="text-ai" />
            Plan my day
          </Button>
          <Button variant="outline" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <PlusIcon data-icon="inline-start" />
            Add task
          </Button>
        </div>
      </header>
      {adding && (
        <AddRow
          autoFocus
          label="Add a task for today"
          onAdd={(title) => addTask({ title, planned_date: today })}
        />
      )}
      {late.length > 0 && (
        <SlippedBanner
          blocks={late}
          onDone={(task) => void toggleDone(task)}
          onPlan={(request) => void plan(request)}
        />
      )}
      <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-3 @4xl:items-start">
        {/* First on a phone, on the right when there is room. */}
        {(attention.isError || !!attention.data?.length) && (
          <section className="flex flex-col gap-2 @4xl:col-start-3 @4xl:row-start-1">
            <h2 className="font-heading text-xl">Needs attention</h2>
            <QueryState query={attention}>
              {(tasks) => <TaskRows tasks={tasks} label="Needs attention" />}
            </QueryState>
          </section>
        )}
        <div className="flex flex-col gap-6 @4xl:col-span-2 @4xl:col-start-1 @4xl:row-start-1">
          <QueryState query={calendar}>
            {() =>
              blocks.length > 0 && (
                <Timeline
                  blocks={blocks}
                  now={now}
                  onOpen={(block) =>
                    block.event ? setDraft(block.event) : open(block.task?.id ?? null)
                  }
                  onToggle={(task) => void toggleDone(task)}
                  onPlan={(request) => void plan(request)}
                />
              )
            }
          </QueryState>
          <QueryState query={planned}>
            {() =>
              anytime.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="font-heading text-xl">Anytime today</h2>
                  <TaskRows tasks={anytime} label="Anytime today" />
                </section>
              )
            }
          </QueryState>
          {loaded && !blocks.length && !anytime.length && (
            firstRun ? (
              <FirstRun onAdd={() => setAdding(true)} />
            ) : (
              <EmptyNote>Nothing planned for today.</EmptyNote>
            )
          )}
        </div>
      </div>

      {review && (
        <PlanDialog
          key={review.plan.id}
          plan={review.plan}
          today={today}
          renewed={review.renewed}
          onClose={() => setReview(null)}
          onApply={apply}
        />
      )}
      <EventDialog
        draft={draft}
        onClose={() => setDraft(null)}
        onSaved={({ id, conflicts }) =>
          setClash(conflicts.length ? { kind: 'event', id, conflicts } : null)
        }
      />
      {clash && (
        <ConflictPopover
          key={`${clash.kind}-${clash.id}`}
          clash={clash}
          onClose={() => setClash(null)}
          onFindSlot={async () => void (await moveToNextSlot(clash.kind, clash.id, today))}
        />
      )}
    </div>
  )
}
