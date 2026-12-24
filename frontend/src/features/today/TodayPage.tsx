import { useState } from 'react'
import { QueryState } from '@/components/QueryState'
import type { Meta } from '@/lib/api'
import { addDays, formatLongDay } from '@/lib/format'
import { useCalendar, useMeta, useTasks } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { inOrder, toBlocks } from '../calendar/blocks'
import { ConflictPopover, type Clash } from '../calendar/ConflictPopover'
import { EventDialog, type EventDraft } from '../calendar/EventDialog'
import { AddRow } from '../tasks/AddRow'
import { EmptyNote } from '../tasks/EmptyNote'
import { Page } from '../tasks/Page'
import { TaskRows } from '../tasks/TaskRows'
import { useOpenTask } from '../tasks/useOpenTask'
import { Timeline } from './Timeline'

export function TodayPage() {
  return <QueryState query={useMeta()}>{(meta) => <Today meta={meta} />}</QueryState>
}

function Today({ meta: { today } }: { meta: Meta }) {
  const calendar = useCalendar(today, addDays(today, 1))
  const planned = useTasks({ view: 'today' })
  const attention = useTasks({ view: 'attention' })
  const { addTask, toggleDone, moveToNextSlot } = useActions()
  const { open } = useOpenTask()
  const [draft, setDraft] = useState<EventDraft | null>(null)
  const [clash, setClash] = useState<Clash | null>(null)

  const anytime = planned.data?.filter((task) => task.start_time === null)
  const nothing =
    calendar.data && !calendar.data.events.length && !calendar.data.tasks.length && !anytime?.length

  return (
    <Page title="Today" note={formatLongDay(today)}>
      <AddRow
        label="Add a task for today"
        onAdd={(title) => addTask({ title, planned_date: today })}
      />
      {nothing && planned.data && <EmptyNote>Nothing planned for today.</EmptyNote>}
      <QueryState query={calendar}>
        {(data) => {
          const blocks = inOrder(toBlocks(data))
          return (
            blocks.length > 0 && (
              <Timeline
                blocks={blocks}
                today={today}
                onOpen={(block) =>
                  block.event ? setDraft(block.event) : open(block.task?.id ?? null)
                }
                onToggle={(task) => void toggleDone(task)}
              />
            )
          )
        }}
      </QueryState>
      <QueryState query={planned}>
        {() =>
          !!anytime?.length && (
            <section className="flex flex-col gap-2">
              <h2 className="font-heading text-xl">Anytime today</h2>
              <TaskRows tasks={anytime} label="Anytime today" />
            </section>
          )
        }
      </QueryState>
      <QueryState query={attention}>
        {(tasks) =>
          tasks.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-heading text-xl">Needs attention</h2>
              <TaskRows tasks={tasks} label="Needs attention" />
            </section>
          )
        }
      </QueryState>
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
    </Page>
  )
}
