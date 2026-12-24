import { Input } from '@/components/ui/input'

type Props = { label: string; value: string; onChange: (value: string) => void }

/** A day and a time, held as one wall-clock value such as 2026-12-24T10:00. */
export function MomentInputs({ label, value, onChange }: Props) {
  const [day, time = ''] = value.split('T')
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <Input
        type="date"
        aria-label={`${label}: day`}
        className="min-w-0 flex-1"
        value={day}
        onChange={(event) => onChange(`${event.target.value}T${time}`)}
      />
      <Input
        type="time"
        aria-label={`${label}: time`}
        className="w-32"
        value={time}
        onChange={(event) => onChange(`${day}T${event.target.value}`)}
      />
    </div>
  )
}
