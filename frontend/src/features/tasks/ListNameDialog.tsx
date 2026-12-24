import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initial?: string
  onSave: (name: string) => Promise<unknown>
}

export function ListNameDialog({ open, onOpenChange, title, initial = '', onSave }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {/* The content unmounts when closed, so the field starts fresh each time. */}
        <NameForm initial={initial} onSave={onSave} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  initial,
  onSave,
  onDone,
}: {
  initial: string
  onSave: Props['onSave']
  onDone: () => void
}) {
  const [name, setName] = useState(initial)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim() && (await onSave(name.trim()))) onDone()
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        aria-label="List name"
        placeholder="List name"
        maxLength={100}
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoFocus
      />
      <Button type="submit" disabled={!name.trim()}>
        Save
      </Button>
    </form>
  )
}
