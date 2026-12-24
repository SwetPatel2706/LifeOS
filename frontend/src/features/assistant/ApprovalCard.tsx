import { useState } from 'react'

type Props = {
  title: string
  onDecide: (approved: boolean) => void
}

export function ApprovalCard({ title, onDecide }: Props) {
  const [decided, setDecided] = useState(false)

  function decide(approved: boolean) {
    setDecided(true)
    onDecide(approved)
  }

  return (
    <div role="group" aria-label="Approval needed" className="my-2 rounded-lg border border-[#6D5BD0] bg-[#F4EEFF] p-4">
      <p className="mb-3 text-sm text-[#2F1090]">
        Save this note? <strong>{title}</strong>
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={decided} onClick={() => decide(true)} className="min-h-11 rounded-md bg-[#0F766E] px-4 text-sm font-medium text-white disabled:opacity-50">
          Approve
        </button>
        <button type="button" disabled={decided} onClick={() => decide(false)} className="min-h-11 rounded-md border border-[#D5D0C5] bg-white px-4 text-sm font-medium disabled:opacity-50">
          Reject
        </button>
      </div>
    </div>
  )
}
