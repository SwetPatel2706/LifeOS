import type { Task } from '@/lib/api'
import { useMeta } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { TaskRow } from './TaskRow'
import { useOpenTask } from './useOpenTask'

type Props = { tasks: Task[]; label: string; hideParent?: boolean }

export function TaskRows({ tasks, label, hideParent }: Props) {
  const today = useMeta().data?.today ?? ''
  const { toggleDone } = useActions()
  const { openId, open } = useOpenTask()
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={hideParent ? { ...task, parent_title: null } : task}
          today={today}
          selected={openId === task.id}
          onToggle={() => void toggleDone(task)}
          onOpen={() => open(task.id)}
        />
      ))}
    </ul>
  )
}
