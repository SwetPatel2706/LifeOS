import type { ReactNode } from 'react'

export function Page({
  title,
  note,
  actions,
  children,
}: {
  title: string
  note?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="font-heading text-3xl font-medium break-words">{title}</h1>
          {note && <span className="text-xs text-muted-foreground">{note}</span>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  )
}
