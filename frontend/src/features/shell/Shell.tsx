import {
  CalendarDaysIcon,
  CalendarIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  HistoryIcon,
  InboxIcon,
  LayoutListIcon,
  ListIcon,
  ListTodoIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  type LucideIcon,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLists, useMeta } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { cn } from '@/lib/utils'
import { AssistantPanelProvider } from '../assistant/AssistantPanelProvider'
import { useAssistantPanel } from '../assistant/panel'
import { ReminderBell } from '../reminders/ReminderBell'
import { ReminderPopup } from '../reminders/ReminderPopup'
import { ListNameDialog } from '../tasks/ListNameDialog'
import { TaskDetailPanel } from '../tasks/TaskDetailPanel'
import { useOpenTask } from '../tasks/useOpenTask'

const AssistantPanel = lazy(() => import('../assistant/AssistantPanel'))

const titles: Record<string, string> = {
  '/': 'Today',
  '/calendar': 'Calendar',
  '/assistant': 'Assistant',
  '/upcoming': 'Upcoming',
  '/overdue': 'Overdue',
  '/completed': 'Completed',
  '/all': 'All Tasks',
  '/lists': 'Lists',
  '/search': 'Search',
  '/activity': 'Activity',
  '/settings': 'Settings',
}

export function Shell() {
  return (
    <AssistantPanelProvider>
      <Layout />
    </AssistantPanelProvider>
  )
}

function Layout() {
  const { openId } = useOpenTask()
  const assistant = useAssistantPanel()
  const { pathname } = useLocation()
  const list = useLists().data?.find((each) => pathname === `/lists/${each.id}`)
  const title = list?.name ?? titles[pathname]
  useEffect(() => {
    document.title = title ? `${title} · LifeOS` : 'LifeOS'
  }, [title])

  return (
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#content"
        className="sr-only font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-3"
        onClick={(event) => {
          // The address stays as it is.
          event.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <main
            id="content"
            tabIndex={-1}
            className="min-w-0 flex-1 overflow-y-auto p-4 outline-none md:p-6"
          >
            <ErrorBoundary key={pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
          {/* One right panel at a time: closing the task goes back to the assistant. */}
          {openId !== null ? (
            <TaskDetailPanel key={openId} id={openId} />
          ) : (
            assistant.open && (
              <Suspense fallback={null}>
                <AssistantPanel />
              </Suspense>
            )
          )}
        </div>
        <BottomNav />
      </div>
      <ReminderPopup besidePanel={openId !== null || assistant.open} />
    </div>
  )
}

function NavItem({
  to,
  icon: Icon,
  label,
  count,
  tone,
}: {
  to: string
  icon: LucideIcon
  label: string
  count?: number
  tone?: string
}) {
  return (
    <NavLink
      to={to}
      title={label}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center justify-center gap-2 rounded-sm px-2 wide:min-h-9 wide:justify-start',
          isActive ? 'bg-primary-container font-medium' : 'hover:bg-muted',
        )
      }
    >
      <Icon className={cn('size-4 shrink-0 text-muted-foreground', tone)} aria-hidden="true" />
      <span className="sr-only min-w-0 flex-1 truncate wide:not-sr-only">{label}</span>
      {!!count && <span className="hidden text-xs text-muted-foreground wide:block">{count}</span>}
    </NavLink>
  )
}

function Sidebar() {
  const counts = useMeta().data?.counts
  const lists = useLists()
  const { addList } = useActions()
  const [adding, setAdding] = useState(false)

  return (
    <aside className="hidden w-16 shrink-0 flex-col gap-4 overflow-y-auto border-r p-2 md:flex wide:w-60 wide:p-4">
      <p className="text-center font-heading text-2xl wide:text-left">
        <span className="wide:hidden">L</span>
        <span className="hidden wide:inline">LifeOS</span>
      </p>
      <nav aria-label="Main" className="flex flex-col gap-1">
        <NavItem to="/" icon={SunIcon} label="Today" />
        <NavItem to="/calendar" icon={CalendarIcon} label="Calendar" />
        <NavItem to="/assistant" icon={SparklesIcon} label="Assistant" tone="text-ai" />
      </nav>
      <nav aria-label="Smart views" className="flex flex-col gap-1 border-t pt-2">
        <NavItem to="/upcoming" icon={CalendarDaysIcon} label="Upcoming" count={counts?.upcoming} />
        <NavItem to="/overdue" icon={CircleAlertIcon} label="Overdue" count={counts?.overdue} />
        <NavItem to="/completed" icon={CircleCheckIcon} label="Completed" />
        <NavItem to="/all" icon={LayoutListIcon} label="All Tasks" />
      </nav>
      <nav aria-label="Lists" className="flex flex-col gap-1 border-t pt-2">
        {lists.data?.map((list) => (
          <NavItem
            key={list.id}
            to={`/lists/${list.id}`}
            icon={list.is_inbox ? InboxIcon : ListIcon}
            label={list.name}
            count={list.open_count}
          />
        ))}
        {lists.isError && (
          <Button variant="ghost" onClick={() => void lists.refetch()}>
            Retry lists
          </Button>
        )}
        <Button variant="ghost" className="wide:justify-start" onClick={() => setAdding(true)}>
          <PlusIcon data-icon="inline-start" />
          <span className="sr-only wide:not-sr-only">New list</span>
        </Button>
      </nav>
      <nav aria-label="More" className="mt-auto flex flex-col gap-1 border-t pt-2">
        <NavItem to="/activity" icon={HistoryIcon} label="Activity" />
        <NavItem to="/settings" icon={SettingsIcon} label="Settings" />
      </nav>
      <ListNameDialog open={adding} onOpenChange={setAdding} title="New list" onSave={addList} />
    </aside>
  )
}

function TopBar() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const assistant = useAssistantPanel()

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q')).trim()
    if (q) void navigate(`/search?${new URLSearchParams({ q })}`)
  }

  return (
    <header className="flex items-center justify-between gap-4 border-b px-4 py-2 md:px-6">
      <form role="search" onSubmit={search} className="relative max-w-md flex-1">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          key={params.get('q')}
          type="search"
          name="q"
          defaultValue={params.get('q') ?? ''}
          aria-label="Search tasks"
          placeholder="Search tasks"
          className="bg-card pl-9"
        />
      </form>
      <div className="flex items-center gap-2">
        <ReminderBell />
        {pathname !== '/assistant' && (
        <Button
          variant="outline"
          aria-expanded={assistant.open}
          aria-keyshortcuts="Control+K"
          title="Assistant (Ctrl+K)"
          onClick={assistant.open ? assistant.close : assistant.show}
          className="border-ai bg-ai-container"
        >
          <SparklesIcon data-icon="inline-start" className="text-ai" />
          <span className="max-md:sr-only">Assistant</span>
        </Button>
        )}
      </div>
    </header>
  )
}

const tabs = [
  { to: '/', label: 'Today', icon: SunIcon },
  { to: '/calendar', label: 'Calendar', icon: CalendarIcon },
  { to: '/lists', label: 'Lists', icon: ListTodoIcon },
  { to: '/assistant', label: 'Assistant', icon: SparklesIcon },
]

function BottomNav() {
  return (
    <nav aria-label="Tabs" className="grid grid-cols-4 border-t pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'flex min-h-14 flex-col items-center justify-center gap-1 text-xs',
              isActive ? 'font-medium text-primary' : 'text-muted-foreground',
            )
          }
        >
          <Icon className="size-5" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
