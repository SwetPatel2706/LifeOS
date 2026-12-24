import { useId, type ReactNode } from 'react'
import { toast } from 'sonner'
import { QueryState } from '@/components/QueryState'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Settings } from '@/lib/api'
import { formatBefore } from '@/lib/format'
import { useSettings } from '@/lib/queries'
import { useActions } from '@/lib/useActions'
import { DraftInput } from '../tasks/DraftInput'
import { Page } from '../tasks/Page'

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const offsets = [0, 5, 10, 15, 30, 60, 1440]

export function SettingsPage() {
  return (
    <Page title="Settings">
      <QueryState query={useSettings()}>{(settings) => <Form settings={settings} />}</QueryState>
    </Page>
  )
}

function Row({
  title,
  note,
  children,
}: {
  title: string
  note: string
  children: (ids: { labelledby: string; describedby: string }) => ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        <p id={`${id}-note`} className="text-xs text-muted-foreground">
          {note}
        </p>
      </div>
      {children({ labelledby: id, describedby: `${id}-note` })}
    </div>
  )
}

function Form({ settings }: { settings: Settings }) {
  const { editSettings } = useActions()
  const choices = [...new Set([...offsets, settings.default_reminder_min])].sort((a, b) => a - b)

  function saveDays(values: string[]) {
    if (values.length) void editSettings({ working_days: values.map(Number) })
    else toast('Keep at least one working day.')
  }

  return (
    <div className="divide-y rounded-md border bg-card">
      <Row title="Working days" note="Plan my day and free slots use only these days.">
        {({ labelledby, describedby }) => (
          <ToggleGroup
            type="multiple"
            variant="outline"
            spacing={1}
            aria-labelledby={labelledby}
            aria-describedby={describedby}
            value={settings.working_days.map(String)}
            onValueChange={saveDays}
            className="grid grid-cols-7 max-md:w-full"
          >
            {days.map((day, index) => (
              <ToggleGroupItem
                key={day}
                value={String(index + 1)}
                aria-label={day}
                className="h-11 min-w-0 px-0 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground md:h-9 md:min-w-9"
              >
                {day[0]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </Row>
      <Row title="Working hours" note="Tasks are planned inside these hours.">
        {({ labelledby, describedby }) => (
          <div
            role="group"
            aria-labelledby={labelledby}
            aria-describedby={describedby}
            className="flex items-center gap-2 max-md:w-full"
          >
            <DraftInput
              type="time"
              required
              aria-label="Start of working hours"
              className="w-32 max-md:flex-1"
              value={settings.work_start.slice(0, 5)}
              onSave={(work_start) => editSettings({ work_start })}
            />
            <span className="text-muted-foreground">to</span>
            <DraftInput
              type="time"
              required
              aria-label="End of working hours"
              className="w-32 max-md:flex-1"
              value={settings.work_end.slice(0, 5)}
              onSave={(work_end) => editSettings({ work_end })}
            />
          </div>
        )}
      </Row>
      <Row
        title="Default reminder"
        note="For a task or event with a time. Without a time, it is when working hours start."
      >
        {({ labelledby, describedby }) => (
          <NativeSelect
            aria-labelledby={labelledby}
            aria-describedby={describedby}
            className="max-md:w-full"
            value={settings.default_reminder_min}
            onChange={(event) =>
              void editSettings({ default_reminder_min: Number(event.target.value) })
            }
          >
            {choices.map((minutes) => (
              <NativeSelectOption key={minutes} value={minutes}>
                {formatBefore(minutes)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Row>
      <Row
        title="Ask before every AI change"
        note="When off, the assistant still asks before bigger changes, such as deleting something or moving it on the calendar."
      >
        {({ labelledby, describedby }) => (
          <Switch
            aria-labelledby={labelledby}
            aria-describedby={describedby}
            className="data-[state=checked]:bg-ai"
            checked={settings.ask_every_change}
            onCheckedChange={(ask_every_change) => void editSettings({ ask_every_change })}
          />
        )}
      </Row>
    </div>
  )
}
