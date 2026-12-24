import type { Interrupt } from '@ag-ui/client'
import {
  BellIcon,
  CalendarClockIcon,
  CalendarIcon,
  CircleCheckIcon,
  ListIcon,
  SparklesIcon,
  SquareIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDay, formatMoment, formatOverlap } from '@/lib/format'
import { useActivity } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { cn } from '@/lib/utils'
import { describeField, type Field } from '../activity/describeField'
import { priorityLabel, priorityStyle } from '../tasks/priority'
import { useOpenTask } from '../tasks/useOpenTask'
import type { Change, Found, Item } from './turns'

const verbs: Record<string, string> = {
  created: 'Added',
  updated: 'Changed',
  completed: 'Completed',
  reopened: 'Reopened',
  deleted: 'Deleted',
  set: 'Reminder saved',
  planned: 'Plan applied',
}
const icons = { task: SquareIcon, event: CalendarIcon, list: ListIcon, reminder: BellIcon, plan: CalendarClockIcon }

const moment = (value: string, today: string) => {
  const [day, time] = value.split('T')
  return formatMoment(day, time, today)
}

/** The dates and place of an item, in one line. */
function details(item: Item, today: string): string {
  const end = item.end_at?.split('T')
  return [
    item.list,
    item.planned_date && formatMoment(item.planned_date, item.start_time ?? null, today),
    item.due_date && `Due ${formatMoment(item.due_date, item.due_time ?? null, today)}`,
    item.start_at && end
      ? `${moment(item.start_at, today)}–${
          end[0] === item.start_at.slice(0, 10) ? '' : `${formatDay(end[0], today)} `
        }${end[1].slice(0, 5)}`
      : null,
    item.remind_at && moment(item.remind_at, today),
    item.location,
  ]
    .filter(Boolean)
    .join(' · ')
}

function Card({ children, label }: { children: ReactNode; label: string }) {
  return (
    <section aria-label={label} className="flex flex-col rounded-md border bg-card">
      {children}
    </section>
  )
}

function OpenLink({ kind, item }: { kind: Change['kind']; item: Item }) {
  const { open } = useOpenTask()
  if (kind === 'task') {
    return (
      <Button variant="ghost" size="sm" onClick={() => open(item.id)} aria-label={`Open ${item.title}`}>
        Open
      </Button>
    )
  }
  if (kind === 'plan') return null
  const to =
    kind === 'event' ? `/calendar?date=${item.start_at?.slice(0, 10)}` : `/lists/${item.id}`
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to={to} aria-label={`Open ${item.title}`}>
        Open
      </Link>
    </Button>
  )
}

export function ChangeCard({ change, today }: { change: Change; today: string }) {
  const { undo } = useActions()
  const { kind, item, change_set_id: changeSetId } = change
  // Also shows an undo made on the Activity screen.
  const undone = useActivity('ai').data?.find((entry) => entry.id === changeSetId)?.undone_at
  const Icon = change.action === 'completed' ? CircleCheckIcon : icons[kind]
  const line = details(item, today)
  const verb = changeSetId === null ? 'Already so' : verbs[change.action]

  return (
    <Card label={`${verb}: ${item.title}`}>
      <div className="flex flex-wrap items-center gap-2 p-3">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{verb}</span>
          <span className={cn('font-semibold break-words', undone && 'line-through')}>
            {item.title}
          </span>
          {line && <span className="text-xs text-muted-foreground">{line}</span>}
          {change.lines?.map((each) => (
            <span key={each} className="text-xs break-words text-muted-foreground">
              {each}
            </span>
          ))}
          {change.remind_at && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <BellIcon className="size-3" aria-hidden="true" />
              Reminder {moment(change.remind_at, today)}
            </span>
          )}
          {!undone && !!change.conflicts?.length && <Warning>{formatOverlap(change.conflicts)}</Warning>}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {undone ? (
            <span className="px-2 text-xs text-muted-foreground">Undone</span>
          ) : (
            <>
              {change.action !== 'deleted' && kind !== 'reminder' && <OpenLink kind={kind} item={item} />}
              {changeSetId !== null && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Undo: ${verb} ${item.title}`}
                  onClick={() => void undo(changeSetId)}
                >
                  Undo
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1 text-xs text-warning">
      <TriangleAlertIcon className="size-3 shrink-0" aria-hidden="true" />
      {children}
    </span>
  )
}

const SHOWN = 8

export function FoundCard({ found, today }: { found: Found; today: string }) {
  const { open } = useOpenTask()
  const rows = [
    ...(found.events ?? []).map((item) => ({ kind: 'event' as const, item })),
    ...(found.tasks ?? []).map((item) => ({ kind: 'task' as const, item })),
    ...(found.reminders ?? []).map((item) => ({ kind: 'reminder' as const, item })),
  ]
  const free = found.free ?? []
  const total = found.total ?? rows.length
  const shown = Math.min(SHOWN, rows.length + free.length)
  if (!shown) return null

  return (
    <Card label="Found">
      <ul className="divide-y">
        {free.slice(0, SHOWN).map(({ start, end }) => (
          <li key={start} className="flex min-h-11 items-center gap-2 px-3 py-2">
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Free {moment(start, today)}–{end.slice(11, 16)}
          </li>
        ))}
        {rows.slice(0, SHOWN).map(({ kind, item }) => {
          const Icon = item.status === 'done' ? CircleCheckIcon : icons[kind]
          const body = (
            <>
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="break-words">{item.title}</span>
                <span className="text-xs text-muted-foreground">{details(item, today)}</span>
              </span>
              {item.priority && (
                <Badge className={priorityStyle[item.priority]}>{priorityLabel[item.priority]}</Badge>
              )}
            </>
          )
          const layout = 'flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left'
          return (
            <li key={`${kind}-${item.id}`}>
              {kind === 'task' ? (
                <button type="button" className={cn(layout, 'hover:bg-muted')} onClick={() => open(item.id)}>
                  {body}
                </button>
              ) : (
                <div className={layout}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {total > shown && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">And {total - shown} more</p>
      )}
    </Card>
  )
}

type ReviewItem = {
  verb: 'create' | 'edit' | 'delete'
  kind: Change['kind']
  title: string
  fields: Field[]
  note: string
  lines?: string[]
}
const reviewVerbs = { create: 'Add', edit: 'Change', delete: 'Delete' }

/** Asks before a significant change. Nothing is written until Approve is pressed. */
export function ReviewCard({
  interrupt,
  onDecide,
}: {
  interrupt: Interrupt
  onDecide: (approved: boolean) => void
}) {
  const items = (interrupt.metadata?.items ?? []) as ReviewItem[]
  const deletes = items.every((item) => item.verb === 'delete')
  const title = items.length === 1 ? 'Review this change' : `Review ${items.length} changes`

  return (
    <section
      aria-label="Waiting for your approval"
      className="flex flex-col gap-3 rounded-md border-2 border-ai bg-card p-4"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <SparklesIcon className="size-4 text-ai" aria-hidden="true" />
        {title}
      </h3>
      <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto">
        {items.map((item, index) => (
          <li key={index} className="flex flex-col gap-0.5 border-b pb-3 last:border-0 last:pb-0">
            <span className="break-words">
              <span className={item.verb === 'delete' ? 'text-destructive' : 'text-ai'}>
                {item.kind === 'plan' ? 'New plan' : `${reviewVerbs[item.verb]} ${item.kind}`}
              </span>{' '}
              <span className="font-medium">{item.title}</span>
            </span>
            {item.fields.map((field) => (
              <span key={field.field} className="text-xs break-words text-muted-foreground">
                {describeField(field, item.verb === 'create')}
              </span>
            ))}
            {item.lines?.map((line) => (
              <span key={line} className="text-xs break-words">
                {line}
              </span>
            ))}
            {item.note.startsWith('Overlaps') ? (
              <Warning>{item.note}</Warning>
            ) : (
              item.note && <span className="text-xs text-muted-foreground">{item.note}</span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => onDecide(false)}>
          Cancel
        </Button>
        <Button variant={deletes ? 'destructive' : 'default'} onClick={() => onDecide(true)}>
          {deletes ? 'Delete' : 'Approve'}
        </Button>
      </div>
    </section>
  )
}

export function QuestionCard({
  interrupt,
  onAnswer,
}: {
  interrupt: Interrupt
  onAnswer: (text: string) => void
}) {
  const { question, choices } = interrupt.metadata as { question: string; choices: string[] }
  return (
    <section aria-label="Question" className="flex flex-col gap-3 rounded-md border border-ai bg-card p-4">
      <h3 className="font-semibold">{question}</h3>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <Button
            key={choice}
            variant="outline"
            className="h-auto min-h-11 whitespace-normal md:min-h-9"
            onClick={() => onAnswer(choice)}
          >
            {choice}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Or write your own answer below.</p>
    </section>
  )
}
