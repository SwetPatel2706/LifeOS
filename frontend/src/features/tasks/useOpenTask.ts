import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** The open task is part of the address, so Back closes it on a phone. */
export function useOpenTask() {
  const [params, setParams] = useSearchParams()
  const openId = Number(params.get('task')) || null

  const open = useCallback(
    (id: number | null) =>
      setParams((current) => {
        const next = new URLSearchParams(current)
        if (id === null) next.delete('task')
        else next.set('task', String(id))
        return next
      }),
    [setParams],
  )

  return { openId, open }
}
