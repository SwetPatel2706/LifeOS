export function EmptyNote({ children }: { children: string }) {
  return (
    <p className="rounded-md border border-dashed p-6 text-center text-muted-foreground">
      {children}
    </p>
  )
}
