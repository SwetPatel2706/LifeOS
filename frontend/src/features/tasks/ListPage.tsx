import { ChevronDownIcon, ChevronRightIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAsk } from '@/components/ask'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import type { TaskList } from '@/lib/api'
import { useLists, useTasks } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { AddRow } from './AddRow'
import { EmptyNote } from './EmptyNote'
import { ListNameDialog } from './ListNameDialog'
import { Page } from './Page'
import { TaskRows } from './TaskRows'

export function ListPage() {
  const id = Number(useParams().listId)
  return (
    <QueryState query={useLists()}>
      {(lists) => {
        const list = lists.find((candidate) => candidate.id === id)
        return list ? <ListTasks key={id} list={list} /> : <EmptyNote>This list does not exist.</EmptyNote>
      }}
    </QueryState>
  )
}

function ListTasks({ list }: { list: TaskList }) {
  const query = useTasks({ list_id: list.id })
  const actions = useActions()
  const ask = useAsk()
  const navigate = useNavigate()
  const [showDone, setShowDone] = useState(false)
  const [renaming, setRenaming] = useState(false)

  async function remove() {
    const count = list.total_count
    const holds = `"${list.name}" holds ${count} ${count === 1 ? 'task' : 'tasks'}.`
    const choice = await ask<'move' | 'delete'>({
      title: 'Delete list?',
      message: holds,
      choices: count
        ? [
            { value: 'delete', label: 'Delete tasks too', variant: 'destructive' },
            { value: 'move', label: 'Move tasks to Inbox' },
          ]
        : [{ value: 'move', label: 'Delete list', variant: 'destructive' }],
    })
    if (choice && (await actions.deleteList(list.id, choice))) void navigate('/lists')
  }

  return (
    <Page
      title={list.name}
      note={`${list.open_count} to do`}
      actions={
        !list.is_inbox && (
          <div className="flex gap-2">
            <Button variant="outline" size="icon" aria-label="Rename list" onClick={() => setRenaming(true)}>
              <PencilIcon />
            </Button>
            <Button variant="outline" size="icon" aria-label="Delete list" onClick={() => void remove()}>
              <Trash2Icon />
            </Button>
          </div>
        )
      }
    >
      <AddRow
        label={`Add a task to ${list.name}`}
        onAdd={(title) => actions.addTask({ title, list_id: list.id })}
      />
      <QueryState query={query}>
        {(tasks) => {
          const open = tasks.filter((task) => task.status === 'todo')
          const done = tasks.filter((task) => task.status === 'done')
          return (
            <>
              {open.length ? (
                <TaskRows tasks={open} label="To do" />
              ) : (
                <EmptyNote>Nothing to do in this list.</EmptyNote>
              )}
              {done.length > 0 && (
                <>
                  <Button
                    variant="ghost"
                    className="self-start"
                    aria-expanded={showDone}
                    onClick={() => setShowDone(!showDone)}
                  >
                    {showDone ? (
                      <ChevronDownIcon data-icon="inline-start" />
                    ) : (
                      <ChevronRightIcon data-icon="inline-start" />
                    )}
                    Completed ({done.length})
                  </Button>
                  {showDone && <TaskRows tasks={done} label="Completed" />}
                </>
              )}
            </>
          )
        }}
      </QueryState>
      <ListNameDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename list"
        initial={list.name}
        onSave={(name) => actions.renameList(list.id, name)}
      />
    </Page>
  )
}
