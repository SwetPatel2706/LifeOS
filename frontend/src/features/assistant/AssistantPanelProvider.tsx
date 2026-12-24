import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useLists, useTaskTitle } from '@/lib/queries'
import { useOpenTask } from '../tasks/useOpenTask'
import { AssistantPanelContext, type Viewing } from './panel'

const pages: Record<string, Viewing> = {
  '/': { kind: 'today', label: 'Today' },
  '/calendar': { kind: 'calendar', label: 'Calendar' },
  '/upcoming': { kind: 'upcoming', label: 'Upcoming' },
  '/overdue': { kind: 'overdue', label: 'Overdue' },
  '/completed': { kind: 'completed', label: 'Completed' },
  '/all': { kind: 'all', label: 'All Tasks' },
}

export function AssistantPanelProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { openId, open: openTask } = useOpenTask()
  const lists = useLists().data
  const [open, setOpen] = useState(false)
  const [focusSignal, setFocusSignal] = useState(0)
  // The task that was open when the assistant took its place, until the page changes.
  const [task, setTask] = useState<{ id: number; pathname: string } | null>(null)
  const [dismissed, setDismissed] = useState('')

  const taskId = task?.pathname === pathname ? task.id : null
  const taskTitle = useTaskTitle(taskId)
  const list = lists?.find((each) => pathname === `/lists/${each.id}`)
  const page = list ? { kind: 'list', id: list.id, label: list.name } : pages[pathname]
  const shown = taskId && taskTitle ? { kind: 'task', id: taskId, label: taskTitle } : page
  const key = shown ? `${pathname} ${shown.kind} ${shown.id ?? ''}` : ''
  const viewing = shown && key !== dismissed ? shown : null

  const show = useCallback(() => {
    setFocusSignal((count) => count + 1)
    if (pathname === '/assistant') return
    if (openId !== null) {
      setTask({ id: openId, pathname })
      openTask(null)
    }
    setOpen(true)
  }, [pathname, openId, openTask])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      show()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [show])

  const state = useMemo(
    () => ({
      open: open && pathname !== '/assistant',
      show,
      close: () => setOpen(false),
      viewing,
      dismissViewing: () => setDismissed(key),
      focusSignal,
    }),
    // The label is part of what is shown, so a renamed list updates the chip.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [open, pathname, show, key, viewing?.label, focusSignal, dismissed],
  )
  return <AssistantPanelContext value={state}>{children}</AssistantPanelContext>
}
