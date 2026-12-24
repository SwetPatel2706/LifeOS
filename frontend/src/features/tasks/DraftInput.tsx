import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur'> & {
  value: string
  onSave: (value: string) => Promise<unknown>
}

/** Saves when the user leaves the field or presses Enter, not on every keystroke. */
export function DraftInput({ value, onSave, type, required, ...props }: Props) {
  const [draft, setDraft] = useState(value)
  const [sent, setSent] = useState(value)
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    setDraft(value)
    setSent(value)
  }

  function revert() {
    setDraft(value)
    setSent(value)
  }

  function save(next: string) {
    if (required && !next.trim()) return revert()
    if (next === sent) return
    setSent(next)
    void onSave(next).then((saved) => saved || revert())
  }

  return (
    <Input
      {...props}
      type={type}
      value={draft}
      onChange={(event) => {
        const next = event.target.value
        setDraft(next)
        // A date picker may never blur. A typed year passes through 0002 before 2026.
        if (type === 'date' && next >= '1000') save(next)
      }}
      onBlur={(event) => save(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') save(event.currentTarget.value)
      }}
    />
  )
}
