import { ChevronLeftIcon, ChevronRightIcon, ListTodoIcon, PlusIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { BlockKind, Calendar, Meta, Task, Written } from '@/lib/api'
import {
  addDays,
  addMinutes,
  formatDays,
  formatLongDay,
  localParts,
  minutesBetween,
  startOfWeek,
} from '@/lib/format'
import { useCalendar, useEvent, useMeta } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useAssistantPanel } from '../assistant/panel'
import { useOpenTask } from '../tasks/useOpenTask'
import { toBlocks, type Block } from './blocks'
import { CalendarGrid } from './CalendarGrid'
import { ConflictPopover, type Clash } from './ConflictPopover'
import { EventDialog, type EventDraft } from './EventDialog'
import { ScheduleDialog } from './ScheduleDialog'
import { UnscheduledTasks } from './UnscheduledTasks'

export default function CalendarPage() {
  return <QueryState query={useMeta()}>{(meta) => <CalendarView meta={meta} />}</QueryState>
}

function CalendarView({ meta }: { meta: Meta }) {
  const phone = !useMediaQuery('(min-width: 768px)')
  const wide = useMediaQuery('(min-width: 75rem)')
  const [params, setParams] = useSearchParams()
  const asked = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !isNaN(Date.parse(asked)) ? asked : meta.today
  const view = phone || params.get('view') === 'day' ? 'day' : 'week'
  const start = view === 'week' ? startOfWeek(date) : date
  const end = addDays(start, view === 'week' ? 7 : 1)

  const query = useCalendar(start, end)
  const actions = useActions()
  const { openId, open } = useOpenTask()
  const assistantOpen = useAssistantPanel().open
  const [draft, setDraft] = useState<EventDraft | null>(null)
  // A link can open an event, such as the one a reminder is about.
  const linked = useEvent(Number(params.get('event')) || null).data
  const [scheduling, setScheduling] = useState<Task | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [clash, setClash] = useState<Clash | null>(null)

  function show(changes: Record<string, string>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [name, value] of Object.entries(changes)) next.set(name, value)
        return next
      },
      { replace: true },
    )
  }

  /** Shows the day a block landed on, when it is not on screen. */
  function reveal(moment: string) {
    const day = moment.slice(0, 10)
    if (day < start || day >= end) show({ date: day })
  }

  function checkOverlap(kind: BlockKind, written: Written | null) {
    setClash(written?.conflicts.length ? { kind, id: written.id, conflicts: written.conflicts } : null)
  }

  function suggestedStart() {
    const now = localParts(new Date().toISOString(), meta.timezone)
    const nextHour = addMinutes(`${now.day}T${now.time.slice(0, 2)}:00`, 60)
    const day = start <= now.day && now.day < end ? now.day : start
    const opening = `${day}T${meta.work_start.slice(0, 5)}`
    return day === now.day && nextHour > opening ? nextHour : opening
  }

  function newEvent(from = suggestedStart(), to = addMinutes(from, 60)) {
    setDraft({ title: '', description: '', location: '', start_at: from, end_at: to })
  }

  async function move(block: Block, from: string, to: string, resized: boolean) {
    const written = block.event
      ? await actions.editEvent(block.event.id, { start_at: from, end_at: to }, 'Event moved')
      : await actions.placeTask(block.task!.id, {
          planned_date: from.slice(0, 10),
          start_time: from.slice(11),
          ...(resized && { duration_min: minutesBetween(from, to) }),
        })
    checkOverlap(block.kind, written)
    return written !== null
  }

  async function dropTask(id: number, from: string) {
    const [planned_date, start_time] = from.split('T')
    checkOverlap('task', await actions.placeTask(id, { planned_date, start_time }))
  }

  async function findSlot({ kind, id }: Clash) {
    const moved = await actions.moveToNextSlot(kind, id, meta.today)
    if (moved) reveal(moved)
  }

  const step = view === 'week' ? 7 : 1
  const title = view === 'week' ? formatDays(start, addDays(end, -1), meta.today) : formatLongDay(date)

  return (
    <div className="flex h-full min-h-120 gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 w-full font-heading text-2xl font-medium md:w-auto md:text-3xl">
            {title}
          </h1>
          <Button variant="outline" onClick={() => show({ date: meta.today })}>
            Today
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={`Previous ${view}`}
            onClick={() => show({ date: addDays(date, -step) })}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={`Next ${view}`}
            onClick={() => show({ date: addDays(date, step) })}
          >
            <ChevronRightIcon />
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {!phone && (
              <ToggleGroup
                type="single"
                variant="outline"
                aria-label="Calendar view"
                value={view}
                onValueChange={(value) => value && show({ view: value })}
              >
                <ToggleGroupItem value="day">Day</ToggleGroupItem>
                <ToggleGroupItem value="week">Week</ToggleGroupItem>
              </ToggleGroup>
            )}
            {!wide && (
              <Button
                variant="outline"
                size="icon"
                aria-label="Unscheduled tasks"
                onClick={() => setListOpen(true)}
              >
                <ListTodoIcon />
              </Button>
            )}
            <Button onClick={() => newEvent()} aria-label="New event">
              <PlusIcon data-icon="inline-start" />
              {phone ? 'Event' : 'New event'}
            </Button>
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <QueryState query={query}>
            {(calendar) => (
              <Grid
                calendar={calendar}
                date={date}
                view={view}
                meta={meta}
                onOpen={(block) =>
                  block.event ? setDraft(block.event) : open(block.task?.id ?? null)
                }
                onToggle={(task) => void actions.toggleDone(task)}
                onMove={move}
                onDropTask={(id, from) => void dropTask(id, from)}
                onCreate={newEvent}
              />
            )}
          </QueryState>
        </div>
      </div>

      {/* Only one panel sits on the right at a time. */}
      {wide && openId === null && !assistantOpen && (
        <aside aria-label="Unscheduled" className="flex w-64 shrink-0 flex-col gap-2 overflow-y-auto">
          <h2 className="font-heading text-xl">Unscheduled tasks</h2>
          <p className="text-xs text-muted-foreground">Drag onto the grid to schedule.</p>
          <UnscheduledTasks
            today={meta.today}
            draggable
            onOpen={(task) => open(task.id)}
            onSchedule={setScheduling}
          />
        </aside>
      )}
      <Sheet open={listOpen && !wide} onOpenChange={setListOpen}>
        <SheetContent aria-describedby={undefined} className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Unscheduled tasks</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
            <UnscheduledTasks
              today={meta.today}
              onOpen={(task) => {
                setListOpen(false)
                open(task.id)
              }}
              onSchedule={(task) => {
                setListOpen(false)
                setScheduling(task)
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      <EventDialog
        draft={draft ?? linked ?? null}
        onClose={() => {
          setDraft(null)
          setParams(
            (current) => {
              const next = new URLSearchParams(current)
              next.delete('event')
              return next
            },
            { replace: true },
          )
        }}
        onSaved={(written) => checkOverlap('event', written)}
      />
      <ScheduleDialog
        task={scheduling}
        start={suggestedStart()}
        onClose={() => setScheduling(null)}
        onSaved={(written, from) => {
          reveal(from)
          checkOverlap('task', written)
        }}
      />
      {clash && (
        <ConflictPopover
          key={`${clash.kind}-${clash.id}`}
          clash={clash}
          onClose={() => setClash(null)}
          onFindSlot={() => findSlot(clash)}
        />
      )}
    </div>
  )
}

function Grid({
  calendar,
  ...props
}: { calendar: Calendar } & Omit<Parameters<typeof CalendarGrid>[0], 'blocks'>) {
  const blocks = useMemo(() => toBlocks(calendar), [calendar])
  return <CalendarGrid blocks={blocks} {...props} />
}
