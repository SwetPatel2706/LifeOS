import { TriangleAlertIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import type { BlockKind, Conflict } from '@/lib/api'
import { formatOverlap } from '@/lib/format'
import { blockKey } from './blocks'

export type Clash = { kind: BlockKind; id: number; conflicts: Conflict[] }

type Props = {
  clash: Clash
  onClose: () => void
  onFindSlot: () => Promise<void>
}

/** Sits next to the block that was just placed. The write is saved either way. */
export function ConflictPopover({ clash, onClose, onFindSlot }: Props) {
  const [busy, setBusy] = useState(false)
  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () =>
          (
            document.querySelector(`[data-block="${blockKey(clash.kind, clash.id)}"]`) ??
            document.querySelector('main')!
          ).getBoundingClientRect(),
      },
    }),
    [clash],
  )

  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        aria-label="Overlap"
        collisionPadding={16}
        className="w-72 gap-3 border border-warning ring-0"
      >
        <p className="flex gap-2">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="min-w-0 break-words">{formatOverlap(clash.conflicts)}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void onFindSlot().finally(onClose)
            }}
          >
            Find another slot
          </Button>
          <Button variant="outline" onClick={onClose}>
            Keep both
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
