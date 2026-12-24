import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { useAsk } from '@/components/ask'
import { api, ApiError, type Task, type TaskFields, type Written } from './api'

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

    async function done(written: Written, message: string) {
      await refresh()
      const changeSetId = written.change_set_id
      if (changeSetId === null) return
      toast(message, { action: { label: 'Undo', onClick: () => void undo(changeSetId) } })
    }

    /** Resolves to true when the write succeeded, so forms know whether to clear. */
    async function run(write: () => Promise<Written>, message: string) {
      try {
        await done(await write(), message)
        return true
      } catch (error) {
        fail(error)
        return false
      }
    }

    async function toggleDone(task: Task) {
      const status = task.status === 'done' ? 'todo' : 'done'
      const message = status === 'done' ? 'Completed' : 'Reopened'
      try {
        await done(await api.updateTask(task.id, { status }), message)
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'open_subtasks') return fail(error)
        const choice = await ask({
          title: 'Unfinished subtasks',
          message: `"${task.title}" has ${error.details.count} unfinished. Complete them too?`,
          choices: [
            { value: 'only', label: 'Only this task', variant: 'outline' },
            { value: 'all', label: 'Complete all' },
          ],
        })
        if (!choice) return
        await run(
          () => api.updateTask(task.id, { status, complete_subtasks: choice === 'all' }),
          message,
        )
      }
    }

    return {
      undo,
      toggleDone,
      addTask: (fields: TaskFields) => run(() => api.createTask(fields), 'Task added'),
      editTask: (id: number, fields: TaskFields) => run(() => api.updateTask(id, fields), 'Saved'),
      deleteTask: (id: number) => run(() => api.deleteTask(id), 'Task deleted'),
      addList: (name: string) => run(() => api.createList(name), 'List created'),
      renameList: (id: number, name: string) =>
        run(() => api.renameList(id, name), 'List renamed'),
      deleteList: (id: number, tasks: 'move' | 'delete') =>
        run(() => api.deleteList(id, tasks), 'List deleted'),
    }
  }, [client, ask])
}
