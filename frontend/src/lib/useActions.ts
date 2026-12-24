import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { useAsk } from '@/components/ask'
import { api, ApiError, type BlockKind, type EventFields, type Plan, type PlanRequest, type Reminder, type ReminderTarget, type Settings, type Snooze, type Task, type TaskFields, type Written } from './api'
import { formatMoment, formatOverlap } from './format'

/** Every write the screens can make: refresh, then offer Undo. */
export function useActions() {
  const client = useQueryClient()
  const ask = useAsk()

  return useMemo(() => {
    const refresh = () => client.invalidateQueries()

    const fail = (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Something went wrong.')
      void refresh()
    }

    async function undo(changeSetId: number) {
      try {
        try {
          await api.undo(changeSetId)
        } catch (error) {
          if (!(error instanceof ApiError) || error.code !== 'changed_since') throw error
          const items = (error.details.items as string[]).join(', ')
          const choice = await ask({
            title: 'Changed since then',
            message: `${error.message} Affected: ${items}.`,
            choices: [{ value: 'force', label: 'Undo anyway', variant: 'destructive' }],
          })
          if (!choice) return
          await api.undo(changeSetId, true)
        }
        await refresh()
        toast('Undone')
      } catch (error) {
        fail(error)
      }
    }

    async function done(written: Written, message: string, showOverlap = true) {
      await refresh()
      const changeSetId = written.change_set_id
      if (changeSetId === null) return
      const overlap = written.conflicts.length ? `. ${formatOverlap(written.conflicts)}` : ''
      toast(message + (showOverlap ? overlap : ''), { action: { label: 'Undo', onClick: () => void undo(changeSetId) } })
    }

    /** Resolves to null when the write failed, so forms know whether to clear. */
    async function run(write: () => Promise<Written>, message: string, showOverlap = true) {
      try {
        const written = await write()
        await done(written, message, showOverlap)
        return written
      } catch (error) {
        fail(error)
        return null
      }
    }

    /** Runs a write that finishes a task, and asks what to do with unfinished subtasks. */
    async function finish(
      title: string,
      write: (completeSubtasks?: boolean) => Promise<Written>,
      message: string,
    ) {
      try {
        await done(await write(), message)
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'open_subtasks') return fail(error)
        const choice = await ask({
          title: 'Unfinished subtasks',
          message: `"${title}" has ${error.details.count} unfinished. Complete them too?`,
          choices: [
            { value: 'only', label: 'Only this task', variant: 'outline' },
            { value: 'all', label: 'Complete all' },
          ],
        })
        if (!choice) return
        await run(() => write(choice === 'all'), message)
      }
    }

    function toggleDone(task: Task) {
      const status = task.status === 'done' ? 'todo' : 'done'
      return finish(
        task.title,
        (complete_subtasks) => api.updateTask(task.id, { status, complete_subtasks }),
        status === 'done' ? 'Completed' : 'Reopened',
      )
    }

    /** Without a time it is the default one. "choose" means there is none, so the user must say. */
    async function setReminder(target: ReminderTarget, remindAt?: string) {
      try {
        await done(await api.setReminder(target, remindAt), 'Reminder set')
        return 'set'
      } catch (error) {
        if (!remindAt && error instanceof ApiError && error.code === 'choose_time') return 'choose'
        fail(error)
        return 'failed'
      }
    }

    // The calendar shows overlaps in its own popover, so these leave them out of the message.
    const placeTask = (id: number, fields: TaskFields, message = 'Task scheduled') =>
      run(() => api.updateTask(id, fields), message, false)
    const editEvent = (id: number, fields: EventFields, message = 'Event saved') =>
      run(() => api.updateEvent(id, fields), message, false)

    /** Moves a block to the next free time. Resolves to the new start, or null. */
    async function moveToNextSlot(kind: BlockKind, id: number, today: string) {
      try {
        const slot = await api.nextSlot(kind, id)
        if (!slot) {
          toast('No free slot that long in the next 14 days.')
          return null
        }
        const [day, time] = slot.start.split('T')
        const message = `Moved to ${formatMoment(day, time, today)}`
        const written =
          kind === 'event'
            ? await editEvent(id, { start_at: slot.start, end_at: slot.end }, message)
            : await placeTask(id, { planned_date: day, start_time: time }, message)
        return written && slot.start
      } catch (error) {
        fail(error)
        return null
      }
    }

    /** Only a suggestion: nothing is saved until it is applied. */
    async function proposePlan(request: PlanRequest) {
      try {
        return await api.proposePlan(request)
      } catch (error) {
        fail(error)
        return null
      }
    }

    /** "changed" means the day is no longer the one the plan was made for. */
    async function applyPlan(plan: Plan, tomorrow: number[]) {
      try {
        await done(await api.applyPlan(plan.id!, tomorrow), 'Plan applied')
        return 'applied'
      } catch (error) {
        if (error instanceof ApiError && error.code === 'plan_changed') {
          await refresh()
          return 'changed'
        }
        fail(error)
        return 'failed'
      }
    }

    return {
      undo,
      proposePlan,
      applyPlan,
      placeTask,
      editEvent,
      moveToNextSlot,
      addEvent: (fields: EventFields & { remind?: boolean }) => run(() => api.createEvent(fields), 'Event added', false),
      deleteEvent: (id: number) => run(() => api.deleteEvent(id), 'Event deleted'),
      toggleDone,
      addTask: (fields: TaskFields) => run(() => api.createTask(fields), 'Task added'),
      editTask: (id: number, fields: TaskFields) => run(() => api.updateTask(id, fields), 'Saved'),
      setReminder,
      removeReminder: (id: number) => run(() => api.deleteReminder(id), 'Reminder removed'),
      finishReminder: ({ id, title, task_id }: Reminder) =>
        finish(
          title,
          (completeSubtasks) => api.finishReminder(id, completeSubtasks),
          task_id ? 'Completed' : 'Reminder closed',
        ),
      snoozeReminder: (id: number, until: Snooze) =>
        run(() => api.snoozeReminder(id, until), 'Snoozed'),
      editSettings: (fields: Partial<Settings>) =>
        run(() => api.updateSettings(fields), 'Settings saved'),
      deleteTask: (id: number) => run(() => api.deleteTask(id), 'Task deleted'),
      addList: (name: string) => run(() => api.createList(name), 'List created'),
      renameList: (id: number, name: string) =>
        run(() => api.renameList(id, name), 'List renamed'),
      deleteList: (id: number, tasks: 'move' | 'delete') =>
        run(() => api.deleteList(id, tasks), 'List deleted'),
    }
  }, [client, ask])
}
