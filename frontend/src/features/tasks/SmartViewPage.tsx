import { QueryState } from '@/components/QueryState'
import type { View } from '@/lib/api'
import { useTasks } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { AddRow } from './AddRow'
import { EmptyNote } from './EmptyNote'
import { Page } from './Page'
import { TaskRows } from './TaskRows'

type SmartView = Exclude<View, 'today' | 'attention' | 'unscheduled'>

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
