import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AskProvider } from '@/components/AskProvider'
import { Skeleton } from '@/components/ui/skeleton'
import { Toaster } from '@/components/ui/sonner'
import { queryClient } from '@/lib/queryClient'
import { ActivityPage } from './features/activity/ActivityPage'
import { ListsPage } from './features/shell/ListsPage'
import { Shell } from './features/shell/Shell'
import { EmptyNote } from './features/tasks/EmptyNote'
import { ListPage } from './features/tasks/ListPage'
import { Page } from './features/tasks/Page'
import { SearchPage } from './features/tasks/SearchPage'
import { SmartViewPage } from './features/tasks/SmartViewPage'
import { TodayPage } from './features/today/TodayPage'

// The calendar and chat libraries are large, so each loads only when it is opened.
const CalendarPage = lazy(() => import('./features/calendar/CalendarPage'))

const AssistantPage = lazy(() => import('./features/assistant/AssistantPage'))

function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <Page title={title}>
      <EmptyNote>{`Coming in phase ${phase}.`}</EmptyNote>
    </Page>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AskProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<TodayPage />} />
              <Route path="lists" element={<ListsPage />} />
              <Route path="lists/:listId" element={<ListPage />} />
              <Route path="upcoming" element={<SmartViewPage view="upcoming" />} />
              <Route path="overdue" element={<SmartViewPage view="overdue" />} />
              <Route path="completed" element={<SmartViewPage view="completed" />} />
              <Route path="all" element={<SmartViewPage view="all" />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="activity" element={<ActivityPage />} />
              <Route path="calendar" element={
                  <Suspense fallback={<Skeleton className="h-full" />}>
                    <CalendarPage />
                  </Suspense>
                } />
              <Route path="assistant" element={
                  <Suspense fallback={<Skeleton className="h-full" />}>
                    <AssistantPage />
                  </Suspense>
                } />
              <Route path="settings" element={<ComingSoon title="Settings" phase={5} />} />
              <Route path="*" element={<Page title="Not found"><EmptyNote>There is nothing here.</EmptyNote></Page>} />
            </Route>
          </Routes>
        </AskProvider>
      </BrowserRouter>
      <Toaster position="bottom-center" mobileOffset={{ bottom: 72 }} />
    </QueryClientProvider>
  )
}
