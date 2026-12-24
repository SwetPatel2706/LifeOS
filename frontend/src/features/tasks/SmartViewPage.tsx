import { QueryState } from '@/components/QueryState'
import type { View } from '@/lib/api'
import { formatLongDay } from '@/lib/format'
import { useMeta, useTasks } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { AddRow } from './AddRow'
import { EmptyNote } from './EmptyNote'
import { Page } from './Page'
import { TaskRows } from './TaskRows'

type SmartView = Exclude<View, 'today' | 'missed' | 'unscheduled'>

const views: Record<SmartView, { title: string; empty: string }> = {
  upcoming: { title: 'Upcoming', empty: 'No unfinished tasks are due after today.' },
  overdue: { title: 'Overdue', empty: 'Nothing is overdue.' },
  completed: { title: 'Completed', empty: 'Finished tasks show up here.' },
  all: { title: 'All Tasks', empty: 'No tasks yet. Add your first one above.' },
}

export function SmartViewPage({ view }: { view: SmartView }) {
  const query = useTasks({ view })
  const { addTask } = useActions()
  const { title, empty } = views[view]
  return (
    <Page title={title}>
      {view === 'all' && <AddRow label="Add a task" onAdd={(title) => addTask({ title })} />}
      <QueryState query={query}>
        {(tasks) =>
          tasks.length ? <TaskRows tasks={tasks} label={title} /> : <EmptyNote>{empty}</EmptyNote>
        }
      </QueryState>
    </Page>
  )
}

/** A plain list until the timeline arrives in phase 4. */
export function TodayPage() {
  const today = useMeta().data?.today
  const planned = useTasks({ view: 'today' })
  const overdue = useTasks({ view: 'overdue' })
  const missed = useTasks({ view: 'missed' })
  const { addTask } = useActions()
  const late = [
    ...(overdue.data?.filter((task) => task.planned_date !== today) ?? []),
    ...(missed.data ?? []),
  ]

  return (
    <Page title="Today" note={today && formatLongDay(today)}>
      <AddRow
        label="Add a task for today"
        onAdd={(title) => addTask({ title, planned_date: today })}
      />
      <QueryState query={planned}>
        {(tasks) =>
          tasks.length ? (
            <TaskRows tasks={tasks} label="Planned today" />
          ) : (
            <EmptyNote>Nothing planned for today.</EmptyNote>
          )
        }
      </QueryState>
      {late.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-heading text-xl">Overdue and missed</h2>
          <TaskRows tasks={late} label="Overdue and missed" />
        </section>
      )}
    </Page>
  )
}
