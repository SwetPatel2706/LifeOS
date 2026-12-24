import { useState } from 'react'
import { QueryState } from '@/components/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Activity } from '@/lib/api'
import { formatLongDay, localParts } from '@/lib/format'
import { useActivity, useMeta } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { EmptyNote } from '../tasks/EmptyNote'
import { Page } from '../tasks/Page'
import { describeField } from './describeField'

export function ActivityPage() {
  const [actor, setActor] = useState<'all' | 'ai' | 'user'>('all')
  const query = useActivity(actor === 'all' ? undefined : actor)
  const timeZone = useMeta().data?.timezone

  return (
    <Page
      title="Activity"
      actions={
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Filter by who made the change"
          value={actor}
          onValueChange={(value) => value && setActor(value as typeof actor)}
        >
          <ToggleGroupItem value="all" className="h-11 md:h-9">All</ToggleGroupItem>
          <ToggleGroupItem value="ai" className="h-11 md:h-9">AI</ToggleGroupItem>
          <ToggleGroupItem value="user" className="h-11 md:h-9">You</ToggleGroupItem>
        </ToggleGroup>
      }
    >
      <QueryState query={query}>
        {(entries) =>
          entries.length && timeZone ? (
            <Days entries={entries} timeZone={timeZone} />
          ) : (
            <EmptyNote>No changes yet.</EmptyNote>
          )
        }
      </QueryState>
    </Page>
  )
}

function Days({ entries, timeZone }: { entries: Activity[]; timeZone: string }) {
  const { undo } = useActions()
  const days = Map.groupBy(entries, (entry) => localParts(entry.created_at, timeZone).day)

  return [...days].map(([day, changes]) => (
    <section key={day} className="flex flex-col gap-2">
      <h2 className="border-b pb-1 font-heading text-xl">{formatLongDay(day)}</h2>
      <ul className="flex flex-col gap-2">
        {changes.map((entry) => (
          <li key={entry.id} className="flex items-start gap-3 rounded-md border bg-card p-3">
            <Badge
              variant="secondary"
              className={entry.actor === 'ai' ? 'bg-ai-container text-ai' : undefined}
            >
              {entry.actor === 'ai' ? 'AI' : 'You'}
            </Badge>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-semibold break-words">{entry.summary}</p>
              {entry.items.flatMap((item) =>
                item.fields.map((field) => (
                  <p
                    key={`${item.entity_type}-${item.entity_id}-${field.field}`}
                    className="text-xs break-words text-muted-foreground"
                  >
                    {entry.items.length > 1 && `${item.label}: `}
                    {describeField(field)}
                  </p>
                )),
              )}
              <p className="text-xs text-muted-foreground">
                {localParts(entry.created_at, timeZone).time}
              </p>
            </div>
            {entry.undone_at ? (
              <span className="text-xs text-muted-foreground">Undone</span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                aria-label={`Undo: ${entry.summary}`}
                onClick={() => void undo(entry.id)}
              >
                Undo
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  ))
}
