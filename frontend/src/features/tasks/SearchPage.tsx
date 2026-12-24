import { useSearchParams } from 'react-router'
import { QueryState } from '@/components/QueryState'
import { useTasks } from '@/lib/queries'
import { EmptyNote } from './EmptyNote'
import { Page } from './Page'
import { TaskRows } from './TaskRows'

export function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q') ?? ''
  const query = useTasks({ q })
  return (
    <Page title="Search" note={`Titles containing "${q}"`}>
      <QueryState query={query}>
        {(tasks) =>
          tasks.length ? (
            <TaskRows tasks={tasks} label="Results" />
          ) : (
            <EmptyNote>No task titles match.</EmptyNote>
          )
        }
      </QueryState>
    </Page>
  )
}
