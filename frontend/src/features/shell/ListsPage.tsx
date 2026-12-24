import {
  CalendarDaysIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  HistoryIcon,
  InboxIcon,
  LayoutListIcon,
  ListIcon,
  PlusIcon,
  SettingsIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { useLists, useMeta } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { ListNameDialog } from '../tasks/ListNameDialog'
import { Page } from '../tasks/Page'

/** The phone's Lists tab: everything the sidebar holds on a wider screen. */
export function ListsPage() {
  const counts = useMeta().data?.counts
  const lists = useLists()
  const { addList } = useActions()
  const [adding, setAdding] = useState(false)
  const views = [
    { to: '/upcoming', label: 'Upcoming', icon: CalendarDaysIcon, count: counts?.upcoming },
    { to: '/overdue', label: 'Overdue', icon: CircleAlertIcon, count: counts?.overdue },
    { to: '/completed', label: 'Completed', icon: CircleCheckIcon },
    { to: '/all', label: 'All Tasks', icon: LayoutListIcon },
  ]

  return (
    <Page title="Lists">
      <nav aria-label="Smart views" className="grid grid-cols-2 gap-2">
        {views.map(({ to, label, icon: Icon, count }) => (
          <Link key={to} to={to} className="flex min-h-16 flex-col gap-2 rounded-md border bg-card p-3">
            <span className="flex justify-between text-muted-foreground">
              <Icon className="size-4" aria-hidden="true" />
              {!!count && <span className="text-xs">{count}</span>}
            </span>
            <span className="font-semibold">{label}</span>
          </Link>
        ))}
      </nav>
      <QueryState query={lists}>
        {(data) => (
          <ul aria-label="Your lists" className="divide-y rounded-md border bg-card">
            {data.map((list) => (
              <li key={list.id}>
                <Link to={`/lists/${list.id}`} className="flex min-h-14 items-center gap-3 px-3">
                  {list.is_inbox ? (
                    <InboxIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <ListIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate font-semibold">{list.name}</span>
                  <span className="text-xs text-muted-foreground">{list.open_count}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <Button variant="outline" onClick={() => setAdding(true)}>
        <PlusIcon data-icon="inline-start" />
        New list
      </Button>
      <Button variant="ghost" asChild>
        <Link to="/activity">
          <HistoryIcon data-icon="inline-start" />
          Activity
        </Link>
      </Button>
      <Button variant="ghost" asChild>
        <Link to="/settings">
          <SettingsIcon data-icon="inline-start" />
          Settings
        </Link>
      </Button>
      <ListNameDialog open={adding} onOpenChange={setAdding} title="New list" onSave={addList} />
    </Page>
  )
}
