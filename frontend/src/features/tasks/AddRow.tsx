import { PlusIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Props = {
  label: string
  maxLength?: number
  onAdd: (title: string) => Promise<unknown>
  autoFocus?: boolean
}

/** A title is enough: type it and press Enter. */
export function AddRow({ label, maxLength = 500, onAdd, autoFocus }: Props) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || saving) return
    setSaving(true)
    if (await onAdd(title.trim())) setTitle('')
    setSaving(false)
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        value={title}
        maxLength={maxLength}
        onChange={(event) => setTitle(event.target.value)}
        aria-label={label}
        placeholder={label}
        autoFocus={autoFocus}
        className="bg-card"
      />
      <Button type="submit" disabled={!title.trim() || saving}>
        <PlusIcon data-icon="inline-start" />
        Add
      </Button>
    </form>
  )
}
