import FullCalendar, { type EventInput } from '@fullcalendar/react'
import interactionPlugin from '@fullcalendar/react/interaction'
import '@fullcalendar/react/skeleton.css'
import themePlugin from '@fullcalendar/react/themes/classic'
import '@fullcalendar/react/themes/classic/palette.css'
import '@fullcalendar/react/themes/classic/theme.css'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import { TriangleAlertIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import type { Meta, Task } from '@/lib/api'
import { formatWeekday, localParts } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Block } from './blocks'
import './calendar.css'

type Props = {
  blocks: Block[]
  date: string
  view: 'day' | 'week'
  meta: Meta
  onOpen: (block: Block) => void
  onToggle: (task: Task) => void
  /** Resolves to false when the move was not saved, and the block goes back. */
  onMove: (block: Block, start: string, end: string, resized: boolean) => Promise<boolean>
  onDropTask: (taskId: number, start: string) => void
  onCreate: (start: string, end?: string) => void
}

const views = { day: 'timeGridDay', week: 'timeGridWeek' }

// The grid is told every time is UTC, so it shows wall-clock times as they are,
// whatever timezone the browser is in.
const clock = (date: Date) => date.toISOString().slice(11, 16)
const wallClock = (date: Date) => date.toISOString().slice(0, 16)

export function CalendarGrid(props: Props) {
  const { blocks, date, view, meta } = props
  const calendar = useRef<ComponentRef<typeof FullCalendar>>(null)

  useEffect(() => {
    // Outside React's commit, because the calendar renders synchronously.
    queueMicrotask(() => calendar.current?.getApi().changeView(views[view], date))
  }, [view, date])

  const events = useMemo<EventInput[]>(
    () =>
      blocks.map((block) => ({
        id: block.key,
        title: block.title,
        start: block.start,
        end: block.end,
        editable: !block.done,
        extendedProps: { block },
      })),
    [blocks],
  )

  async function moved(
    info: { event: { start: Date | null; end: Date | null; extendedProps: object }; revert: () => void },
    resized: boolean,
  ) {
    const { block } = info.event.extendedProps as { block: Block }
    const { start, end } = info.event
    if (!start || !end) return info.revert()
    if (!(await props.onMove(block, wallClock(start), wallClock(end), resized))) info.revert()
  }

  return (
    <FullCalendar
      ref={calendar}
      plugins={[themePlugin, timeGridPlugin, interactionPlugin]}
      initialView={views[view]}
      initialDate={date}
      headerToolbar={false}
      height="100%"
      timeZone="UTC"
      now={() => {
        const { day, time } = localParts(new Date().toISOString(), meta.timezone)
        return `${day}T${time}`
      }}
      nowIndicator
      firstDay={1}
      allDaySlot={false}
      businessHours={{
        daysOfWeek: meta.working_days.map((day) => day % 7),
        startTime: meta.work_start,
        endTime: meta.work_end,
      }}
      scrollTime="08:00"
      scrollTimeReset={false}
      slotDuration="00:30"
      snapDuration="00:15"
      slotEventOverlap={false}
      slotMinHeight={28}
      slotHeaderInterval="01:00"
      slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      dayHeaderContent={(info) => formatWeekday(info.date.toISOString().slice(0, 10))}
      events={events}
      // The title is the button. A block that is one itself could not hold a checkbox.
      eventInteractive={false}
      eventClass={({ event }) => blockClass(event.extendedProps.block as Block | undefined)}
      eventInnerClass="overflow-clip"
      eventContent={({ event }) => (
        <BlockContent
          title={event.title}
          // From the calendar, not the block, so it follows a drag.
          time={event.start && event.end ? `${clock(event.start)}–${clock(event.end)}` : ''}
          block={event.extendedProps.block as Block | undefined}
          onToggle={props.onToggle}
        />
      )}
      eventClick={({ event, jsEvent }) => {
        if ((jsEvent.target as HTMLElement).closest('[role=checkbox]')) return
        props.onOpen(event.extendedProps.block as Block)
      }}
      eventDrop={(info) => void moved(info, false)}
      eventResize={(info) => void moved(info, true)}
      eventAllow={(span, event) =>
        // A task lasts a day at most.
        (event?.extendedProps.block as Block | undefined)?.kind !== 'task' ||
        span.end.getTime() - span.start.getTime() <= 86_400_000
      }
      droppable
      eventReceive={(info) => {
        const { start, extendedProps } = info.event
        info.revert()
        if (start) props.onDropTask(extendedProps.taskId as number, wallClock(start))
      }}
      dateClick={({ date }) => props.onCreate(wallClock(date))}
      selectable
      selectMirror
      selectMinDistance={8}
      select={({ start, end, view }) => {
        view.calendar.unselect()
        props.onCreate(wallClock(start), wallClock(end))
      }}
    />
  )
}

/** Styled in calendar.css, because the library's own styles win over utility classes. */
function blockClass(block?: Block) {
  return cn(
    'cal-block',
    block?.kind === 'task' && 'cal-task',
    block?.overlaps && 'cal-overlaps',
    block?.done && 'cal-done',
  )
}

function BlockContent({
  title,
  time,
  block,
  onToggle,
}: {
  title: string
  time: string
  block?: Block
  onToggle: (task: Task) => void
}) {
  const task = block?.task
  return (
    <div
      data-block={block?.key}
      className="@container h-full w-full min-w-0 overflow-hidden text-xs leading-4"
    >
      <div className="flex gap-1 p-1">
        {task && (
          // Too narrow for both: the title stays, and the task can be completed from its panel.
          <span className="hidden size-6 shrink-0 justify-center @min-[5rem]:flex">
            <Checkbox
              checked={block.done}
              onCheckedChange={() => onToggle(task)}
              aria-label={block.done ? `Reopen ${title}` : `Complete ${title}`}
            />
          </span>
        )}
        {/* Its click reaches the calendar, which opens the block. */}
        <button
          type="button"
          className="min-h-6 min-w-0 flex-1 self-start rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={cn('block font-medium wrap-anywhere', block?.done && 'line-through')}>
            {block?.overlaps && (
              <>
                <TriangleAlertIcon className="mr-1 inline size-3 text-warning" aria-hidden="true" />
                <span className="sr-only">Overlaps: </span>
              </>
            )}
            {title}
          </span>
          <span className="block text-muted-foreground">{time}</span>
          {block?.event?.location && (
            <span className="block break-words text-muted-foreground">{block.event.location}</span>
          )}
        </button>
      </div>
    </div>
  )
}
